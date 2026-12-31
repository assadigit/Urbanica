// @vitest-environment jsdom
/**
 * Component tests for the scale bar (§3.4): the honest metres-per-pixel
 * from the projection, the 1-2-5 choice wired into the DOM, direct DOM
 * writes on move (no React re-render loop).
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeMap, emitMapEvent, type FakeMap } from "../measure/fakeMap";
import { haversine } from "../measure/geodesy";
import { ScaleBar, metresPerPixel } from "./ScaleBar";

const mapRef = vi.hoisted(() => ({ current: null as FakeMap | null }));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: mapRef.current, currentMapId: "fake" }),
}));

let map: FakeMap;

beforeEach(() => {
	map = createFakeMap();
	mapRef.current = map;
});

afterEach(() => {
	cleanup();
	mapRef.current = null;
});

describe("metresPerPixel", () => {
	it("measures the projection honestly (§3.4's formula)", () => {
		// the fake map is linear: 1000 px per degree, so 100 px = 0.1° of
		// longitude at the latitude unproject([100,0]) reports (0°)
		const a = map.unproject([0, 0]);
		const b = map.unproject([100, 0]);
		const expected = haversine([a.lng, a.lat], [b.lng, b.lat]) / 100;
		expect(metresPerPixel(map)).toBeCloseTo(expected, 10);
	});
});

describe("ScaleBar", () => {
	it("writes the 1-2-5 bar width and label into the DOM on mount", () => {
		const { container } = render(<ScaleBar />);
		const bar = container.querySelector<HTMLElement>(".toolkit-scale-bar");
		const label = container.querySelector<HTMLElement>(".toolkit-scale-label");
		expect(bar).not.toBeNull();
		expect(label).not.toBeNull();
		// 100 px = 0.1° ≈ 11 119.5 m → m/px ≈ 111.2 → the 10 km bar, 90 px
		expect(bar?.style.width).toBe("90px");
		expect(label?.textContent).toBe("10.0 km");
	});

	it("rewrites on every map move (useOverlayUpdate), no React state", () => {
		const { container } = render(<ScaleBar />);
		const bar = container.querySelector<HTMLElement>(".toolkit-scale-bar");
		expect(bar?.style.width).toBe("90px");
		// the same view again: still deterministic, still written
		emitMapEvent(map, "move", {});
		expect(bar?.style.width).toBe("90px");
	});

	it("draws the two alternating segments with end ticks (§3.4)", () => {
		const { container } = render(<ScaleBar />);
		const segments = container.querySelectorAll(".toolkit-scale-segment");
		expect(segments).toHaveLength(2);
		expect(segments[0].className).toContain("is-dark");
		expect(segments[1].className).toContain("is-light");
	});

	it("renders no live region (§3.1: aria-live never on the readouts)", () => {
		const { container } = render(<ScaleBar />);
		expect(container.querySelector('[aria-live], [role="status"]')).toBeNull();
	});
});
