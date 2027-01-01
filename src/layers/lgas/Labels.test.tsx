// @vitest-environment jsdom
/**
 * Characterization tests for the council-name pass (src/layers/lgas/
 * Labels.tsx), captured before any of this lane's refactoring: slot
 * choice and displacement, yielding to the point symbols, the
 * emphasis/dim fade across the transition band, the band gating with
 * and without a selected council, what the pass publishes under
 * LGA_LABELS_OWNER (and the `visibleCouncilNames` channel the centre
 * pass reads), frozen pans and the fonts-ready re-measure.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeatureCollection } from "geojson";
import { useCouncilSelection } from "../../core/store";
import { labelAnchor } from "../../map/geometry";
import { clearOwnLabels, labelsOf, placeLabel } from "../../map/overlay";
import LgaLabels, {
	LGA_LABELS_OWNER,
	MARKERS_OWNER,
	visibleCouncilNames,
} from "./Labels";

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

const lga = (
	id: string,
	name: string,
	lng: number,
	lat: number,
	halfLng: number,
	halfLat: number,
) =>
	polygonFeature({ lgaId: id, name }, squareRing(lng, lat, halfLng, halfLat));

const labelOf = (id: string): HTMLElement => {
	const found = [
		...container.querySelectorAll<HTMLElement>(".lga-label"),
	].filter((element) => element.dataset.lgaId === id);
	expect(found, `one element for ${id}`).toHaveLength(1);
	return found[0];
};

const anchorOf = (feature: ReturnType<typeof lga>) =>
	map.project(
		labelAnchor(feature as Parameters<typeof labelAnchor>[0]) as [
			number,
			number,
		],
	);

const scene = (
	features: ReturnType<typeof lga>[],
	zoom = 9,
): FeatureCollection => {
	map = createFakeMap({ zoom });
	hoisted.map = map;
	const lgas = { type: "FeatureCollection", features } as FeatureCollection;
	({ container } = render(<LgaLabels lgas={lgas} />));
	return lgas;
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
	useCouncilSelection.setState({ selectedLgaId: null });
	visibleCouncilNames.clear();
});

afterEach(() => {
	cleanup();
	map?.dispose();
});

describe("LgaLabels (the council-name pass)", () => {
	it("places every council name centred on its interior anchor and publishes the rects", () => {
		scene([
			lga("council-a", "Council A", 0, 0, 0.06, 0.04),
			lga("council-b", "Council B", 0.3, 0, 0.06, 0.04),
		]);
		move();

		const a = labelOf("council-a");
		expect(a.style.display).toBe("");
		expect(translate3dOf(a)).toEqual(
			anchorOf(lga("council-a", "Council A", 0, 0, 0.06, 0.04)),
		);
		expect(a.style.opacity).toBe("1"); // written "1.00", re-serialised by the CSSOM
		expect(a.classList.contains("is-dim")).toBe(false);

		expect(labelOf("council-b").style.display).toBe("");
		expect(labelsOf(LGA_LABELS_OWNER)).toHaveLength(2);
		expect([...visibleCouncilNames]).toEqual(["Council A", "Council B"]);
	});

	it("a name whose centre slot is taken by a point symbol moves one text height up", () => {
		const feature = lga("council-a", "Council A", 0, 0, 0.06, 0.04);
		scene([feature]);
		const anchor = anchorOf(feature);
		placeLabel(MARKERS_OWNER, {
			x1: anchor.x - 7,
			y1: anchor.y - 7,
			x2: anchor.x + 7,
			y2: anchor.y + 7,
		});
		move();

		const element = labelOf("council-a");
		expect(element.style.display).toBe("");
		const placed = translate3dOf(element);
		expect(placed?.x).toBe(anchor.x);
		expect(placed?.y).toBe(anchor.y - 14); // areaSlots rank 1: one text height above
	});

	it("a council whose every slot collides with earlier passes hides", () => {
		const feature = lga("council-a", "Council A", 0, 0, 0.06, 0.04);
		scene([feature]);
		const anchor = anchorOf(feature);
		// a rectangle big enough to cover the area slots and the leader rings
		placeLabel(MARKERS_OWNER, {
			x1: anchor.x - 400,
			y1: anchor.y - 400,
			x2: anchor.x + 400,
			y2: anchor.y + 400,
		});
		move();
		expect(labelOf("council-a").style.display).toBe("none");
		expect(labelsOf(LGA_LABELS_OWNER)).toHaveLength(0);
		expect(visibleCouncilNames.size).toBe(0);
	});

	it("the selected council stays named in every band, bold and at full opacity", () => {
		scene(
			[
				lga("picked", "Picked", 0, 0, 0.06, 0.04),
				lga("other", "Other", 0.3, 0, 0.06, 0.04),
			],
			11, // locality band: council names are off
		);
		act(() => {
			useCouncilSelection.setState({ selectedLgaId: "picked" });
		});
		move();

		const picked = labelOf("picked");
		expect(picked.style.display).toBe("");
		expect(picked.classList.contains("is-selected")).toBe(true);
		expect(picked.style.opacity).toBe("1");
		expect(labelOf("other").style.display).toBe("none");
		expect(labelsOf(LGA_LABELS_OWNER)).toHaveLength(1);
		expect(visibleCouncilNames.has("Picked")).toBe(true);
	});

	it("the transition band fades the names (is-dim, 0.88) while the overview keeps them at 1.00", () => {
		scene([lga("council-a", "Council A", 0, 0, 0.06, 0.04)], 10);
		move();
		const element = labelOf("council-a");
		expect(element.style.display).toBe("");
		expect(element.classList.contains("is-dim")).toBe(true);
		expect(element.style.opacity).toBe("0.88");
	});

	it("the locality band hides every council name when none is selected", () => {
		scene([lga("council-a", "Council A", 0, 0, 0.06, 0.04)], 11);
		move();
		expect(labelOf("council-a").style.display).toBe("none");
		expect(labelsOf(LGA_LABELS_OWNER)).toHaveLength(0);
		expect(visibleCouncilNames.size).toBe(0);
	});

	it("a frozen pan keeps the slot offset and translates with the anchor; moveend re-decides", () => {
		const feature = lga("council-a", "Council A", 0, 0, 0.06, 0.04);
		scene([feature]);
		const anchor = anchorOf(feature);
		// the point symbol pins the name one text height above its anchor
		placeLabel(MARKERS_OWNER, {
			x1: anchor.x - 7,
			y1: anchor.y - 7,
			x2: anchor.x + 7,
			y2: anchor.y + 7,
		});
		move();
		expect(translate3dOf(labelOf("council-a"))?.y).toBe(anchor.y - 14);

		act(() => {
			map.fire("movestart");
			map.setCenter([0.06, 0]); // pan east: x shifts by 60, y is unchanged
			map.fire("move");
		});
		// translated with the anchor, offset kept, no re-slotting
		const frozen = translate3dOf(labelOf("council-a"));
		expect(frozen?.x).toBe(anchor.x - 60);
		expect(frozen?.y).toBe(anchor.y - 14);
		const rects = labelsOf(LGA_LABELS_OWNER);
		expect(rects).toHaveLength(1);

		act(() => {
			map.fire("moveend");
		});
		// the marker rect is a fixed screen rectangle: at the resting camera
		// the centred slot no longer collides, and the settle pass takes it
		const settled = translate3dOf(labelOf("council-a"));
		expect(settled?.x).toBe(anchor.x - 60);
		expect(settled?.y).toBe(anchor.y);
	});

	it("fonts.ready re-measures with the real text size and re-places", async () => {
		scene([lga("council-a", "Council A", 0, 0, 0.06, 0.04)]);
		const element = labelOf("council-a");
		setElementSize(element, 90, 16);
		await act(async () => {
			await flushFontsReady();
		});
		const rects = labelsOf(LGA_LABELS_OWNER);
		expect(rects).toHaveLength(1);
		expect(rects[0].x2 - rects[0].x1).toBe(90);
		expect(rects[0].y2 - rects[0].y1).toBe(16);
		expect(element.style.display).toBe("");
	});
});
