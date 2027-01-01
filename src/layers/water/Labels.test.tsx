// @vitest-environment jsdom
/**
 * Characterization tests for the water-caption pass (src/layers/water/
 * Labels.tsx), captured before any of this lane's refactoring. The
 * captions are module data (Port Phillip Bay, Yarra River), so the cases
 * pin: showing both at their anchors, yielding to the suburb pass's
 * rectangles, the header-zone clipping, the transform being written even
 * for hidden captions, frozen pans and the fonts-ready re-measure.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearOwnLabels, labelsOf, placeLabel } from "../../map/overlay";
import WaterLabels from "./Labels";

/* ------------------------------------------------------------------ *
 * The fake map and DOM doubles (inlined per test file: a shared module
 * would add public exports to this lane and change A0's export-contract
 * snapshot, ruling R17 — see the request file
 * refactor/requests/a2-test-double-module.md).
 * ------------------------------------------------------------------ */

/** The MapRef surface the overlay passes use (see src/map/overlay.ts). */
type FakeMap = {
	on(event: string, handler: () => void): void;
	off(event: string, handler: () => void): void;
	fire(event: string): void;
	getZoom(): number;
	setZoom(zoom: number): void;
	getCenter(): { lng: number; lat: number };
	setCenter(center: [number, number]): void;
	getCanvas(): { clientWidth: number; clientHeight: number };
	getContainer(): HTMLElement;
	getMap(): { fire(event: string): void };
	project(lngLat: [number, number]): { x: number; y: number };
	dispose(): void;
};

/** A 1000×800 canvas, [0,0] at the centre, 1000 px per degree. */
const createFakeMap = (
	options: { zoom?: number; center?: [number, number] } = {},
): FakeMap => {
	const width = 1000;
	const height = 800;
	const pxPerDeg = 1000;
	let zoom = options.zoom ?? 11;
	let center: [number, number] = options.center ?? [0, 0];
	const listeners = new Map<string, Set<() => void>>();
	const container = document.createElement("div");
	document.body.append(container);
	const map: FakeMap = {
		on: (event, handler) => {
			const set = listeners.get(event) ?? new Set();
			set.add(handler);
			listeners.set(event, set);
		},
		off: (event, handler) => {
			listeners.get(event)?.delete(handler);
		},
		fire: (event) => {
			for (const handler of [...(listeners.get(event) ?? [])]) handler();
		},
		getZoom: () => zoom,
		setZoom: (next) => {
			zoom = next;
		},
		getCenter: () => ({ lng: center[0], lat: center[1] }),
		setCenter: (next) => {
			center = [...next];
		},
		getCanvas: () => ({ clientWidth: width, clientHeight: height }),
		getContainer: () => container,
		getMap: () => ({ fire: (event: string) => map.fire(event) }),
		project: (lngLat) => ({
			x: (lngLat[0] - center[0]) * pxPerDeg + width / 2,
			y: (center[1] - lngLat[1]) * pxPerDeg + height / 2,
		}),
		dispose: () => container.remove(),
	};
	return map;
};

/**
 * jsdom's offset sizes are always 0; every element reports the production
 * code's own text-length estimate instead (or the entry set through
 * setElementSize, which wins).
 */
const elementSizes = new WeakMap<Element, { w: number; h: number }>();
Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
	configurable: true,
	get(this: HTMLElement) {
		const size = elementSizes.get(this);
		if (size) return size.w;
		const text = this.textContent ?? "";
		return text.length > 0 ? Math.round(text.length * 6.8 + 8) : 0;
	},
});
Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
	configurable: true,
	get(this: HTMLElement) {
		const size = elementSizes.get(this);
		if (size) return size.h;
		const text = this.textContent ?? "";
		return text.length > 0 ? 14 : 0;
	},
});
const setElementSize = (element: Element, w: number, h: number): void => {
	elementSizes.set(element, { w, h });
};

/** matchMedia answering from a table: isPhone() / prefersReducedMotion(). */
const mediaAnswers = new Map<string, boolean>();
window.matchMedia = ((query: string): MediaQueryList =>
	({
		matches: mediaAnswers.get(query) ?? false,
		media: query,
		onchange: null,
		addListener: () => {},
		removeListener: () => {},
		addEventListener: () => {},
		removeEventListener: () => {},
		dispatchEvent: () => false,
	}) as unknown as MediaQueryList) as typeof window.matchMedia;
const resetMedia = (): void => {
	mediaAnswers.clear();
};

/** document.fonts as a controllable promise: resetFonts arms, flush fires. */
let fontsReady: Promise<void>;
let resolveFonts: () => void;
const resetFonts = (): void => {
	fontsReady = new Promise((resolve) => {
		resolveFonts = resolve;
	});
};
Object.defineProperty(document, "fonts", {
	configurable: true,
	get: () => ({ ready: fontsReady }),
});
const flushFontsReady = async (): Promise<void> => {
	resolveFonts();
	await fontsReady;
	await Promise.resolve();
};

/** Read `translate(-50%, -50%) translate3d(x, y, 0)` back into numbers. */
const translate3dOf = (
	element: HTMLElement,
): { x: number; y: number } | null => {
	const match = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px,\s*0(?:px)?\)/.exec(
		element.style.transform,
	);
	return match ? { x: Number(match[1]), y: Number(match[2]) } : null;
};

/** The registry owners the passes in this file publish under. */
const resetOverlayRegistry = (): void => {
	for (const owner of [
		"markers",
		"landmarks",
		"cbd",
		"lgas",
		"centre-labels",
		"suburbs",
		"water",
		"parks",
		"precincts",
		"lock-markers",
	])
		clearOwnLabels(owner);
};

/* ------------------------------------------------------------------ */

/** The map the mocked useMap() hands the component; set per case. */
const hoisted = vi.hoisted(() => ({ map: undefined as unknown as FakeMap }));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: hoisted.map }),
}));

/** The anchors of the two shipped captions at this scene's affine camera. */
const anchorsOf = (map: FakeMap) => ({
	bay: map.project([144.945, -37.8475]),
	yarra: map.project([144.957, -37.823]),
});

let map: FakeMap;
let container: HTMLElement;

const labelOf = (name: string): HTMLElement => {
	const found = [
		...container.querySelectorAll<HTMLElement>(".water-label"),
	].filter((element) => element.textContent === name);
	expect(found, `one element for ${name}`).toHaveLength(1);
	return found[0];
};

const scene = (center: [number, number] = [144.95, -37.835]): void => {
	map = createFakeMap({ zoom: 11, center });
	hoisted.map = map;
	({ container } = render(<WaterLabels />));
};

const move = (): void => {
	act(() => {
		map.fire("move");
	});
};

beforeEach(() => {
	resetOverlayRegistry();
	resetMedia();
	resetFonts();
});

afterEach(() => {
	cleanup();
	map?.dispose();
});

describe("WaterLabels (the water-caption pass)", () => {
	it("shows both captions at their anchors and publishes their rects", () => {
		scene();
		move();
		const anchors = anchorsOf(map);
		expect(labelOf("Port Phillip Bay").style.display).toBe("");
		expect(translate3dOf(labelOf("Port Phillip Bay"))?.x).toBeCloseTo(
			anchors.bay.x,
			2,
		);
		expect(translate3dOf(labelOf("Port Phillip Bay"))?.y).toBeCloseTo(
			anchors.bay.y,
			2,
		);
		expect(labelOf("Yarra River").style.display).toBe("");
		expect(translate3dOf(labelOf("Yarra River"))?.x).toBeCloseTo(
			anchors.yarra.x,
			2,
		);
		expect(translate3dOf(labelOf("Yarra River"))?.y).toBeCloseTo(
			anchors.yarra.y,
			2,
		);
		const rects = labelsOf("water");
		expect(rects).toHaveLength(2);
		expect(rects[0].x2 - rects[0].x1).toBe(
			Math.round("Port Phillip Bay".length * 6.8 + 8),
		);
	});

	it("a caption whose text would sit on the suburb pass's rectangles hides — but is still transformed", () => {
		scene();
		const anchors = anchorsOf(map);
		const width = Math.round("Port Phillip Bay".length * 6.8 + 8);
		placeLabel("suburbs", {
			x1: anchors.bay.x - width / 2 - 2,
			y1: anchors.bay.y - 16,
			x2: anchors.bay.x + width / 2 + 2,
			y2: anchors.bay.y + 16,
		});
		move();
		const bay = labelOf("Port Phillip Bay");
		expect(bay.style.display).toBe("none");
		// the transform is written unconditionally — only the display gates
		expect(translate3dOf(bay)?.x).toBeCloseTo(anchors.bay.x, 2);
		expect(labelOf("Yarra River").style.display).toBe("");
		expect(labelsOf("water")).toHaveLength(1);
	});

	it("a caption reaching into the header zone hides (clipped text reads as a bug)", () => {
		scene([144.95, -38.2]); // both anchors sit above the reserved 70 px
		move();
		expect(labelOf("Port Phillip Bay").style.display).toBe("none");
		expect(labelOf("Yarra River").style.display).toBe("none");
		expect(labelsOf("water")).toHaveLength(0);
	});

	it("a frozen pan translates the captions; moveend re-decides", () => {
		scene();
		move();
		const anchors = anchorsOf(map);

		act(() => {
			map.fire("movestart");
			map.setCenter([144.93, -37.835]); // pan west of the points: x shifts by +20
			map.fire("move");
		});
		const frozen = translate3dOf(labelOf("Port Phillip Bay"));
		expect(frozen?.x).toBeCloseTo(anchors.bay.x + 20, 2);
		expect(frozen?.y).toBeCloseTo(anchors.bay.y, 2);
		expect(labelsOf("water")).toHaveLength(2);

		act(() => {
			map.fire("moveend");
		});
		expect(labelOf("Port Phillip Bay").style.display).toBe("");
		const settled = translate3dOf(labelOf("Port Phillip Bay"));
		expect(settled?.x).toBeCloseTo(anchors.bay.x + 20, 2);
		expect(settled?.y).toBeCloseTo(anchors.bay.y, 2);
	});

	it("fonts.ready re-measures with the real text size", async () => {
		scene();
		move();
		const bay = labelOf("Port Phillip Bay");
		setElementSize(bay, 150, 18);
		await act(async () => {
			await flushFontsReady();
		});
		const rects = labelsOf("water");
		expect(rects.find((rect) => rect.x2 - rect.x1 === 150)).toBeTruthy();
		expect(bay.style.display).toBe("");
	});
});
