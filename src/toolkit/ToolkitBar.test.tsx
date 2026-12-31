// @vitest-environment jsdom
/**
 * Component tests for the toolkit bar (§3.2, §4.2): the corridor button,
 * the pointer-tool coordination with the measure store, taps through the
 * map's click event, the keyboard, the width controls and the drawing
 * overlay. The map is the measure round's test double (../measure/fakeMap);
 * useMap is mocked the same way.
 */
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeMap, clickAt, type FakeMap } from "../measure/fakeMap";
import { useMeasure } from "../measure/store";
import MapToolkit, { buildToolkitScene, makeToolkitTap } from "./ToolkitBar";
import { sceneDate } from "./export/scene";
import { useToolkit } from "./store";

const mapRef = vi.hoisted(() => ({ current: null as FakeMap | null }));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: mapRef.current, currentMapId: "fake" }),
}));

const reset = (): void => {
	useToolkit.setState({
		open: true,
		activeTool: null,
		coordinateFormat: "dd",
		corridor: null,
		profile: null,
		exportOpen: false,
		announcement: null,
	});
	useMeasure.setState({
		activeTool: null,
		distance: null,
		area: null,
		circles: null,
		announcement: null,
	});
};

let map: FakeMap;

beforeEach(() => {
	reset();
	map = createFakeMap();
	// attached so canvas.focus() really moves document.activeElement
	// (the measure tests' own setup)
	document.body.appendChild(map.getCanvas());
	mapRef.current = map;
});

afterEach(() => {
	cleanup();
	mapRef.current = null;
	map.getCanvas().remove();
});

const corridorButton = () =>
	screen.getByRole("button", { name: "Corridor buffer" }) as HTMLButtonElement;
const card = () => document.querySelector('[data-toolkit-card="corridor"]');
const q = (selector: string) => Array.from(document.querySelectorAll(selector));

describe("the corridor tool", () => {
	it("toggles on with the card, off with the card and drawing gone (§4.2 ×)", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		const button = corridorButton();
		expect(button.getAttribute("aria-pressed")).toBe("false");
		fireEvent.click(button);
		expect(button.getAttribute("aria-pressed")).toBe("true");
		expect(card()).not.toBeNull();
		// two taps draw a corridor
		clickAt(map, 300, 300);
		clickAt(map, 500, 300);
		expect(q(".toolkit-corridor-fill")).toHaveLength(1);
		fireEvent.click(button);
		expect(button.getAttribute("aria-pressed")).toBe("false");
		expect(card()).toBeNull();
		expect(q(".toolkit-corridor-fill")).toHaveLength(0);
		expect(useToolkit.getState().corridor).toBeNull();
	});

	it("the × button turns the tool off leaving nothing behind (§4.2)", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(corridorButton());
		clickAt(map, 300, 300);
		clickAt(map, 500, 300);
		const close = within(card() as HTMLElement).getByRole("button", {
			name: "Turn off the corridor tool",
		});
		fireEvent.click(close);
		expect(useToolkit.getState().activeTool).toBeNull();
		expect(useToolkit.getState().corridor).toBeNull();
		expect(q(".toolkit-corridor-fill")).toHaveLength(0);
	});

	it("Esc leaves nothing behind and does not reach the page (§4.2)", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(corridorButton());
		clickAt(map, 300, 300);
		const other = vi.fn();
		window.addEventListener("keydown", other);
		fireEvent.keyDown(document.body, { key: "Escape" });
		expect(useToolkit.getState().corridor).toBeNull();
		expect(useToolkit.getState().activeTool).toBeNull();
		expect(other).not.toHaveBeenCalled();
		window.removeEventListener("keydown", other);
	});

	it("taps add, move and finish points with the measure hit rules (§4.2)", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(corridorButton());
		// add two points (100 px apart: 0.1° = 1112 m)
		clickAt(map, 300, 300);
		clickAt(map, 400, 300);
		expect(useToolkit.getState().corridor?.points).toHaveLength(2);
		expect(useToolkit.getState().corridor?.finished).toBe(false);
		// a tap within the hit radius (8 px mouse) of the LAST point finishes
		clickAt(map, 403, 300);
		expect(useToolkit.getState().corridor?.finished).toBe(true);
		expect(
			(
				within(card() as HTMLElement).getByRole("button", {
					name: "Done",
				}) as HTMLButtonElement
			).disabled,
		).toBe(true);
		// a tap after finishing starts a new line
		clickAt(map, 500, 400);
		expect(useToolkit.getState().corridor?.points).toHaveLength(1);
		expect(useToolkit.getState().corridor?.finished).toBe(false);
		// a tap near an existing point moves it, not adds
		clickAt(map, 502, 400);
		expect(useToolkit.getState().corridor?.points).toHaveLength(1);
	});

	it("Done and Undo behave like the measure card", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(corridorButton());
		const inCard = within(card() as HTMLElement);
		const done = inCard.getByRole("button", {
			name: "Done",
		}) as HTMLButtonElement;
		const undo = inCard.getByRole("button", {
			name: "Undo last point",
		}) as HTMLButtonElement;
		expect(done.disabled).toBe(true);
		expect(undo.disabled).toBe(true);
		clickAt(map, 300, 300);
		expect(undo.disabled).toBe(false);
		expect(done.disabled).toBe(true);
		clickAt(map, 500, 300);
		expect(done.disabled).toBe(false);
		fireEvent.click(undo);
		expect(useToolkit.getState().corridor?.points).toHaveLength(1);
		clickAt(map, 500, 300);
		fireEvent.click(done);
		expect(useToolkit.getState().corridor?.finished).toBe(true);
	});

	it("the card shows the length and the area in the §6 ballpark", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(corridorButton());
		// 100 px = 0.1° ≈ 11.1 km east at the equator of the fake projection
		clickAt(map, 300, 300);
		clickAt(map, 400, 300);
		expect(card()?.textContent).toMatch(/Length 11\.\d+ km/);
		// 100 m buffer: strip ≈ 2.22 km² + caps ≈ 0.03 km² → "2.25 km²"-ish
		expect(card()?.textContent).toMatch(/Area 2\.2\d km²/);
	});

	it("the width select and the + − keys step through the list (§4.2)", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(corridorButton());
		clickAt(map, 300, 300);
		clickAt(map, 400, 300);
		const inCard = within(card() as HTMLElement);
		const select = inCard.getByLabelText("Buffer width") as HTMLSelectElement;
		expect(
			Array.from(select.options).map((option) => option.textContent),
		).toEqual(["50 m", "100 m", "250 m", "500 m", "1 km", "2 km"]);
		fireEvent.change(select, { target: { value: "500" } });
		expect(useToolkit.getState().corridor?.width).toBe(500);
		const zoom = vi.fn(); // what MapLibre's keyboard handler would see
		window.addEventListener("keydown", zoom);
		fireEvent.keyDown(document.body, { key: "+", code: "Equal" });
		expect(useToolkit.getState().corridor?.width).toBe(1000);
		fireEvent.keyDown(document.body, { key: "-", code: "Minus" });
		expect(useToolkit.getState().corridor?.width).toBe(500);
		expect(zoom).not.toHaveBeenCalled();
		window.removeEventListener("keydown", zoom);
		// the buttons match the keys
		fireEvent.click(inCard.getByRole("button", { name: "Wider buffer" }));
		expect(useToolkit.getState().corridor?.width).toBe(1000);
		fireEvent.click(inCard.getByRole("button", { name: "Narrower buffer" }));
		expect(useToolkit.getState().corridor?.width).toBe(500);
	});

	it("Backspace undoes; Enter at the map's focus adds the view centre (§4.2)", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(corridorButton());
		clickAt(map, 300, 300);
		fireEvent.keyDown(document.body, { key: "Backspace" });
		expect(useToolkit.getState().corridor?.points).toHaveLength(0);
		// Enter needs the map canvas focused
		fireEvent.keyDown(document.body, { key: "Enter" });
		expect(useToolkit.getState().corridor?.points).toHaveLength(0);
		map.getCanvas().focus(); // the map has focus (the measure test's pattern)
		fireEvent.keyDown(map.getCanvas(), { key: "Enter" });
		// the fake map's centre is (0.4, -0.3)
		expect(useToolkit.getState().corridor?.points).toEqual([[0.4, -0.3]]);
	});
});

describe("one pointer tool at a time (§3.2)", () => {
	it("activating the corridor removes an active measure drawing (turnOff's letter)", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		act(() => {
			useMeasure.getState().toggle("distance");
			useMeasure.getState().addPoint([0.3, -0.3]);
		});
		expect(useMeasure.getState().activeTool).toBe("distance");
		fireEvent.click(corridorButton());
		expect(useMeasure.getState().activeTool).toBeNull();
		expect(useMeasure.getState().distance).toBeNull();
		expect(useToolkit.getState().activeTool).toBe("corridor");
	});

	it("a measure tool activating keeps the corridor drawing visible (the circles rule)", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(corridorButton());
		clickAt(map, 300, 300);
		clickAt(map, 500, 300);
		expect(q(".toolkit-corridor-fill")).toHaveLength(1);
		act(() => {
			useMeasure.getState().toggle("distance");
		});
		expect(useToolkit.getState().activeTool).toBeNull();
		// the ring and the dashed centerline stay on the map
		expect(q(".toolkit-corridor-fill")).toHaveLength(1);
		expect(q(".toolkit-corridor-line")).toHaveLength(1);
		expect(useToolkit.getState().corridor?.points).toHaveLength(2);
		// the dots belong to the active tool only
		expect(q(".toolkit-dot")).toHaveLength(0);
		// and the card is gone with the tool
		expect(card()).toBeNull();
	});

	it("double-click zoom is off while the tool is active and restored after", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(corridorButton());
		expect(map.calls.disable).toBe(1);
		fireEvent.click(corridorButton());
		expect(map.calls.enable).toBe(1);
		expect(map.calls.disable).toBe(1);
	});

	it("the map container carries is-measuring while a tool is active", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(corridorButton());
		expect(map.classes.has("is-measuring")).toBe(true);
		fireEvent.click(corridorButton());
		expect(map.classes.has("is-measuring")).toBe(false);
	});
});

describe("makeToolkitTap", () => {
	it("ignores taps when no toolkit tool is active", () => {
		const tap = makeToolkitTap({
			project: ([lng, lat]) => ({ x: lng, y: -lat }),
		});
		expect(() => tap({ x: 0, y: 0 }, [1, 1])).not.toThrow();
		expect(useToolkit.getState().corridor).toBeNull();
	});
});

describe("buildToolkitScene", () => {
	const projector = {
		project: ([lng, lat]: [number, number]) => ({
			x: lng * 1000,
			y: -lat * 1000,
		}),
		viewport: { width: 800, height: 600 },
	};

	it("is empty with nothing drawn", () => {
		const scene = buildToolkitScene(useToolkit.getState(), projector, false);
		expect(scene.empty).toBe(true);
		expect(scene.corridorRingData).toBeNull();
	});

	it("draws the ring and the centerline from two points, dots while active", () => {
		useToolkit.setState({
			activeTool: "corridor",
			corridor: {
				points: [
					[0.3, -0.3],
					[0.4, -0.3],
				],
				finished: false,
				width: 100,
			},
		});
		const scene = buildToolkitScene(useToolkit.getState(), projector, false);
		expect(scene.empty).toBe(false);
		expect(scene.corridorRingData).toMatch(/^M.*Z$/);
		expect(scene.corridorLineData).toBe("M300.0 300.0 L400.0 300.0");
		expect(scene.dots).toHaveLength(2);
	});

	it("keeps the drawing without dots once another tool takes over", () => {
		useToolkit.setState({
			activeTool: null,
			corridor: {
				points: [
					[0.3, -0.3],
					[0.4, -0.3],
				],
				finished: false,
				width: 100,
			},
		});
		const scene = buildToolkitScene(useToolkit.getState(), projector, false);
		expect(scene.corridorRingData).not.toBeNull();
		expect(scene.dots).toHaveLength(0);
	});

	it("shows the crosshair only while a tool is active and the map has focus", () => {
		useToolkit.setState({
			activeTool: "corridor",
			corridor: { points: [], finished: false, width: 100 },
		});
		const scene = buildToolkitScene(useToolkit.getState(), projector, true);
		expect(scene.crosshair).toEqual({ x: 400, y: 300 });
		const unfocused = buildToolkitScene(
			useToolkit.getState(),
			projector,
			false,
		);
		expect(unfocused.crosshair).toBeNull();
	});
});

describe("the export card (§4.3)", () => {
	const exportButton = () =>
		screen.getByRole("button", { name: "Export map" }) as HTMLButtonElement;

	it("opens and closes the card; the three actions are one-shot buttons", () => {
		render(<MapToolkit credits="C" suburbs={null} />);
		const button = exportButton();
		expect(button.getAttribute("aria-expanded")).toBe("false");
		fireEvent.click(button);
		expect(button.getAttribute("aria-expanded")).toBe("true");
		const card = document.querySelector('[data-toolkit-card="export"]');
		expect(card).not.toBeNull();
		for (const name of ["Download PNG", "Download SVG", "Print"]) {
			expect(
				within(card as HTMLElement).getByRole("button", { name }),
			).not.toBeNull();
		}
		// none of them is a toggle
		for (const action of within(card as HTMLElement).getAllByRole("button")) {
			expect(action.getAttribute("aria-pressed")).toBeNull();
		}
		fireEvent.click(button);
		expect(document.querySelector('[data-toolkit-card="export"]')).toBeNull();
	});

	it("the × closes the card", () => {
		render(<MapToolkit credits="C" suburbs={null} />);
		fireEvent.click(exportButton());
		const close = within(
			document.querySelector('[data-toolkit-card="export"]') as HTMLElement,
		).getByRole("button", { name: "Close export" });
		fireEvent.click(close);
		expect(document.querySelector('[data-toolkit-card="export"]')).toBeNull();
	});

	it("SVG: captures the canvas, composes and downloads the .svg", async () => {
		// the jsdom canvas cannot toDataURL: stub the capture
		map.getCanvas().toDataURL = () => "data:image/png;base64,QUJD";
		const originalGetMap = map.getMap.bind(map);
		(map as unknown as { getMap: () => unknown }).getMap = () => ({
			...originalGetMap(),
			triggerRepaint: () => {},
			once: (_type: string, listener: () => void) => listener(),
		});
		const createObjectURL = vi
			.spyOn(URL, "createObjectURL")
			.mockReturnValue("blob:fake");
		render(<MapToolkit credits="C" suburbs={null} />);
		fireEvent.click(exportButton());
		fireEvent.click(
			within(
				document.querySelector('[data-toolkit-card="export"]') as HTMLElement,
			).getByRole("button", { name: "Download SVG" }),
		);
		await act(async () => {
			await Promise.resolve();
		});
		expect(createObjectURL).toHaveBeenCalled();
		expect(useToolkit.getState().announcement?.text).toBe("Export started");
		createObjectURL.mockRestore();
	});

	it("a failed capture announces the honest failure", async () => {
		render(<MapToolkit credits="C" suburbs={null} />);
		fireEvent.click(exportButton());
		fireEvent.click(
			within(
				document.querySelector('[data-toolkit-card="export"]') as HTMLElement,
			).getByRole("button", { name: "Download PNG" }),
		);
		await act(async () => {
			await Promise.resolve();
		});
		expect(useToolkit.getState().announcement?.text).toBe("Export failed");
	});

	it("overlay checkboxes start ticked; All overlays toggles the three", () => {
		render(<MapToolkit credits="C" suburbs={null} />);
		fireEvent.click(exportButton());
		const card = document.querySelector(
			'[data-toolkit-card="export"]',
		) as HTMLElement;
		const box = (name: string) =>
			within(card).getByRole("checkbox", { name }) as HTMLInputElement;
		for (const name of ["All overlays", "Landmarks", "Labels", "My drawings"])
			expect(box(name).checked, name).toBe(true);
		// unticking one unticks All, the others stay
		fireEvent.click(box("Labels"));
		expect(box("Labels").checked).toBe(false);
		expect(box("All overlays").checked).toBe(false);
		expect(box("Landmarks").checked).toBe(true);
		// All off clears every one; All on restores every one
		fireEvent.click(box("All overlays"));
		for (const name of ["Landmarks", "Labels", "My drawings"])
			expect(box(name).checked, name).toBe(true);
		fireEvent.click(box("All overlays"));
		for (const name of ["All overlays", "Landmarks", "Labels", "My drawings"])
			expect(box(name).checked, name).toBe(false);
	});

	it("unticking Labels and Landmarks removes them from the SVG download", async () => {
		map.getCanvas().toDataURL = () => "data:image/png;base64,QUJD";
		const originalGetMap = map.getMap.bind(map);
		(map as unknown as { getMap: () => unknown }).getMap = () => ({
			...originalGetMap(),
			triggerRepaint: () => {},
			once: (_type: string, listener: () => void) => listener(),
		});
		// planted overlays in the real DOM shapes, with stubbed rects
		const rect = (x: number, y: number, w: number, h: number) =>
			() =>
				({
					left: x,
					top: y,
					right: x + w,
					bottom: y + h,
					width: w,
					height: h,
					x,
					y,
					toJSON: () => ({}),
				}) as DOMRect;
		map.getCanvas().getBoundingClientRect = rect(0, 0, 800, 600);
		const suburb = document.createElement("div");
		suburb.className = "suburb-label";
		suburb.textContent = "Carlton";
		suburb.getBoundingClientRect = rect(300, 200, 60, 14);
		document.body.appendChild(suburb);
		const marker = document.createElement("button");
		marker.className = "landmark-marker";
		marker.dataset.visible = "true";
		marker.innerHTML =
			'<img class="landmark-marker-img" src="/landmarks/flinders-street-station.webp" alt="">' +
			'<span class="landmark-marker-label">Flinders Street</span>';
		marker.getBoundingClientRect = rect(365, 280, 70, 47);
		(marker.querySelector("img") as HTMLImageElement).getBoundingClientRect =
			rect(380, 280, 40, 32);
		(
			marker.querySelector(".landmark-marker-label") as HTMLElement
		).getBoundingClientRect = rect(365, 313, 70, 14);
		document.body.appendChild(marker);
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockRejectedValue(new Error("offline in test"));
		const blobs: Blob[] = [];
		const createObjectURL = vi
			.spyOn(URL, "createObjectURL")
			.mockImplementation((blob) => {
				blobs.push(blob as Blob);
				return "blob:fake";
			});
		try {
			render(<MapToolkit credits="C" suburbs={null} />);
			fireEvent.click(exportButton());
			const card = document.querySelector(
				'[data-toolkit-card="export"]',
			) as HTMLElement;
			const downloadSvg = () =>
				fireEvent.click(
					within(card).getByRole("button", { name: "Download SVG" }),
				);
			// default: both overlays in the file
			downloadSvg();
			await act(async () => {
				await Promise.resolve();
			});
			const withOverlays = await blobs[0].text();
			expect(withOverlays).toContain("Carlton");
			expect(withOverlays).toContain("Flinders Street");
			expect(withOverlays).toContain("flinders-street-station.webp");
			// unticked: the clean map, neither in the file
			fireEvent.click(within(card).getByRole("checkbox", { name: "Labels" }));
			fireEvent.click(
				within(card).getByRole("checkbox", { name: "Landmarks" }),
			);
			downloadSvg();
			await act(async () => {
				await Promise.resolve();
			});
			const clean = await blobs[1].text();
			expect(clean).not.toContain("Carlton");
			expect(clean).not.toContain("Flinders Street");
			expect(clean).not.toContain("flinders-street-station");
		} finally {
			suburb.remove();
			marker.remove();
			fetchSpy.mockRestore();
			createObjectURL.mockRestore();
		}
	});

	it("Print fills the header block and calls window.print", () => {
		const print = vi.spyOn(window, "print").mockImplementation(() => {});
		render(<MapToolkit credits="C" suburbs={null} />);
		fireEvent.click(exportButton());
		fireEvent.click(
			within(
				document.querySelector('[data-toolkit-card="export"]') as HTMLElement,
			).getByRole("button", { name: "Print" }),
		);
		expect(print).toHaveBeenCalled();
		const line = document.querySelector(".toolkit-print-line");
		expect(line?.textContent).toContain("Metropolitan Melbourne");
		// the print header always carries today's date (sceneDate, §4.3) —
		// the first draft hard-coded "30 December", which failed on rollover
		expect(line?.textContent).toContain(sceneDate(new Date()));
		expect(line?.textContent).toMatch(/≈ 1:\d[\d,]*/);
		// the view centre closes the line (the fake map's centre)
		expect(line?.textContent).toContain("0.3000°S 0.4000°E");
		expect(
			document.querySelector(".toolkit-print-credits")?.textContent,
		).toContain("Map data © OpenStreetMap contributors");
		print.mockRestore();
	});
});

describe("hidden by default (owner request, 2026-12-31)", () => {
	it("a fresh load shows only the compact Tools button: no bar, no options", () => {
		useToolkit.setState({ open: false });
		render(<MapToolkit credits="" suburbs={null} />);
		expect(document.querySelector("fieldset.toolkit-bar")).toBeNull();
		expect(screen.queryByRole("button", { name: "Corridor buffer" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Elevation profile" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Export map" })).toBeNull();
		const tools = screen.getByRole("button", { name: "Tools" });
		expect(tools.getAttribute("aria-expanded")).toBe("false");
	});

	it("Tools opens the full bar; Hide tools returns to just the button", () => {
		useToolkit.setState({ open: false });
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(screen.getByRole("button", { name: "Tools" }));
		expect(document.querySelector("fieldset.toolkit-bar")).not.toBeNull();
		expect(corridorButton()).not.toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Hide tools" }));
		expect(document.querySelector("fieldset.toolkit-bar")).toBeNull();
		expect(screen.getByRole("button", { name: "Tools" })).not.toBeNull();
	});

	it("hiding while a tool is active releases the pointer and keeps the drawing", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(
			screen.getByRole("button", { name: "Elevation profile" }),
		);
		clickAt(map, 300, 300);
		clickAt(map, 500, 300);
		expect(useToolkit.getState().profile?.points).toHaveLength(2);
		fireEvent.click(screen.getByRole("button", { name: "Hide tools" }));
		const state = useToolkit.getState();
		expect(state.open).toBe(false);
		expect(state.activeTool).toBeNull();
		expect(state.profile?.points).toHaveLength(2);
		// taps belong to the map again while hidden
		clickAt(map, 600, 400);
		expect(useToolkit.getState().profile?.points).toHaveLength(2);
		// reopening and re-activating resumes the same line
		fireEvent.click(screen.getByRole("button", { name: "Tools" }));
		fireEvent.click(
			screen.getByRole("button", { name: "Elevation profile" }),
		);
		expect(useToolkit.getState().profile?.points).toHaveLength(2);
	});

	it("a tap that drifts a few px still adds a point (the elevation bug)", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(
			screen.getByRole("button", { name: "Elevation profile" }),
		);
		// 6 px diagonal drift ≈ 8.5 px: MapLibre's click (3 px tolerance)
		// dropped this; a real finger/trackpad tap drifts this much
		clickAt(map, 300, 300, 6);
		expect(useToolkit.getState().profile?.points).toHaveLength(1);
		clickAt(map, 500, 300, 6);
		expect(useToolkit.getState().profile?.points).toHaveLength(2);
		// a long drift is a pan, not a tap: no point
		clickAt(map, 600, 400, 30);
		expect(useToolkit.getState().profile?.points).toHaveLength(2);
	});
});
