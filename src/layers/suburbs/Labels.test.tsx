// @vitest-environment jsdom
/**
 * Characterization tests for the suburb-name pass (src/layers/suburbs/
 * Labels.tsx), captured before any of this lane's refactoring: who shows
 * and who hides on deterministic scenes, what the pass publishes under
 * SUBURB_LABELS_OWNER, frozen pans translating without re-deciding, the
 * settle pass re-deciding, the fonts-ready re-measure and the seeded
 * text sizes. No production code is changed by this file; the fake map
 * and DOM doubles are inlined below (the DetailLoader.test.tsx pattern —
 * see the note at the doubles for why they are not a shared module).
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeatureCollection } from "geojson";
import { useSelection } from "../../core/store";
import { labelAnchor } from "../../map/geometry";
import { clearOwnLabels, labelsOf, placeLabel } from "../../map/overlay";
import { MARKERS_OWNER } from "../lgas/Labels";
import SuburbLabels, { SUBURB_LABELS_OWNER } from "./Labels";

/* ------------------------------------------------------------------ *
 * The fake map and DOM doubles. Inlined per test file on purpose: a
 * shared module under src/layers/ would add public exports to this
 * lane and change A0's export-contract snapshot (ruling R17), which
 * lane-check then rejects as an A2 file — see the request file
 * refactor/requests/a2-test-double-module.md. Vitest isolates each
 * test file's jsdom, so these installs are file-scoped.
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

/** A 1000×800 canvas, [0,0] at the centre, 1000 px per degree, zoom 11. */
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
	])
		clearOwnLabels(owner);
};

/** A closed square polygon around [lng, lat]. */
const squareRing = (
	lng: number,
	lat: number,
	halfLng: number,
	halfLat: number,
): [number, number][] => [
	[lng - halfLng, lat - halfLat],
	[lng + halfLng, lat - halfLat],
	[lng + halfLng, lat + halfLat],
	[lng - halfLng, lat + halfLat],
	[lng - halfLng, lat - halfLat],
];
const polygonFeature = (
	properties: Record<string, unknown>,
	ring: [number, number][],
): {
	type: "Feature";
	properties: Record<string, unknown>;
	geometry: { type: "Polygon"; coordinates: [number, number][][] };
} => ({
	type: "Feature",
	properties,
	geometry: { type: "Polygon", coordinates: [ring] },
});

/* ------------------------------------------------------------------ */

/** The map the mocked useMap() hands the component; set per case. */
const hoisted = vi.hoisted(() => ({ map: undefined as unknown as FakeMap }));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: hoisted.map }),
}));

/** The estimate the production code itself uses for text boxes. */
const textWidth = (text: string): number => Math.round(text.length * 6.8 + 8);

const at = (map: FakeMap, feature: ReturnType<typeof polygonFeature>) =>
	map.project(
		labelAnchor(feature as Parameters<typeof labelAnchor>[0]) as [
			number,
			number,
		],
	);

let map: FakeMap;
let container: HTMLElement;

const labelOf = (name: string): HTMLElement => {
	const found = [
		...container.querySelectorAll<HTMLElement>(".suburb-label"),
	].filter((element) => element.textContent === name);
	expect(found, `one element for ${name}`).toHaveLength(1);
	return found[0];
};

const suburb = (
	id: string,
	name: string,
	lng: number,
	lat: number,
	halfLng: number,
	halfLat: number,
) =>
	polygonFeature(
		{ suburbId: id, name },
		squareRing(lng, lat, halfLng, halfLat),
	);

const collectionOf = (
	...features: ReturnType<typeof polygonFeature>[]
): FeatureCollection =>
	({ type: "FeatureCollection", features }) as FeatureCollection;

/** The scene of the placement cases: 1000×800 canvas, centre [0,0], 1000 px/deg. */
const scene = (
	features: ReturnType<typeof polygonFeature>[],
	zoom = 11,
): void => {
	map = createFakeMap({ zoom });
	hoisted.map = map;
	const suburbs = collectionOf(...features);
	({ container } = render(<SuburbLabels suburbs={suburbs} />));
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
	useSelection.setState({ hoveredId: null, selectedId: null });
});

afterEach(() => {
	cleanup();
	map?.dispose();
});

describe("SuburbLabels (the locality-name pass)", () => {
	it("places the fitting names at their anchors and hides the unfitted", () => {
		scene([
			suburb("big", "Bigpark", 0, 0, 0.06, 0.04), // 120×80 px on screen — fits
			suburb("tiny", "Tiny", 0.2, 0, 0.002, 0.002), // 4×4 px — below the bar
			suburb("edged", "Edgeview", 0.49, 0, 0.06, 0.04), // text crosses the right edge
			suburb("headed", "Headerfield", 0, 0.36, 0.06, 0.04), // text enters the header zone
		]);
		move();

		const big = labelOf("Bigpark");
		expect(big.style.display).toBe("");
		const point = at(map, suburb("big", "Bigpark", 0, 0, 0.06, 0.04));
		expect(translate3dOf(big)).toEqual(point);

		expect(labelOf("Tiny").style.display).toBe("none");
		expect(labelOf("Edgeview").style.display).toBe("none");
		expect(labelOf("Headerfield").style.display).toBe("none");

		const rects = labelsOf(SUBURB_LABELS_OWNER);
		expect(rects).toHaveLength(1);
		expect(rects[0].x2 - rects[0].x1).toBe(textWidth("Bigpark"));
		expect(rects[0].y2 - rects[0].y1).toBe(14);
	});

	it("seeds sizes before the first pass: the published rect carries the measured text size", () => {
		scene([suburb("big", "Bigpark", 0, 0, 0.06, 0.04)]);
		// the mount pass already ran inside render(); a zero-size seed would
		// have published an empty rectangle instead of the measured box
		const rects = labelsOf(SUBURB_LABELS_OWNER);
		expect(rects[0].x2 - rects[0].x1).toBe(textWidth("Bigpark"));
		expect(rects[0].y2 - rects[0].y1).toBe(14);
	});

	it("a selected locality always wins — below the size bar and through collisions", () => {
		const features = [
			suburb("big", "Bigpark", 0, 0, 0.06, 0.04),
			suburb("tiny", "Tiny", 0.2, 0, 0.002, 0.002),
		];
		scene(features);
		act(() => {
			useSelection.setState({ selectedId: "tiny" });
		});
		move();

		const tiny = labelOf("Tiny");
		expect(tiny.style.display).toBe("");
		expect(tiny.className).toContain("is-selected");
		// the bold selected text is measured with its own class key
		expect(labelsOf(SUBURB_LABELS_OWNER)).toHaveLength(2);
	});

	it("greedy placement drops an overlapping name; the bigger polygon wins", () => {
		scene([
			suburb("bigger", "Bigger", 0, 0, 0.06, 0.04), // 120×80 px
			suburb("overlap", "Overlap", 0.04, 0, 0.05, 0.03), // 100×60 px, anchor 40 px away
		]);
		move();
		expect(labelOf("Bigger").style.display).toBe("");
		expect(labelOf("Overlap").style.display).toBe("none");
		expect(labelsOf(SUBURB_LABELS_OWNER)).toHaveLength(1);
	});

	it("locality names yield to the earlier passes' rectangles (a point symbol)", () => {
		scene([suburb("big", "Bigpark", 0, 0, 0.06, 0.04)]);
		const point = at(map, suburb("big", "Bigpark", 0, 0, 0.06, 0.04));
		placeLabel(MARKERS_OWNER, {
			x1: point.x - 7,
			y1: point.y - 7,
			x2: point.x + 7,
			y2: point.y + 7,
		});
		move();
		expect(labelOf("Bigpark").style.display).toBe("none");
		expect(labelsOf(SUBURB_LABELS_OWNER)).toHaveLength(0);
	});

	it("the overview band hides every locality name, a selected one included", () => {
		scene([suburb("big", "Bigpark", 0, 0, 0.06, 0.04)], 8.9);
		act(() => {
			useSelection.setState({ selectedId: "big" });
		});
		move();
		expect(labelOf("Bigpark").style.display).toBe("none");
		expect(labelsOf(SUBURB_LABELS_OWNER)).toHaveLength(0);
	});

	it("the transition band raises the size bar: a mid-sized name waits for the locality band", () => {
		const mid = suburb("mid", "Midtown", 0, 0, 0.025, 0.015); // 50×30 px
		const big = suburb("big", "Bigpark", 0.2, 0, 0.06, 0.04); // 120×80 px
		scene([mid, big], 10);
		move();
		expect(labelOf("Midtown").style.display).toBe("none");
		expect(labelOf("Bigpark").style.display).toBe("");

		map.setZoom(11);
		move();
		expect(labelOf("Midtown").style.display).toBe("");
	});

	it("a frozen pan translates the shown name without re-deciding; moveend re-decides", () => {
		const big = suburb("big", "Bigpark", 0, 0, 0.06, 0.04);
		// text-clipped at the start (anchor 1032 px: the rect crosses the edge),
		// fully on screen at the resting camera (anchor 972 px: x2 = 1000)
		const arriving = suburb("arriving", "Arriving", 0.532, 0, 0.06, 0.04);
		scene([big, arriving]);
		move();
		expect(labelOf("Arriving").style.display).toBe("none");
		const before = at(map, big);

		act(() => {
			map.fire("movestart");
			map.setCenter([0.06, 0]); // pan the camera 60 px right of the old centre
			map.fire("move");
		});
		// translated with the anchor, no re-slotting, and the name entering the
		// viewport margin mid-drag must not pop in
		const shifted = { x: before.x - 60, y: before.y };
		expect(translate3dOf(labelOf("Bigpark"))).toEqual(shifted);
		expect(labelOf("Arriving").style.display).toBe("none");
		const frozenRects = labelsOf(SUBURB_LABELS_OWNER);
		expect(frozenRects).toHaveLength(1);
		expect(frozenRects[0].x2 - frozenRects[0].x1).toBe(textWidth("Bigpark"));

		act(() => {
			map.fire("moveend");
		});
		// the settle pass re-decides at the resting camera
		expect(translate3dOf(labelOf("Bigpark"))).toEqual(shifted);
		expect(labelOf("Arriving").style.display).toBe("");
	});

	it("fonts.ready re-measures with the real text size and re-places", async () => {
		scene([suburb("big", "Bigpark", 0, 0, 0.06, 0.04)]);
		const big = labelOf("Bigpark");
		setElementSize(big, 80, 20);
		await act(async () => {
			await flushFontsReady();
		});
		const rects = labelsOf(SUBURB_LABELS_OWNER);
		expect(rects).toHaveLength(1);
		expect(rects[0].x2 - rects[0].x1).toBe(80);
		expect(rects[0].y2 - rects[0].y1).toBe(20);
		expect(big.style.display).toBe("");
	});
});
