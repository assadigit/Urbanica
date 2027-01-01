// @vitest-environment jsdom
/**
 * Characterization tests for the centre-name pass (src/layers/centres/
 * Labels.tsx), captured before any of this lane's refactoring: the
 * right/left/below/above slot order beside the marker dot, existing
 * centres placing before future ones, the drop of a name a council
 * label already spells (visibleCouncilNames), the fresh-computed yield
 * to the selected locality's bold label (selectedLabelRect, incl. the
 * pass that runs when a selection lands without a camera move), frozen
 * pans and the fonts-ready re-measure.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeatureCollection } from "geojson";
import { useSelection } from "../../core/store";
import { clearOwnLabels, labelsOf, placeLabel } from "../../map/overlay";
import { visibleCouncilNames } from "../lgas/Labels";
import CentreLabels, { CENTRE_LABELS_OWNER } from "./Labels";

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

const GAP = 11;

let map: FakeMap;
let container: HTMLElement;

const centre = (
	id: string,
	name: string,
	lng: number,
	lat: number,
	status = "existing",
) =>
	pointFeature(
		{ centreId: id, name, status, placeType: "metropolitan_activity_centre" },
		lng,
		lat,
	);

const labelOf = (id: string): HTMLElement => {
	const found = [
		...container.querySelectorAll<HTMLElement>(".centre-label"),
	].filter((element) => element.dataset.centreId === id);
	expect(found, `one element for ${id}`).toHaveLength(1);
	return found[0];
};

const scene = (
	features: ReturnType<typeof centre>[],
	{ zoom = 11, suburbs = null as FeatureCollection | null } = {},
): void => {
	map = createFakeMap({ zoom });
	hoisted.map = map;
	const centres = { type: "FeatureCollection", features } as FeatureCollection;
	({ container } = render(
		<CentreLabels centres={centres} suburbs={suburbs} />,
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
	useSelection.setState({ hoveredId: null, selectedId: null });
	visibleCouncilNames.clear();
});

afterEach(() => {
	cleanup();
	map?.dispose();
});

describe("CentreLabels (the centre-name pass)", () => {
	it("places the label beside its dot — the right slot first", () => {
		scene([centre("box-hill", "Box Hill", 0, 0)]);
		move();
		const element = labelOf("box-hill");
		expect(element.style.display).toBe("");
		expect(element.dataset.status).toBe("existing");
		// pointSlots rank 0: right of the dot, gap 11, own width 62
		const width = Math.round("Box Hill".length * 6.8 + 8);
		expect(translate3dOf(element)).toEqual({
			x: 500 + GAP + width / 2,
			y: 400,
		});
		const rects = labelsOf(CENTRE_LABELS_OWNER);
		expect(rects).toHaveLength(1);
		expect(rects[0].x2 - rects[0].x1).toBe(width);
	});

	it("a blocked right slot falls back to the left slot", () => {
		scene([centre("box-hill", "Box Hill", 0, 0)]);
		const width = Math.round("Box Hill".length * 6.8 + 8);
		placeLabel("markers", {
			x1: 511,
			y1: 380,
			x2: 590,
			y2: 420,
		});
		move();
		expect(translate3dOf(labelOf("box-hill"))).toEqual({
			x: 500 - GAP - width / 2,
			y: 400,
		});
	});

	it("existing centres place before future ones: a future label with no free slot hides", () => {
		// same anchor and equal text widths → identical slot rectangles; the
		// point symbols pin the left, below and above slots, so the existing
		// centre keeps the right slot and the future one has nothing left
		scene([
			centre("existing", "Existing", 0, 0),
			centre("future", "Futurely", 0, 0, "future"),
		]);
		const width = Math.round("Existing".length * 6.8 + 8); // 62, same for "Futurely"
		placeLabel("markers", { x1: 400, y1: 385, x2: 490, y2: 415 }); // left slot zone
		placeLabel("markers", { x1: 470, y1: 408, x2: 530, y2: 430 }); // below slot zone
		placeLabel("markers", { x1: 470, y1: 370, x2: 530, y2: 392 }); // above slot zone
		move();
		expect(translate3dOf(labelOf("existing"))?.x).toBe(500 + GAP + width / 2);
		expect(labelOf("future").style.display).toBe("none");
		expect(labelsOf(CENTRE_LABELS_OWNER)).toHaveLength(1);
	});

	it("a name a council label already spells is dropped (no second Frankston)", () => {
		scene([centre("frankston", "Frankston", 0, 0)]);
		visibleCouncilNames.add("Frankston");
		move();
		expect(labelOf("frankston").style.display).toBe("none");
		expect(labelsOf(CENTRE_LABELS_OWNER)).toHaveLength(0);
	});

	it("the label yields to the selected locality's bold label — without a camera move", () => {
		const selectedSuburb = polygonFeature(
			{ suburbId: "carlton", name: "Carlton" },
			squareRing(0, 0, 0.06, 0.04),
		);
		const suburbs = {
			type: "FeatureCollection",
			features: [selectedSuburb],
		} as FeatureCollection;
		scene([centre("nearby", "Nearside", 0, 0)], { suburbs });
		move();
		expect(labelOf("nearby").style.display).toBe("");

		// the bold label element the pass measures, hung on the map container
		const bold = document.createElement("div");
		bold.className = "suburb-label is-selected";
		bold.textContent = "Carlton";
		map.getContainer().append(bold);
		setElementSize(bold, 200, 80);
		act(() => {
			useSelection.setState({ selectedId: "carlton" });
		});
		// no move fired: the [update] effect re-runs the pass by itself
		expect(labelOf("nearby").style.display).toBe("none");
		expect(labelsOf(CENTRE_LABELS_OWNER)).toHaveLength(0);
	});

	it("a frozen pan translates the slot offset with the anchor; moveend re-decides", () => {
		scene([centre("box-hill", "Box Hill", 0, 0)]);
		const width = Math.round("Box Hill".length * 6.8 + 8);
		move();
		const dx = GAP + width / 2;
		expect(translate3dOf(labelOf("box-hill"))?.x).toBe(500 + dx);

		act(() => {
			map.fire("movestart");
			map.setCenter([0.06, 0]);
			map.fire("move");
		});
		expect(translate3dOf(labelOf("box-hill"))).toEqual({ x: 440 + dx, y: 400 });
		expect(labelsOf(CENTRE_LABELS_OWNER)).toHaveLength(1);

		act(() => {
			map.fire("moveend");
		});
		expect(translate3dOf(labelOf("box-hill"))).toEqual({ x: 440 + dx, y: 400 });
	});

	it("fonts.ready re-measures with the real text size and re-places", async () => {
		scene([centre("box-hill", "Box Hill", 0, 0)]);
		const element = labelOf("box-hill");
		setElementSize(element, 90, 16);
		await act(async () => {
			await flushFontsReady();
		});
		const rects = labelsOf(CENTRE_LABELS_OWNER);
		expect(rects).toHaveLength(1);
		expect(rects[0].x2 - rects[0].x1).toBe(90);
		expect(rects[0].y2 - rects[0].y1).toBe(16);
		expect(translate3dOf(element)?.x).toBe(500 + GAP + 45);
	});
});
