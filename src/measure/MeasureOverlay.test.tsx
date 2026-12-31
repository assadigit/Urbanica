// @vitest-environment jsdom
/**
 * Component tests for the SVG drawing: dots, handles, labels, drag by
 * pointer events, and the pure scene builder with a known projection.
 */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeMap, type FakeMap } from "./fakeMap";
import { buildScene, MeasureOverlay } from "./MeasureOverlay";
import { useMeasure, type MeasureState } from "./store";

const mapRef = vi.hoisted(() => ({ current: null as FakeMap | null }));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: mapRef.current, currentMapId: "fake" }),
}));

/** 1° = 1000 px, y downwards — the same as the fake map's projection. */
const projector = {
	project: ([lng, lat]: [number, number]) => ({ x: lng * 1000, y: -lat * 1000 }),
	viewport: { width: 800, height: 600 },
};
const ll = (x: number, y: number): [number, number] => [x / 1000, -y / 1000];

const reset = (): void => {
	useMeasure.setState({
		activeTool: null,
		distance: null,
		area: null,
		circles: null,
		announcement: null,
	});
};

beforeEach(() => {
	reset();
	mapRef.current = createFakeMap();
	// jsdom has no pointer capture
	Element.prototype.setPointerCapture ??= (() => {});
	Element.prototype.releasePointerCapture ??= (() => {});
	Element.prototype.hasPointerCapture ??= (() => false);
});

afterEach(() => {
	cleanup();
	reset();
});

const renderOverlay = (props: Partial<Parameters<typeof MeasureOverlay>[0]> = {}) => {
	const onTap = vi.fn();
	const onDragEnd = vi.fn();
	const view = render(
		<MeasureOverlay mapFocused={false} onTap={onTap} onDragEnd={onDragEnd} {...props} />,
	);
	return { ...view, onTap, onDragEnd };
};
const q = (selector: string) => Array.from(document.querySelectorAll(selector));
const handle = (index: number) =>
	document.querySelectorAll(".measure-handle")[index] as SVGCircleElement;

describe("buildScene", () => {
	const base: MeasureState = useMeasure.getState();

	it("is empty with nothing drawn", () => {
		expect(buildScene({ ...base, activeTool: null }, projector, false).empty).toBe(true);
		expect(buildScene({ ...base, activeTool: "distance" }, projector, false).empty).toBe(true);
	});

	it("distance: line through the points, a dot and a handle per point, labels only on segments of 48 px or more, the total at the last point", () => {
		const scene = buildScene(
			{
				...base,
				activeTool: "distance",
				distance: { points: [ll(0, 0), ll(100, 0), ll(104, 0)], finished: false },
			},
			projector,
			false,
		);
		expect(scene.empty).toBe(false);
		expect(scene.points).toHaveLength(3);
		expect(scene.lineData).toBe("M0.0 0.0 L100.0 0.0 L104.0 0.0");
		expect(scene.lineData?.endsWith("Z")).toBe(false);
		expect(scene.segments.map((segment) => segment.shown)).toEqual([true, false]);
		expect(scene.segments[0]).toMatchObject({ x: 50, y: 0, shown: true });
		expect(scene.total).toMatchObject({ x: 104, y: 0, text: "11.6 km" });
		expect(scene.fillPoints).toBeNull();
		expect(scene.crosshair).toBeNull();
	});

	it("distance: no total with fewer than two points; no handles while another tool is active", () => {
		const one = buildScene(
			{ ...base, activeTool: "distance", distance: { points: [ll(0, 0)], finished: false } },
			projector,
			false,
		);
		expect(one.total).toBeNull();
		const inactive = buildScene(
			{
				...base,
				activeTool: "circles",
				circles: { centre: ll(400, 300), spacing: 250, count: 3, suburb: null },
				distance: { points: [ll(0, 0), ll(100, 0)], finished: true },
			},
			projector,
			false,
		);
		expect(inactive.lineData).toBeTruthy();
		expect(inactive.points).toHaveLength(0);
		expect(inactive.centreHandle).toBe(true);
	});

	it("area: filled from three points, outline closed once finished", () => {
		const open = buildScene(
			{
				...base,
				activeTool: "area",
				area: { points: [ll(0, 0), ll(100, 0), ll(100, 100)], finished: false },
			},
			projector,
			false,
		);
		expect(open.fillPoints).toBe("0.0,0.0 100.0,0.0 100.0,100.0");
		expect(open.lineData?.endsWith("Z")).toBe(false);
		expect(open.total).toBeNull();
		const closed = buildScene(
			{
				...base,
				activeTool: "area",
				area: { points: [ll(0, 0), ll(100, 0), ll(100, 100)], finished: true },
			},
			projector,
			false,
		);
		expect(closed.lineData?.endsWith("Z")).toBe(true);
	});

	it("circles: a ring per circle, a label per ring at its north point, the centre draggable while the tool is active", () => {
		const scene = buildScene(
			{
				...base,
				activeTool: "circles",
				circles: { centre: ll(400, 300), spacing: 10000, count: 3, suburb: null },
			},
			projector,
			false,
		);
		expect(scene.rings).toHaveLength(3);
		for (const ring of scene.rings)
			expect(ring.data.match(/L/g)).toHaveLength(127);
		expect(scene.circleLabels.map((label) => [label.text, label.shown])).toEqual([
			["10 km", true],
			["20 km", true],
			["30 km", true],
		]);
		// north of the centre: same x, smaller y, in order of radius
		const [inner, outer] = [scene.circleLabels[0], scene.circleLabels[2]];
		expect(inner.x).toBeCloseTo(400, 6);
		expect(inner.y).toBeLessThan(300);
		expect(outer.y).toBeLessThan(inner.y);
		expect(scene.centre).toEqual({ x: 400, y: 300 });
		expect(scene.centreHandle).toBe(true);
	});

	it("circles: labels that would overlap drop the inner ones first; the outermost is always labelled", () => {
		const scene = buildScene(
			{
				...base,
				activeTool: "circles",
				circles: { centre: ll(400, 300), spacing: 250, count: 3, suburb: null },
			},
			projector,
			false,
		);
		// 250 m is about 2 px here: the three north points almost coincide
		expect(scene.circleLabels.map((label) => label.shown)).toEqual([false, false, true]);
	});

	it("shows the centre crosshair only when the map has focus and a point tool is active", () => {
		const distance = { points: [ll(0, 0)], finished: false };
		expect(
			buildScene({ ...base, activeTool: "distance", distance }, projector, true).crosshair,
		).toEqual({ x: 400, y: 300 });
		expect(
			buildScene({ ...base, activeTool: "distance", distance }, projector, false).crosshair,
		).toBeNull();
		expect(
			buildScene(
				{ ...base, activeTool: "circles", circles: { centre: null, spacing: 250, count: 3, suburb: null } },
				projector,
				true,
			).crosshair,
		).toBeNull();
		// the crosshair alone is a drawing
		expect(
			buildScene({ ...base, activeTool: "area" }, projector, true).empty,
		).toBe(false);
	});
});

describe("MeasureOverlay", () => {
	it("renders nothing with no drawing", () => {
		renderOverlay();
		expect(document.querySelector(".measure-overlay")).toBeNull();
	});

	it("renders dots, handles, the line and the labels for the active distance tool, and follows map moves", () => {
		useMeasure.setState({
			activeTool: "distance",
			distance: { points: [ll(0, 0), ll(100, 0)], finished: false },
		});
		renderOverlay();
		expect(q(".measure-dot")).toHaveLength(2);
		expect(q(".measure-handle")).toHaveLength(2);
		expect(q(".measure-line")).toHaveLength(1);
		expect(q(".measure-label")).toHaveLength(1);
		expect(q(".measure-total")).toHaveLength(1);
		expect(handle(0).getAttribute("pointer-events")).toBeNull(); // CSS decides
		expect(handle(0).classList.contains("measure-handle")).toBe(true);
	});

	it("carries the bearing on every segment pill (the toolkit round's §4.1)", () => {
		// a meridian line drawn north → south reads exactly `180° S` (§6);
		// ll maps screen y downwards, so the first point is the northern one
		useMeasure.setState({
			activeTool: "distance",
			distance: { points: [ll(0, -100), ll(0, 0)], finished: false },
		});
		renderOverlay();
		const label = document.querySelector(".measure-label");
		expect(label?.textContent).toMatch(/· 180° S$/);
		// east along the equator reads `90° E` — the great-circle truth there
		act(() => {
			useMeasure.setState({
				activeTool: "distance",
				distance: { points: [ll(0, 0), ll(100, 0)], finished: false },
			});
		});
		expect(document.querySelector(".measure-label")?.textContent).toMatch(
			/· 90° E$/,
		);
		// area segments carry bearings too (segmentLabels runs for both)
		act(() => {
			useMeasure.setState({
				activeTool: "area",
				area: {
					points: [ll(0, -100), ll(0, 0), ll(100, 0)],
					finished: false,
				},
			});
		});
		expect(q(".measure-label").length).toBe(2);
		for (const label of q(".measure-label")) {
			expect(label.textContent).toMatch(/· \d+° /);
		}
	});

	it("a tap on a handle (press and release without moving) is a tap at that spot", () => {
		useMeasure.setState({
			activeTool: "distance",
			distance: { points: [ll(100, 100)], finished: false },
		});
		const { onTap } = renderOverlay();
		fireEvent.pointerDown(handle(0), { pointerId: 1, pointerType: "mouse", button: 0, clientX: 100, clientY: 100 });
		expect(onTap).not.toHaveBeenCalled();
		fireEvent.pointerUp(handle(0), { pointerId: 1, pointerType: "mouse", button: 0, clientX: 100, clientY: 100 });
		expect(onTap).toHaveBeenCalledTimes(1);
		expect(onTap.mock.calls[0][0]).toEqual({ x: 100, y: 100 });
		expect(onTap.mock.calls[0][1]).toEqual([0.1, -0.1]);
	});

	it("dragging a handle moves the point and reports the end of the drag", () => {
		useMeasure.setState({
			activeTool: "distance",
			distance: { points: [ll(100, 100), ll(300, 100)], finished: false },
		});
		const { onTap, onDragEnd } = renderOverlay();
		fireEvent.pointerDown(handle(1), { pointerId: 7, pointerType: "touch", button: 0, clientX: 300, clientY: 100 });
		fireEvent.pointerMove(handle(1), { pointerId: 7, pointerType: "touch", clientX: 301, clientY: 100 }); // under the threshold
		expect(useMeasure.getState().distance?.points[1]).toEqual([0.3, -0.1]);
		fireEvent.pointerMove(handle(1), { pointerId: 7, pointerType: "touch", clientX: 350, clientY: 160 });
		expect(useMeasure.getState().distance?.points[1]).toEqual([0.35, -0.16]);
		fireEvent.pointerUp(handle(1), { pointerId: 7, pointerType: "touch", clientX: 350, clientY: 160 });
		expect(onDragEnd).toHaveBeenCalledTimes(1);
		expect(onTap).not.toHaveBeenCalled();
		// the handle followed the point
		expect(handle(1).getAttribute("cx")).toBe("350");
	});

	it("a drag that is cancelled leaves no session behind", () => {
		useMeasure.setState({
			activeTool: "distance",
			distance: { points: [ll(100, 100)], finished: false },
		});
		const { onTap, onDragEnd } = renderOverlay();
		fireEvent.pointerDown(handle(0), { pointerId: 2, pointerType: "mouse", button: 0, clientX: 100, clientY: 100 });
		fireEvent.pointerCancel(handle(0), { pointerId: 2, pointerType: "mouse" });
		fireEvent.pointerUp(handle(0), { pointerId: 2, pointerType: "mouse", clientX: 100, clientY: 100 });
		expect(onTap).not.toHaveBeenCalled();
		expect(onDragEnd).not.toHaveBeenCalled();
	});

	it("ignores a right-click press on a handle", () => {
		useMeasure.setState({
			activeTool: "distance",
			distance: { points: [ll(100, 100)], finished: false },
		});
		const { onTap } = renderOverlay();
		fireEvent.pointerDown(handle(0), { pointerId: 3, pointerType: "mouse", button: 2, clientX: 100, clientY: 100 });
		fireEvent.pointerUp(handle(0), { pointerId: 3, pointerType: "mouse", button: 2, clientX: 100, clientY: 100 });
		expect(onTap).not.toHaveBeenCalled();
	});

	it("circles: rings, white-pill labels and a draggable centre; only the outermost label when they would overlap", () => {
		useMeasure.setState({
			activeTool: "circles",
			circles: { centre: ll(400, 300), spacing: 10000, count: 3, suburb: null },
		});
		renderOverlay();
		expect(q(".measure-circle")).toHaveLength(3);
		expect(q(".measure-centre-dot")).toHaveLength(1);
		expect(q("[data-centre-handle]")).toHaveLength(1);
		expect(q(".measure-circle-label text").map((node) => node.textContent)).toEqual(["10 km", "20 km", "30 km"]);
		expect(q(".measure-handle")).toHaveLength(1);

		act(() => {
			useMeasure.setState({ circles: { centre: ll(400, 300), spacing: 250, count: 3, suburb: null } });
		});
		expect(q(".measure-circle-label text").map((node) => node.textContent)).toEqual(["750 m"]);

		fireEvent.pointerDown(document.querySelector("[data-centre-handle]") as Element, { pointerId: 4, pointerType: "mouse", button: 0, clientX: 400, clientY: 300 });
		fireEvent.pointerMove(document.querySelector("[data-centre-handle]") as Element, { pointerId: 4, pointerType: "mouse", clientX: 420, clientY: 300 });
		expect(useMeasure.getState().circles?.centre).toEqual([0.42, -0.3]);
	});

	it("area: the fill appears from three points", () => {
		useMeasure.setState({
			activeTool: "area",
			area: { points: [ll(0, 0), ll(100, 0)], finished: false },
		});
		renderOverlay();
		expect(q(".measure-fill")).toHaveLength(0);
		act(() => {
			useMeasure.setState({ area: { points: [ll(0, 0), ll(100, 0), ll(100, 100)], finished: false } });
		});
		expect(q(".measure-fill")).toHaveLength(1);
		expect(q(".measure-handle")).toHaveLength(3);
	});

	it("shows the crosshair when the map has focus", () => {
		useMeasure.setState({ activeTool: "area" });
		const { rerender } = renderOverlay();
		expect(q(".measure-crosshair")).toHaveLength(0);
		rerender(<MeasureOverlay mapFocused onTap={vi.fn()} onDragEnd={vi.fn()} />);
		expect(q(".measure-crosshair")).toHaveLength(1);
	});

	it("the drawing follows the map's move events", () => {
		useMeasure.setState({
			activeTool: "distance",
			distance: { points: [ll(100, 100)], finished: false },
		});
		renderOverlay();
		expect(handle(0).getAttribute("cx")).toBe("100");
		for (const listener of mapRef.current?.listeners.get("move") ?? []) listener({});
		expect(handle(0).getAttribute("cx")).toBe("100");
		expect(mapRef.current?.listeners.get("move")?.size).toBe(1);
	});
});
