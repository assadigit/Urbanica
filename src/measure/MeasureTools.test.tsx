// @vitest-environment jsdom
/**
 * Component tests for the measuring tools (spec §3): the toolbar, the on/off
 * rules, taps through the map's click event, the keyboard, and the card.
 * The map is a test double (./fakeMap); react-map-gl's useMap is mocked.
 */
import type { FeatureCollection } from "geojson";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSelection } from "../core/store";
import { createFakeMap, clickAt, type FakeMap } from "./fakeMap";
import MeasureTools, { describeCircles, describePath } from "./MeasureTools";
import { ringPerimeter } from "./geodesy";
import { formatDistance } from "./format";
import { useMeasure } from "./store";

const mapRef = vi.hoisted(() => ({ current: null as FakeMap | null }));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: mapRef.current, currentMapId: "fake" }),
}));

/** 0.01° square around (0.5, -0.5): its label anchor is the middle. */
const suburbs: FeatureCollection = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: { suburbId: "carlton", name: "Carlton", inner: true },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[0.49, -0.51],
						[0.51, -0.51],
						[0.51, -0.49],
						[0.49, -0.49],
						[0.49, -0.51],
					],
				],
			},
		},
	],
};

const reset = (): void => {
	useMeasure.setState({
		activeTool: null,
		distance: null,
		area: null,
		circles: null,
		announcement: null,
	});
	useSelection.setState({ hoveredId: null, selectedId: null });
};

let map: FakeMap;

beforeEach(() => {
	reset();
	map = createFakeMap();
	mapRef.current = map;
	document.body.appendChild(map.getCanvas());
});

afterEach(() => {
	cleanup();
	map.getCanvas().remove();
	reset();
});

const toolButton = (name: string): HTMLButtonElement =>
	screen.getByRole("button", { name }) as HTMLButtonElement;
const card = (): HTMLElement =>
	screen.getByRole("region", { name: /Measure|Distance circles/ });
const live = (): HTMLElement => document.querySelector(".measure-live") as HTMLElement;
const press = (button: HTMLElement): void => {
	fireEvent.click(button, { detail: 1 });
};

describe("MeasureTools — toolbar", () => {
	it("renders the three tools with names and tooltips, nothing else", () => {
		render(<MeasureTools suburbs={suburbs} />);
		for (const name of ["Measure distance", "Measure area", "Distance circles"]) {
			const button = toolButton(name);
			expect(button.getAttribute("aria-pressed")).toBe("false");
			expect(button.getAttribute("title")).toBe(name);
		}
		expect(screen.queryByRole("button", { name: /Clear all/ })).toBeNull();
		expect(document.querySelector(".measure-card")).toBeNull();
		expect(document.querySelector(".measure-overlay")).toBeNull();
		// nothing touched the map
		expect(map.calls.disable).toBe(0);
		expect(map.classes.size).toBe(0);
		expect(map.listeners.get("click")).toBeUndefined();
	});

	it("activates a tool: pressed state, card, crosshair class, double-click zoom off", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Measure distance"));
		expect(toolButton("Measure distance").getAttribute("aria-pressed")).toBe("true");
		expect(card().textContent).toContain("No points yet");
		expect(map.classes.has("is-measuring")).toBe(true);
		expect(map.calls.disable).toBe(1);
	});

	it("pressing the active tool again turns it off and removes its drawing", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Measure distance"));
		clickAt(map, 400, 300);
		clickAt(map, 400, 290);
		expect(card().textContent).toContain("1.11 km");
		press(toolButton("Measure distance"));
		expect(toolButton("Measure distance").getAttribute("aria-pressed")).toBe("false");
		expect(useMeasure.getState().distance).toBeNull();
		expect(useMeasure.getState().activeTool).toBeNull();
		expect(document.querySelector(".measure-overlay")).toBeNull();
		expect(map.classes.has("is-measuring")).toBe(false);
		expect(map.calls.enable).toBe(1);
	});

	it("× turns the active tool off, leaving nothing behind", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Measure area"));
		clickAt(map, 100, 100);
		press(within(card()).getByRole("button", { name: "Turn off the measuring tool" }));
		expect(document.querySelector(".measure-card")).toBeNull();
		expect(useMeasure.getState().area).toBeNull();
		expect(screen.queryByRole("button", { name: /Clear all/ })).toBeNull();
	});

	it("Esc turns the active tool off and does not reach other window listeners", () => {
		render(<MeasureTools suburbs={suburbs} />);
		const other = vi.fn();
		window.addEventListener("keydown", other);
		press(toolButton("Measure area"));
		fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
		expect(useMeasure.getState().activeTool).toBeNull();
		expect(other).not.toHaveBeenCalled();
		window.removeEventListener("keydown", other);
	});

	it("Esc typed in the search box is left alone", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Measure area"));
		const input = document.createElement("input");
		input.setAttribute("role", "combobox");
		document.body.appendChild(input);
		fireEvent.keyDown(input, { key: "Escape", code: "Escape" });
		expect(useMeasure.getState().activeTool).toBe("area");
		input.remove();
	});

	it("Clear all shows only once something is drawn and removes everything", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Distance circles"));
		expect(screen.queryByRole("button", { name: /Clear all/ })).toBeNull();
		clickAt(map, 400, 300);
		expect(screen.getByRole("button", { name: /Clear all/ })).toBeTruthy();
		press(toolButton("Measure distance"));
		clickAt(map, 100, 100);
		press(screen.getByRole("button", { name: /Clear all/ }));
		const state = useMeasure.getState();
		expect(state.activeTool).toBeNull();
		expect(state.distance).toBeNull();
		expect(state.circles).toBeNull();
		expect(screen.queryByRole("button", { name: /Clear all/ })).toBeNull();
		expect(map.classes.has("is-measuring")).toBe(false);
	});
});

describe("MeasureTools — distance", () => {
	it("taps add points; tapping the last point again finishes; a new tap starts a new line", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Measure distance"));
		const done = (): HTMLButtonElement => within(card()).getByRole("button", { name: "Done" }) as HTMLButtonElement;
		const undo = (): HTMLButtonElement => within(card()).getByRole("button", { name: "Undo last point" }) as HTMLButtonElement;
		expect(done().disabled).toBe(true);
		expect(undo().disabled).toBe(true);

		clickAt(map, 400, 300);
		expect(card().textContent).toContain("1 point");
		expect(live().textContent).toBe("Point added. 1 point");

		clickAt(map, 400, 290); // 0.01° of latitude
		expect(card().textContent).toContain("Total 1.11 km");
		expect(live().textContent).toBe("Point added. 1.11 km");
		expect(done().disabled).toBe(false);

		clickAt(map, 403, 290); // within 8 px of the last point
		expect(useMeasure.getState().distance?.finished).toBe(true);
		expect(live().textContent).toBe("Finished. 1.11 km");

		clickAt(map, 100, 100); // after finishing: a new line
		const path = useMeasure.getState().distance;
		expect(path?.points).toHaveLength(1);
		expect(path?.finished).toBe(false);

		press(undo());
		expect(useMeasure.getState().distance?.points).toHaveLength(0);
		expect(card().textContent).toContain("No points yet");
	});

	it("Undo on a finished line removes the last point and reopens it", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Measure distance"));
		clickAt(map, 100, 100);
		clickAt(map, 300, 100);
		press(within(card()).getByRole("button", { name: "Done" }));
		expect(useMeasure.getState().distance?.finished).toBe(true);
		press(within(card()).getByRole("button", { name: "Undo last point" }));
		expect(useMeasure.getState().distance?.points).toHaveLength(1);
		expect(useMeasure.getState().distance?.finished).toBe(false);
	});

	it("Backspace and Delete undo; Enter with the map focused adds a point at the middle of the view", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Measure distance"));
		clickAt(map, 100, 100);
		clickAt(map, 300, 100);
		fireEvent.keyDown(document.body, { key: "Backspace", code: "Backspace" });
		expect(useMeasure.getState().distance?.points).toHaveLength(1);
		fireEvent.keyDown(document.body, { key: "Delete", code: "Delete" });
		expect(useMeasure.getState().distance?.points).toHaveLength(0);

		fireEvent.keyDown(document.body, { key: "Enter", code: "Enter" }); // map not focused: nothing
		expect(useMeasure.getState().distance?.points).toHaveLength(0);
		map.getCanvas().focus(); // the map has focus
		fireEvent.keyDown(map.getCanvas(), { key: "Enter", code: "Enter" });
		expect(useMeasure.getState().distance?.points).toEqual([[0.4, -0.3]]);
	});

	it("a drag of the map never adds a point (only clicks reach the tool)", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Measure distance"));
		// MapLibre fires "move" and "mousedown"/"mouseup" during a drag, never "click"
		for (const type of ["mousedown", "mousemove", "mouseup", "move", "render"]) {
			for (const listener of map.listeners.get(type) ?? []) listener({});
		}
		expect(useMeasure.getState().distance?.points).toHaveLength(0);
	});
});

describe("MeasureTools — area", () => {
	it("needs three points, shows area and perimeter, and never a wrong number when the shape crosses itself", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Measure area"));
		const done = (): HTMLButtonElement => within(card()).getByRole("button", { name: "Done" }) as HTMLButtonElement;
		clickAt(map, 0, 0);
		clickAt(map, 100, 0);
		expect(done().disabled).toBe(true);
		clickAt(map, 100, 100);
		expect(done().disabled).toBe(false);
		expect(card().textContent).toContain("Area ");
		expect(card().textContent).toContain("Perimeter ");

		press(done());
		expect(useMeasure.getState().area?.finished).toBe(true);
		clickAt(map, 10, 10); // a new shape after closing
		expect(useMeasure.getState().area?.points).toHaveLength(1);

		clickAt(map, 100, 90);
		clickAt(map, 100, 0);
		clickAt(map, 0, 90); // bow-tie
		expect(card().textContent).toContain("Shape crosses itself");
		expect(card().textContent).toContain("Perimeter ");
		const points = useMeasure.getState().area?.points ?? [];
		expect(live().textContent).toBe(
			`Point added. Shape crosses itself. Perimeter ${formatDistance(ringPerimeter(points))}`,
		);
	});

	it("tapping the first point closes the shape", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Measure area"));
		clickAt(map, 0, 0);
		clickAt(map, 100, 0);
		clickAt(map, 100, 100);
		clickAt(map, 3, 2); // within 8 px of the first point
		expect(useMeasure.getState().area?.finished).toBe(true);
		expect(useMeasure.getState().area?.points).toHaveLength(3);
	});
});

describe("MeasureTools — circles", () => {
	it("places the centre on tap, 3 circles, picks the largest spacing whose third circle fits", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Distance circles"));
		expect(card().textContent).toContain("No centre yet");
		clickAt(map, 400, 300); // the middle of the 800×600 view: 3 × 10 km fits
		const circles = useMeasure.getState().circles;
		expect(circles?.count).toBe(3);
		expect(circles?.spacing).toBe(10000);
		expect(card().textContent).toContain("3 circles");
		expect(card().textContent).toContain("Radii: 10 km, 20 km, 30 km");
		expect(live().textContent).toBe("Circle centre placed. 3 circles. Radii: 10 km, 20 km, 30 km");
	});

	it("falls back to 250 m when nothing fits, and another tap only moves the centre", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Distance circles"));
		clickAt(map, 10, 10);
		expect(useMeasure.getState().circles?.spacing).toBe(250);
		clickAt(map, 400, 300);
		expect(useMeasure.getState().circles?.spacing).toBe(250);
		expect(useMeasure.getState().circles?.centre).toEqual([0.4, -0.3]);
	});

	it("+ adds a circle (stops at 10), − removes one (stops at 1), the buttons disable at the limits", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Distance circles"));
		clickAt(map, 400, 300);
		const add = (): HTMLButtonElement => within(card()).getByRole("button", { name: "Add a circle" }) as HTMLButtonElement;
		const remove = (): HTMLButtonElement => within(card()).getByRole("button", { name: "Remove a circle" }) as HTMLButtonElement;
		expect(remove().disabled).toBe(false);
		press(add());
		expect(useMeasure.getState().circles?.count).toBe(4);
		expect(card().textContent).toContain("4 circles");
		expect(card().textContent).toContain("10 km, 20 km, 30 km, 40 km");
		press(remove());
		expect(useMeasure.getState().circles?.count).toBe(3);
		act(() => {
			useMeasure.setState({ circles: { centre: [0.4, -0.3], spacing: 10000, count: 10, suburb: null } });
		});
		expect(add().disabled).toBe(true);
		press(add());
		expect(useMeasure.getState().circles?.count).toBe(10);
		expect(card().textContent).toContain("10 circles");
		expect(card().textContent).toContain("Radii: 10 km, 20 km");
		act(() => {
			useMeasure.setState({ circles: { centre: [0.4, -0.3], spacing: 10000, count: 1, suburb: null } });
		});
		expect(remove().disabled).toBe(true);
		press(remove());
		expect(useMeasure.getState().circles?.count).toBe(1);
		expect(card().textContent).toContain("1 circle");
	});

	it("the spacing choice changes the radii; a tap afterwards keeps the chosen spacing", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Distance circles"));
		clickAt(map, 400, 300);
		const select = within(card()).getByLabelText("Circle spacing") as HTMLSelectElement;
		expect(
			Array.from(select.options).map((option) => option.textContent),
		).toEqual(["250 m", "500 m", "1 km", "2 km", "5 km", "10 km"]);
		fireEvent.change(select, { target: { value: "500" } });
		expect(useMeasure.getState().circles?.spacing).toBe(500);
		expect(card().textContent).toContain("Radii: 500 m, 1 km, 1.5 km");
		clickAt(map, 300, 300);
		expect(useMeasure.getState().circles?.spacing).toBe(500);
	});

	it("Space, + and = add a circle; − removes one; they do not zoom the map", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Distance circles"));
		clickAt(map, 400, 300);
		const zoom = vi.fn(); // what MapLibre's keyboard handler would see
		window.addEventListener("keydown", zoom);
		fireEvent.keyDown(document.body, { key: " ", code: "Space" });
		fireEvent.keyUp(document.body, { key: " ", code: "Space" });
		expect(useMeasure.getState().circles?.count).toBe(4);
		fireEvent.keyDown(document.body, { key: "+", code: "Equal" });
		fireEvent.keyDown(document.body, { key: "=", code: "Equal" });
		expect(useMeasure.getState().circles?.count).toBe(6);
		fireEvent.keyDown(document.body, { key: "-", code: "Minus" });
		expect(useMeasure.getState().circles?.count).toBe(5);
		expect(zoom).not.toHaveBeenCalled();
		window.removeEventListener("keydown", zoom);
	});

	it("Space right after clicking the toolbar button with the mouse adds a circle and does not turn the tool off", () => {
		render(<MeasureTools suburbs={suburbs} />);
		const button = toolButton("Distance circles");
		press(button); // the mouse click leaves focus on the button (not :focus-visible)
		button.focus();
		clickAt(map, 400, 300);
		expect(useMeasure.getState().circles?.count).toBe(3);
		fireEvent.keyDown(document.body, { key: " ", code: "Space" });
		fireEvent.keyUp(document.body, { key: " ", code: "Space" });
		fireEvent.click(button); // the click a focused button fires on Space keyup (detail 0)
		expect(useMeasure.getState().circles?.count).toBe(4);
		expect(useMeasure.getState().activeTool).toBe("circles");
		expect(button.getAttribute("aria-pressed")).toBe("true");
	});

	it("Space on a button focused by keyboard keeps its normal job", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Distance circles"));
		clickAt(map, 400, 300);
		const button = toolButton("Measure area");
		button.focus();
		// jsdom has no :focus-visible; speak the decision the component would read
		const matches = vi.spyOn(Element.prototype, "matches");
		matches.mockImplementation((selector) => selector === ":focus-visible");
		fireEvent.keyDown(button, { key: " ", code: "Space" });
		expect(useMeasure.getState().circles?.count).toBe(3);
		matches.mockRestore();
	});

	it("picking a suburb in the search moves the centre to its label anchor and says so", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Distance circles"));
		clickAt(map, 400, 300);
		act(() => {
			useSelection.setState({ selectedId: "carlton" });
		});
		const circles = useMeasure.getState().circles;
		expect(circles?.centre?.[0]).toBeCloseTo(0.5, 5);
		expect(circles?.centre?.[1]).toBeCloseTo(-0.5, 5);
		expect(circles?.suburb).toBe("Carlton");
		expect(card().textContent).toContain("Centred on the middle of Carlton");
		expect(live().textContent).toBe("Circle centre moved. Centred on the middle of Carlton. Radii: 10 km, 20 km, 30 km");
		// a tap afterwards is the visitor's own placement again
		clickAt(map, 300, 300);
		expect(useMeasure.getState().circles?.suburb).toBeNull();
	});

	it("activating the circles tool with a suburb already selected does not move the centre", () => {
		render(<MeasureTools suburbs={suburbs} />);
		act(() => {
			useSelection.setState({ selectedId: "carlton" });
		});
		press(toolButton("Distance circles"));
		clickAt(map, 400, 300);
		expect(useMeasure.getState().circles?.centre).toEqual([0.4, -0.3]);
		expect(useMeasure.getState().circles?.suburb).toBeNull();
	});

	it("circles stay while measuring a distance, and come back unchanged", () => {
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Distance circles"));
		clickAt(map, 400, 300);
		press(toolButton("Measure distance"));
		expect(useMeasure.getState().activeTool).toBe("distance");
		expect(useMeasure.getState().circles?.centre).toEqual([0.4, -0.3]);
		expect(document.querySelectorAll(".measure-circle")).toHaveLength(3);
		clickAt(map, 100, 100);
		clickAt(map, 300, 100);
		expect(document.querySelectorAll(".measure-circle")).toHaveLength(3);
		expect(document.querySelectorAll(".measure-dot")).toHaveLength(2);
		press(toolButton("Distance circles"));
		expect(useMeasure.getState().activeTool).toBe("circles");
		expect(useMeasure.getState().circles?.count).toBe(3);
		// turning circles off removes only the circles
		press(toolButton("Distance circles"));
		expect(useMeasure.getState().circles).toBeNull();
		expect(useMeasure.getState().distance?.points).toHaveLength(2);
		expect(document.querySelectorAll(".measure-circle")).toHaveLength(0);
	});

	it("the Space hint is hidden on touch devices", () => {
		const coarse = vi.spyOn(window, "matchMedia");
		coarse.mockImplementation(
			(query: string) =>
				({
					matches: query.includes("pointer: coarse"),
					media: query,
					addEventListener: () => {},
					removeEventListener: () => {},
				}) as unknown as MediaQueryList,
		);
		render(<MeasureTools suburbs={suburbs} />);
		press(toolButton("Distance circles"));
		expect(document.querySelector(".measure-key-hint")).toBeNull();
		coarse.mockRestore();
	});
});

describe("descriptions", () => {
	it("distance", () => {
		expect(describePath("distance", null).primary).toBe("No points yet");
		expect(describePath("distance", { points: [[0, 0]], finished: false }).primary).toBe("1 point");
		expect(describePath("distance", { points: [[0, 0], [0, 0]], finished: false }).primary).toBe("Total 0 m");
		expect(describePath("distance", { points: [[0, 0], [0, 0], [0, 0]], finished: false }).primary).toBe("Total 0 m");
	});

	it("circles", () => {
		expect(describeCircles(null).primary).toBe("No centre yet");
		expect(
			describeCircles({ centre: [0, 0], spacing: 250, count: 1, suburb: null }).primary,
		).toBe("1 circle");
		expect(
			describeCircles({ centre: [0, 0], spacing: 250, count: 2, suburb: "Carlton" }).primary,
		).toBe("Centred on the middle of Carlton");
	});
});
