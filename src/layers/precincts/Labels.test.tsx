// @vitest-environment jsdom
/**
 * Characterization tests for the precinct-name pass (src/layers/
 * precincts/Labels.tsx), captured before any of this lane's
 * refactoring: the detail-band gate (nothing below zoom 13, frozen
 * pans included), the slot choice per label kind (point labels beside
 * the point, polygon labels on the interior anchor), the file-order
 * priority, yielding to earlier passes, and frozen pans.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeatureCollection } from "geojson";
import { labelAnchor } from "../../map/geometry";
import { clearOwnLabels, labelsOf, placeLabel } from "../../map/overlay";
import PrecinctLabels, { PRECINCT_LABELS_OWNER } from "./Labels";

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
	let zoom = options.zoom ?? 13;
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
 * code's own text-length estimate instead (the size table this file never
 * needs).
 */
Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
	configurable: true,
	get(this: HTMLElement) {
		const text = this.textContent ?? "";
		return text.length > 0 ? Math.round(text.length * 6.8 + 8) : 0;
	},
});
Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
	configurable: true,
	get(this: HTMLElement) {
		const text = this.textContent ?? "";
		return text.length > 0 ? 14 : 0;
	},
});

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

/** document.fonts as a never-resolving promise (this file never flushes it). */
let fontsReady: Promise<void>;
const resetFonts = (): void => {
	fontsReady = new Promise(() => {});
};
Object.defineProperty(document, "fonts", {
	configurable: true,
	get: () => ({ ready: fontsReady }),
});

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
const pointFeature = (
	properties: Record<string, unknown>,
	lng: number,
	lat: number,
): {
	type: "Feature";
	properties: Record<string, unknown>;
	geometry: { type: "Point"; coordinates: [number, number] };
} => ({
	type: "Feature",
	properties,
	geometry: { type: "Point", coordinates: [lng, lat] },
});

/* ------------------------------------------------------------------ */

/** The map the mocked useMap() hands the component; set per case. */
const hoisted = vi.hoisted(() => ({ map: undefined as unknown as FakeMap }));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: hoisted.map }),
}));

const GAP = 8;

let map: FakeMap;
let container: HTMLElement;

const pointPrecinct = (id: string, name: string, lng: number, lat: number) =>
	pointFeature({ precinctId: id, name }, lng, lat);

const areaPrecinct = (id: string, name: string, lng: number, lat: number) =>
	polygonFeature({ precinctId: id, name }, squareRing(lng, lat, 0.05, 0.03));

const labelOf = (id: string): HTMLElement => {
	const found = [
		...container.querySelectorAll<HTMLElement>(".precinct-label"),
	].filter((element) => element.dataset.precinctId === id);
	expect(found, `one element for ${id}`).toHaveLength(1);
	return found[0];
};

const scene = (
	features: ReturnType<typeof pointPrecinct | typeof areaPrecinct>[],
	zoom = 13,
): FeatureCollection => {
	map = createFakeMap({ zoom });
	hoisted.map = map;
	const precincts = {
		type: "FeatureCollection",
		features,
	} as FeatureCollection;
	({ container } = render(<PrecinctLabels precincts={precincts} />));
	return precincts;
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

describe("PrecinctLabels (the precinct-name pass)", () => {
	it("below the detail band nothing shows — and a frozen pan keeps it that way", () => {
		scene(
			[
				pointPrecinct("a", "Precinct A", 0, 0),
				areaPrecinct("b", "Precinct B", 0.2, 0),
			],
			12.9,
		);
		move();
		expect(labelOf("a").style.display).toBe("none");
		expect(labelOf("b").style.display).toBe("none");
		expect(labelsOf(PRECINCT_LABELS_OWNER)).toHaveLength(0);

		act(() => {
			map.fire("movestart");
			map.setCenter([0.06, 0]);
			map.fire("move");
			map.fire("moveend");
		});
		expect(labelOf("a").style.display).toBe("none");
		expect(labelOf("b").style.display).toBe("none");
	});

	it("in the detail band: a point label sits beside its point, an area label on its interior anchor", () => {
		const area = areaPrecinct("b", "Precinct B", 0.2, 0);
		scene([pointPrecinct("a", "Precinct A", 0, 0), area]);
		move();
		const width = Math.round("Precinct A".length * 6.8 + 8);
		const a = labelOf("a");
		expect(a.style.display).toBe("");
		expect(translate3dOf(a)).toEqual({ x: 500 + GAP + width / 2, y: 400 });

		const b = labelOf("b");
		expect(b.style.display).toBe("");
		// the CSSOM re-serialises the transform string, so compare with tolerance
		const anchor = map.project(
			labelAnchor(area as Parameters<typeof labelAnchor>[0]) as [
				number,
				number,
			],
		);
		expect(translate3dOf(b)?.x).toBeCloseTo(anchor.x, 2);
		expect(translate3dOf(b)?.y).toBeCloseTo(anchor.y, 2);
		expect(labelsOf(PRECINCT_LABELS_OWNER)).toHaveLength(2);
	});

	it("the later label works around the earlier one (file order is the priority)", () => {
		// 30 px apart with equal widths: the first takes the right slot, the
		// second's right and left rects overlap it and it drops below its point
		scene([
			pointPrecinct("first", "Precinct A", 0, 0),
			pointPrecinct("second", "Precinct B", 0.03, 0),
		]);
		move();
		const width = Math.round("Precinct A".length * 6.8 + 8);
		expect(translate3dOf(labelOf("first"))?.x).toBe(500 + GAP + width / 2);
		const second = labelOf("second");
		expect(second.style.display).toBe("");
		expect(translate3dOf(second)?.y).toBe(400 + GAP + 14 / 2);
	});

	it("precinct names yield to the earlier passes' rectangles", () => {
		const point = pointPrecinct("a", "Precinct A", 0, 0);
		scene([point]);
		placeLabel("suburbs", {
			x1: 400,
			y1: 370,
			x2: 640,
			y2: 430,
		});
		move();
		expect(labelOf("a").style.display).toBe("none");
		expect(labelsOf(PRECINCT_LABELS_OWNER)).toHaveLength(0);
	});

	it("a frozen pan translates the shown label with its slot offset; moveend re-decides", () => {
		scene([pointPrecinct("a", "Precinct A", 0, 0)]);
		const width = Math.round("Precinct A".length * 6.8 + 8);
		move();
		const dx = GAP + width / 2;
		expect(translate3dOf(labelOf("a"))?.x).toBe(500 + dx);

		act(() => {
			map.fire("movestart");
			map.setCenter([0.06, 0]);
			map.fire("move");
		});
		expect(translate3dOf(labelOf("a"))).toEqual({ x: 440 + dx, y: 400 });

		act(() => {
			map.fire("moveend");
		});
		expect(translate3dOf(labelOf("a"))).toEqual({ x: 440 + dx, y: 400 });
	});
});
