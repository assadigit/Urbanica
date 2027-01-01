// @vitest-environment jsdom
/**
 * Characterization tests for the park-name pass (src/layers/parks/
 * Labels.tsx), captured before any of this lane's refactoring: the
 * minZoom gate (the cheap float compare that runs before project()),
 * the edge/header clipping of text, the greedy biggest-first pass
 * against the whole label frame, frozen pans, and the batched
 * fonts-ready re-measure (~1400 labels unhide, measure, re-hide).
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeatureCollection } from "geojson";
import { clearOwnLabels, labelsOf, placeLabel } from "../../map/overlay";
import ParkLabels from "./Labels";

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

let map: FakeMap;
let container: HTMLElement;

const park = (
	name: string,
	lng: number,
	lat: number,
	halfLng: number,
	halfLat: number,
) => polygonFeature({ name }, squareRing(lng, lat, halfLng, halfLat));

const labelOf = (name: string): HTMLElement => {
	const found = [
		...container.querySelectorAll<HTMLElement>(".park-label"),
	].filter((element) => element.textContent === name);
	expect(found, `one element for ${name}`).toHaveLength(1);
	return found[0];
};

/** Park anchors are the exact centroid of the largest ring (toParkLabels)
 *  — for these symmetric squares that is the ring's own centre. */
const anchorOf = (lng: number, lat: number): { x: number; y: number } =>
	map.project([lng, lat]);

const scene = (
	features: ReturnType<typeof park>[],
	zoom = 11,
): FeatureCollection => {
	map = createFakeMap({ zoom });
	hoisted.map = map;
	const parks = { type: "FeatureCollection", features } as FeatureCollection;
	({ container } = render(<ParkLabels parks={parks} />));
	return parks;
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

describe("ParkLabels (the park-name pass)", () => {
	it("a park below its zoom bar stays hidden; edge- and header-clipped names hide too", () => {
		scene([
			park("Kings Domain", 0, 0, 0.2, 0.15), // 400×300 px — minZoom ≈ 8.7
			park("Garden", 0.2, 0, 0.004, 0.003), // ~5 ha — minZoom ≈ 14.4
			park("Edge Park", 0.49, 0, 0.2, 0.15), // text crosses the right edge
			park("Header Park", 0, 0.36, 0.2, 0.15), // text enters the header zone
		]);
		move();
		expect(labelOf("Kings Domain").style.display).toBe("");
		expect(translate3dOf(labelOf("Kings Domain"))).toEqual(anchorOf(0, 0));
		expect(labelOf("Garden").style.display).toBe("none");
		expect(labelOf("Edge Park").style.display).toBe("none");
		expect(labelOf("Header Park").style.display).toBe("none");
		expect(labelsOf("parks")).toHaveLength(1);
	});

	it("the small garden appears once the zoom crosses its bar", () => {
		const small = park("Garden", 0.2, 0, 0.004, 0.003);
		scene([small, park("Kings Domain", 0, 0, 0.2, 0.15)], 15);
		move();
		expect(labelOf("Garden").style.display).toBe("");
		expect(labelsOf("parks")).toHaveLength(2);
	});

	it("greedy placement keeps the bigger park and drops the overlapping smaller one", () => {
		scene([
			park("Kings Domain", 0, 0, 0.2, 0.15), // 400×300 px, anchor 480/400
			park("Fawkner", 0.04, 0, 0.1, 0.075), // 200×150 px, anchor 540/400
		]);
		move();
		expect(labelOf("Kings Domain").style.display).toBe("");
		expect(labelOf("Fawkner").style.display).toBe("none");
		expect(labelsOf("parks")).toHaveLength(1);
	});

	it("park names yield to whatever the earlier passes placed this frame", () => {
		scene([park("Kings Domain", 0, 0, 0.2, 0.15)]);
		const anchor = anchorOf(0, 0);
		const width = Math.round("Kings Domain".length * 6.8 + 8);
		placeLabel("suburbs", {
			x1: anchor.x - width / 2 - 2,
			y1: anchor.y - 16,
			x2: anchor.x + width / 2 + 2,
			y2: anchor.y + 16,
		});
		move();
		expect(labelOf("Kings Domain").style.display).toBe("none");
		expect(labelsOf("parks")).toHaveLength(0);
	});

	it("a frozen pan translates the shown name; moveend re-decides", () => {
		scene([park("Kings Domain", 0, 0, 0.2, 0.15)]);
		move();
		const before = anchorOf(0, 0);
		expect(translate3dOf(labelOf("Kings Domain"))).toEqual(before);

		act(() => {
			map.fire("movestart");
			map.setCenter([0.06, 0]);
			map.fire("move");
		});
		expect(translate3dOf(labelOf("Kings Domain"))).toEqual({
			x: before.x - 60,
			y: before.y,
		});
		expect(labelsOf("parks")).toHaveLength(1);

		act(() => {
			map.fire("moveend");
		});
		expect(translate3dOf(labelOf("Kings Domain"))).toEqual({
			x: before.x - 60,
			y: before.y,
		});
	});

	it("fonts.ready re-measures with the real text size (the batched variant)", async () => {
		scene([park("Kings Domain", 0, 0, 0.2, 0.15)]);
		const element = labelOf("Kings Domain");
		setElementSize(element, 100, 18);
		await act(async () => {
			await flushFontsReady();
		});
		const rects = labelsOf("parks");
		expect(rects).toHaveLength(1);
		expect(rects[0].x2 - rects[0].x1).toBe(100);
		expect(rects[0].y2 - rects[0].y1).toBe(18);
		expect(element.style.display).toBe("");
	});
});
