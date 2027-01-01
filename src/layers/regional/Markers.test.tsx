// @vitest-environment jsdom
/**
 * Characterization tests for the regional-lock pass (src/layers/regional/
 * Markers.tsx), captured before any of this lane's refactoring: the
 * idle-time arrival of the markers (and the 250 ms timeout fallback),
 * the interface zones kept clear (the desktop panel on the left, the
 * phone bottom sheet), yielding to every earlier pass (this is the
 * last pass in the registry), the accessible name, and frozen pans.
 * The placement rule itself (toLockMarkers) is unit-tested in
 * locks.test.ts; it is mocked here so the DOM pass is deterministic.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeatureCollection } from "geojson";
import { clearOwnLabels, labelsOf, placeLabel } from "../../map/overlay";
import { tRequested } from "../../map/mapStrings";
import RegionalLocks, { LOCK_MARKERS_OWNER } from "./Markers";
import type { LockMarker } from "./locks";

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
const PHONE_QUERY = "(max-width: 768px)";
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
const setMedia = (query: string, matches: boolean): void => {
	mediaAnswers.set(query, matches);
};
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

/* ------------------------------------------------------------------ */

/** Fixed markers, deterministic in every scene. */
const hoisted = vi.hoisted(() => ({
	map: undefined as unknown as FakeMap,
	markers: [] as {
		lgaId: string;
		name: string;
		anchor: [number, number];
		distanceKm: number;
	}[],
}));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: hoisted.map }),
}));
vi.mock("./locks", () => ({
	toLockMarkers: () => hoisted.markers.map((marker) => marker as LockMarker),
}));

/** jsdom has no requestIdleCallback: run the callback synchronously. */
const installIdleCallback = (): void => {
	(window as unknown as Record<string, unknown>).requestIdleCallback = (
		callback: () => void,
	) => {
		callback();
		return 0;
	};
	(window as unknown as Record<string, unknown>).cancelIdleCallback = () => {};
};

let map: FakeMap;
let container: HTMLElement;

const markerOf = (id: string): HTMLElement => {
	const found = [
		...container.querySelectorAll<HTMLElement>(".lock-marker"),
	].filter((element) => element.dataset.lgaId === id);
	expect(found, `one element for ${id}`).toHaveLength(1);
	return found[0];
};

const scene = (markers: typeof hoisted.markers, zoom = 9): void => {
	hoisted.markers = markers;
	map = createFakeMap({ zoom });
	hoisted.map = map;
	const metro = {
		type: "FeatureCollection",
		features: [polygonFeature({}, squareRing(0, 0, 0.5, 0.3))],
	} as FeatureCollection;
	const regional = {
		type: "FeatureCollection",
		features: [polygonFeature({}, squareRing(0.8, 0, 0.3, 0.2))],
	} as FeatureCollection;
	({ container } = render(<RegionalLocks metro={metro} regional={regional} />));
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
	hoisted.markers = [];
	installIdleCallback();
});

afterEach(() => {
	cleanup();
	map?.dispose();
});

describe("RegionalLocks (the last pass in the registry)", () => {
	it("places the idle-computed marker at its anchor with its accessible name", () => {
		scene([
			{ lgaId: "mitchell", name: "Mitchell", anchor: [0, 0], distanceKm: 5 },
		]);
		const element = markerOf("mitchell");
		expect(element.style.display).toBe("");
		expect(translate3dOf(element)).toEqual({ x: 500, y: 400 });
		expect(element.getAttribute("role")).toBe("img");
		expect(element.getAttribute("aria-label")).toBe(
			tRequested("map.lockAriaLabel"),
		);
		expect(element.querySelector("span")?.textContent).toBe(
			"Outside metropolitan Melbourne",
		);
		const rects = labelsOf(LOCK_MARKERS_OWNER);
		expect(rects).toHaveLength(1);
		// the pill's published rectangle is the measured size (caption + icon)
		expect(rects[0].x2 - rects[0].x1).toBe(
			Math.round("Outside metropolitan Melbourne".length * 6.8 + 8),
		);
	});

	it("without a metro perimeter no marker is placed (fail-closed)", () => {
		hoisted.markers = [
			{ lgaId: "mitchell", name: "Mitchell", anchor: [0, 0], distanceKm: 5 },
		];
		map = createFakeMap({ zoom: 9 });
		hoisted.map = map;
		const regional = {
			type: "FeatureCollection",
			features: [],
		} as FeatureCollection;
		({ container } = render(
			<RegionalLocks metro={null} regional={regional} />,
		));
		expect(container.querySelectorAll(".lock-marker")).toHaveLength(0);
	});

	it("the desktop panel zone keeps the left edge clear; the phone bottom sheet keeps the bottom clear", () => {
		scene([
			{ lgaId: "left", name: "Left", anchor: [-0.3, 0], distanceKm: 5 }, // x = 200 < 380
			{ lgaId: "low", name: "Low", anchor: [0, -0.35], distanceKm: 5 }, // y = 750 (near the bottom)
		]);
		move();
		// desktop: the panel (380 px) blocks "left", the bottom is free
		expect(markerOf("left").style.display).toBe("none");
		expect(markerOf("low").style.display).toBe("");

		resetMedia();
		setMedia(PHONE_QUERY, true);
		move();
		// phone: no panel on the left, but the 120 px bottom sheet blocks "low"
		expect(markerOf("left").style.display).toBe("");
		expect(markerOf("low").style.display).toBe("none");
	});

	it("a marker on an earlier pass's rectangle hides (this pass yields to everything)", () => {
		scene([
			{ lgaId: "mitchell", name: "Mitchell", anchor: [0, 0], distanceKm: 5 },
		]);
		const width = Math.round("Outside metropolitan Melbourne".length * 6.8 + 8);
		placeLabel("suburbs", {
			x1: 500 - width / 2 - 2,
			y1: 384,
			x2: 500 + width / 2 + 2,
			y2: 416,
		});
		move();
		expect(markerOf("mitchell").style.display).toBe("none");
		expect(labelsOf(LOCK_MARKERS_OWNER)).toHaveLength(0);
	});

	it("a frozen pan translates the marker; moveend re-decides", () => {
		scene([
			{ lgaId: "mitchell", name: "Mitchell", anchor: [0, 0], distanceKm: 5 },
		]);
		move();
		act(() => {
			map.fire("movestart");
			map.setCenter([-0.06, 0]); // pan west: the marker moves right, clear of the panel zone
			map.fire("move");
		});
		expect(translate3dOf(markerOf("mitchell"))).toEqual({ x: 560, y: 400 });
		expect(labelsOf(LOCK_MARKERS_OWNER)).toHaveLength(1);
		act(() => {
			map.fire("moveend");
		});
		expect(markerOf("mitchell").style.display).toBe("");
		expect(translate3dOf(markerOf("mitchell"))).toEqual({ x: 560, y: 400 });
	});

	it("without requestIdleCallback the markers arrive through the 250 ms timeout", () => {
		const idle = (window as unknown as Record<string, unknown>)
			.requestIdleCallback;
		delete (window as unknown as Record<string, unknown>).requestIdleCallback;
		vi.useFakeTimers();
		try {
			scene([
				{ lgaId: "mitchell", name: "Mitchell", anchor: [0, 0], distanceKm: 5 },
			]);
			expect(container.querySelectorAll(".lock-marker")).toHaveLength(0);
			act(() => {
				vi.advanceTimersByTime(250);
			});
			const element = markerOf("mitchell");
			expect(element.style.display).toBe("");
			expect(translate3dOf(element)).toEqual({ x: 500, y: 400 });
		} finally {
			vi.useRealTimers();
			(window as unknown as Record<string, unknown>).requestIdleCallback = idle;
		}
	});

	it("the published rectangle is the element's fresh offset size (measured now that it is visible)", () => {
		scene([
			{ lgaId: "mitchell", name: "Mitchell", anchor: [0, 0], distanceKm: 5 },
		]);
		const element = markerOf("mitchell");
		setElementSize(element, 120, 22);
		move();
		const rects = labelsOf(LOCK_MARKERS_OWNER);
		expect(rects).toHaveLength(1);
		expect(rects[0].x2 - rects[0].x1).toBe(120);
		expect(rects[0].y2 - rects[0].y1).toBe(22);
	});
});
