// @vitest-environment jsdom
/**
 * Characterization tests for the central-city callout (src/layers/
 * central-city/Callout.tsx), captured before any of this lane's
 * refactoring: leader mode for a polygon too small to label directly
 * (pill beside the anchor, dot on it, leader line drawn to the pill's
 * near edge), direct labelling of a large polygon (no leader, no dot),
 * the yield to point symbols with the primary-feature fallback (the
 * callout never disappears), the point-kind fallback when no outline
 * is published, frozen pans, and the fonts-ready re-measure.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeatureCollection } from "geojson";
import { clearOwnLabels, labelsOf, placeLabel } from "../../map/overlay";
import CbdCallout, { CBD_CALLOUT_OWNER } from "./Callout";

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
	let zoom = options.zoom ?? 9;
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

const GAP = 12;

let map: FakeMap;
let container: HTMLElement;

const outline = (id: string, name: string, halfLng: number, halfLat: number) =>
	polygonFeature(
		{ contextId: id, name, geometryStatus: "official_source" },
		squareRing(0, 0, halfLng, halfLat),
	);

const pill = (): HTMLElement => {
	const pills = container.querySelectorAll<HTMLElement>(".cbd-callout");
	expect(pills).toHaveLength(1);
	return pills[0];
};
const anchorDot = (): HTMLElement => {
	const dots = container.querySelectorAll<HTMLElement>(".cbd-anchor");
	expect(dots).toHaveLength(1);
	return dots[0];
};
const line = (): SVGLineElement => {
	const lines = container.querySelectorAll<SVGLineElement>(".cbd-leader-line");
	expect(lines).toHaveLength(1);
	return lines[0];
};

const scene = (
	centralCity: FeatureCollection | null,
	centres: FeatureCollection | null = null,
	zoom = 9,
): void => {
	map = createFakeMap({ zoom });
	hoisted.map = map;
	({ container } = render(
		<CbdCallout centralCity={centralCity} centres={centres} />,
	));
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

describe("CbdCallout (the central-city callout pass)", () => {
	it("a tiny polygon gets the leader treatment: pill beside, dot on the anchor, line between", () => {
		scene({
			type: "FeatureCollection",
			features: [outline("cbd", "Central City", 0.005, 0.005)],
		});
		move();
		const width = Math.round("Central City".length * 6.8 + 8);
		const element = pill();
		expect(element.style.display).toBe("");
		expect(element.dataset.geometryKind).toBe("polygon");
		expect(element.dataset.geometryStatus).toBe("official_source");
		expect(translate3dOf(element)).toEqual({
			x: 500 + GAP + width / 2,
			y: 400,
		});

		const dot = anchorDot();
		expect(dot.style.display).toBe("");
		expect(translate3dOf(dot)).toEqual({ x: 500, y: 400 });

		const leader = line();
		expect(leader.style.display).toBe("");
		// from the anchor to the pill's near edge (anchor + GAP)
		expect(leader.getAttribute("x1")).toBe("500");
		expect(leader.getAttribute("y1")).toBe("400");
		expect(Number(leader.getAttribute("x2"))).toBeCloseTo(500 + GAP, 2);
		expect(leader.getAttribute("y2")).toBe("400");

		const rects = labelsOf(CBD_CALLOUT_OWNER);
		expect(rects).toHaveLength(1);
		expect(rects[0].x2 - rects[0].x1).toBe(width);
	});

	it("a large polygon labels directly: the pill sits on it, no dot, no leader", () => {
		scene({
			type: "FeatureCollection",
			features: [outline("cbd", "Central City", 0.15, 0.1)],
		});
		move();
		const element = pill();
		expect(element.style.display).toBe("");
		expect(translate3dOf(element)).toEqual({ x: 500, y: 400 });
		expect(anchorDot().style.display).toBe("none");
		expect(line().style.display).toBe("none");
	});

	it("the pill yields to point symbols and takes the next slot — and the primary never disappears", () => {
		// a marker on the right slot pushes the pill to the left slot
		scene({
			type: "FeatureCollection",
			features: [outline("cbd", "Central City", 0.005, 0.005)],
		});
		const width = Math.round("Central City".length * 6.8 + 8);
		placeLabel("markers", { x1: 540, y1: 380, x2: 580, y2: 420 });
		move();
		expect(translate3dOf(pill())?.x).toBe(500 - GAP - width / 2);

		// every slot collides: the primary callout still shows at its nearest slot
		placeLabel("markers", { x1: 100, y1: 100, x2: 900, y2: 700 });
		move();
		expect(pill().style.display).toBe("");
		expect(translate3dOf(pill())?.x).toBe(500 + GAP + width / 2);
	});

	it("without a published outline the callout anchors on the central-city centre (point kind)", () => {
		const centres = {
			type: "FeatureCollection",
			features: [
				pointFeature(
					{
						centreId: "melbourne",
						name: "Melbourne central city",
						status: "existing",
						placeType: "central_city",
					},
					0,
					0,
				),
			],
		} as FeatureCollection;
		scene(null, centres);
		move();
		const element = pill();
		expect(element.style.display).toBe("");
		expect(element.textContent).toBe("Melbourne central city");
		expect(element.dataset.geometryKind).toBe("point");
		const width = Math.round("Melbourne central city".length * 6.8 + 8);
		expect(translate3dOf(element)?.x).toBe(500 + GAP + width / 2);
		// the centre's own marker plays the dot: this pass draws none
		expect(anchorDot().style.display).toBe("none");
	});

	it("a frozen pan translates the pill, the dot follows the anchor, the leader re-aims", () => {
		scene({
			type: "FeatureCollection",
			features: [outline("cbd", "Central City", 0.005, 0.005)],
		});
		const width = Math.round("Central City".length * 6.8 + 8);
		move();
		const dx = GAP + width / 2;
		expect(translate3dOf(pill())?.x).toBe(500 + dx);

		act(() => {
			map.fire("movestart");
			map.setCenter([0.06, 0]);
			map.fire("move");
		});
		expect(translate3dOf(pill())).toEqual({ x: 440 + dx, y: 400 });
		expect(translate3dOf(anchorDot())).toEqual({ x: 440, y: 400 });
		const frozenLine = line();
		expect(frozenLine.getAttribute("x1")).toBe("440");
		expect(Number(frozenLine.getAttribute("x2"))).toBeCloseTo(440 + GAP, 2);

		act(() => {
			map.fire("moveend");
		});
		expect(translate3dOf(pill())).toEqual({ x: 440 + dx, y: 400 });
		expect(labelsOf(CBD_CALLOUT_OWNER)).toHaveLength(1);
	});

	it("fonts.ready re-measures the pill with its real text size", async () => {
		scene({
			type: "FeatureCollection",
			features: [outline("cbd", "Central City", 0.005, 0.005)],
		});
		const element = pill();
		setElementSize(element, 130, 18);
		await act(async () => {
			await flushFontsReady();
		});
		const rects = labelsOf(CBD_CALLOUT_OWNER);
		expect(rects).toHaveLength(1);
		expect(rects[0].x2 - rects[0].x1).toBe(130);
		expect(rects[0].y2 - rects[0].y1).toBe(18);
		expect(element.style.display).toBe("");
	});
});
