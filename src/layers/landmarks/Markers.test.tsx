// @vitest-environment jsdom
/**
 * Characterization tests for the curated-landmark pass (src/layers/
 * landmarks/Markers.tsx), captured before any of this lane's
 * refactoring: the zoom tiers (nothing at the overview; 12.5 then
 * 13.5), collision between illustrations (higher priority wins; a
 * marker never moves — it hides), the zoom floor being absolute even
 * for the landmark whose card is open, the forced placement of that
 * open landmark, yielding to suburb-name rectangles, the overlay flag
 * (no DOM, no fetch while off), the synthetic move that announces the
 * data, the entrance arming, frozen pans and the fonts-ready
 * re-measure. The landmark file is fed through the real loader and
 * schema, so the store sees exactly what production sees.
 */
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeatureCollection } from "geojson";
import { defaultOverlays, useOverlays } from "../../core/store";
import {
	__resetLandmarksForTests,
	useLandmarks,
} from "../../features/landmarks";
import { clearOwnLabels, labelsOf } from "../../map/overlay";
import { t } from "../../i18n";
import LandmarkMarkers from "./Markers";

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
	let zoom = options.zoom ?? 12.5;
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

/** Three curated landmarks: a colliding pair at tier 12.5, a late one at 13.5. */
const landmarksFile = {
	v: 1,
	generated: "2026-12-01",
	source: "https://example.test/landmarks",
	landmarks: [
		{
			id: "fed-square",
			name: "Federation Square",
			shortLabel: "Fed Square",
			aliases: ["Fed Sq"],
			category: "culture",
			lat: 0,
			lng: 0,
			suburbId: "carlton",
			suburbName: "Carlton",
			postcode: "3000",
			address: "Flinders St & Swanston St",
			scope: "metropolitan",
			priority: 90,
			minZoom: 12.5,
			image: "/landmarks/fed-square.webp",
			paragraph: "The city's central square.",
			paragraphSource: "https://example.test/fed",
			coordinateSource: "https://example.test/coords",
			sourceDate: "2026-11-01",
			status: "verified",
		},
		{
			id: "acmi",
			name: "ACMI",
			shortLabel: "ACMI",
			aliases: [],
			category: "culture",
			lat: 0,
			lng: 0.003,
			suburbId: "carlton",
			suburbName: "Carlton",
			postcode: "3000",
			address: "Flinders St",
			scope: "metropolitan",
			priority: 10,
			minZoom: 12.5,
			image: "/landmarks/acmi.webp",
			paragraph: "The museum of the moving image.",
			paragraphSource: "https://example.test/acmi",
			coordinateSource: "https://example.test/coords",
			sourceDate: "2026-11-01",
			status: "verified",
		},
		{
			id: "museum",
			name: "Melbourne Museum",
			shortLabel: "Museum",
			aliases: [],
			category: "culture",
			lat: 0,
			lng: 0.2,
			suburbId: "carlton",
			suburbName: "Carlton",
			postcode: "3000",
			address: "11 Nicholson St",
			scope: "metropolitan",
			priority: 50,
			minZoom: 13.5,
			image: "/landmarks/museum.webp",
			paragraph: "The state museum.",
			paragraphSource: "https://example.test/museum",
			coordinateSource: "https://example.test/coords",
			sourceDate: "2026-11-01",
			status: "verified",
		},
	],
};

const hoisted = vi.hoisted(() => ({
	map: undefined as unknown as FakeMap,
	fetchLandmarks: vi.fn(),
}));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: hoisted.map }),
}));
vi.mock("../../core/loader", () => ({ fetchDataJson: hoisted.fetchLandmarks }));

let map: FakeMap;
let container: HTMLElement;

const markerOf = (id: string): HTMLElement => {
	const found = [
		...container.querySelectorAll<HTMLElement>(".landmark-marker"),
	].filter((element) => element.dataset.landmarkId === id);
	expect(found, `one element for ${id}`).toHaveLength(1);
	return found[0];
};

const scene = async ({
	zoom = 12.5,
	suburbs = null as FeatureCollection | null,
} = {}): Promise<void> => {
	map = createFakeMap({ zoom });
	hoisted.map = map;
	({ container } = render(<LandmarkMarkers suburbs={suburbs} />));
	await waitFor(() => {
		expect(markerOf("fed-square")).toBeTruthy();
	});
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
	__resetLandmarksForTests();
	useOverlays.setState({ overlays: defaultOverlays() });
	hoisted.fetchLandmarks.mockReset();
	hoisted.fetchLandmarks.mockResolvedValue(landmarksFile);
});

afterEach(() => {
	cleanup();
	map?.dispose();
});

describe("LandmarkMarkers (the curated-illustration pass)", () => {
	it("at 12.5 the higher-priority illustration of a colliding pair wins; the lower one hides, never moves", async () => {
		await scene();
		const fed = markerOf("fed-square");
		expect(fed.style.visibility).toBe("visible");
		expect(fed.dataset.visible).toBe("true");
		expect(translate3dOf(fed)?.x).toBeCloseTo(500, 2);
		expect(translate3dOf(fed)?.y).toBeCloseTo(400, 2);
		expect(fed.getAttribute("aria-label")).toBe(
			t("landmark.show", { name: "Federation Square" }),
		);

		const acmi = markerOf("acmi");
		expect(acmi.style.visibility).toBe("hidden");
		expect(acmi.dataset.visible).toBe("false");

		// below its 13.5 tier the museum is hidden even though it collides with nothing
		expect(markerOf("museum").style.visibility).toBe("hidden");
		expect(labelsOf("landmarks")).toHaveLength(1);
	});

	it("the arrival of the data fires one synthetic move (every pass settles around the illustrations)", async () => {
		let moves = 0;
		map = createFakeMap({ zoom: 12.5 });
		hoisted.map = map;
		map.on("move", () => {
			moves += 1;
		});
		({ container } = render(<LandmarkMarkers suburbs={null} />));
		await waitFor(() => {
			expect(markerOf("fed-square")).toBeTruthy();
		});
		expect(moves).toBeGreaterThanOrEqual(1);
	});

	it("from zoom 13.5 the museum appears as well", async () => {
		await scene();
		map.setZoom(13.5);
		move();
		const museum = markerOf("museum");
		expect(museum.style.visibility).toBe("visible");
		expect(translate3dOf(museum)?.x).toBeCloseTo(700, 2);
		expect(labelsOf("landmarks")).toHaveLength(2);
	});

	it("the zoom floor is absolute: below the tier even the open card's landmark hides", async () => {
		await scene();
		act(() => {
			useLandmarks.setState({ openId: "fed-square" });
		});
		move();
		expect(markerOf("fed-square").style.visibility).toBe("visible");
		map.setZoom(12.4);
		move();
		expect(markerOf("fed-square").style.visibility).toBe("hidden");
	});

	it("the landmark whose card is open is forced past collisions", async () => {
		await scene();
		act(() => {
			useLandmarks.setState({ openId: "acmi" });
		});
		move();
		const acmi = markerOf("acmi");
		expect(acmi.style.visibility).toBe("visible");
		expect(acmi.classList.contains("is-selected")).toBe(true);
	});

	it("an illustration yields to a suburb-name rectangle: the name keeps its slot, the picture hides", async () => {
		const suburbs = {
			type: "FeatureCollection",
			features: [
				polygonFeature(
					{ suburbId: "fitzroy", name: "Fitzroy" },
					squareRing(0.055, 0, 0.03, 0.02),
				),
			],
		} as FeatureCollection;
		await scene({ suburbs });
		move();
		// the suburb rect at x ≈ 555 covers the fed-square rectangle's right part
		expect(markerOf("fed-square").style.visibility).toBe("hidden");
		// acmi sits clear of the name and still shows
		expect(markerOf("acmi").style.visibility).toBe("visible");
	});

	it("the overlay flag off renders nothing and holds the fetch back; on, it loads once", async () => {
		useOverlays.setState({
			overlays: { ...defaultOverlays(), landmarks: false },
		});
		map = createFakeMap({ zoom: 12.5 });
		hoisted.map = map;
		({ container } = render(<LandmarkMarkers suburbs={null} />));
		expect(container.querySelector(".landmark-markers")).toBeNull();
		expect(hoisted.fetchLandmarks).not.toHaveBeenCalled();

		act(() => {
			useOverlays.setState({ overlays: defaultOverlays() });
		});
		await waitFor(() => {
			expect(markerOf("fed-square")).toBeTruthy();
		});
		expect(hoisted.fetchLandmarks).toHaveBeenCalledTimes(1);
	});

	it("newly shown illustrations bounce in (the entrance arms on mount)", async () => {
		await scene();
		const fed = markerOf("fed-square");
		expect(fed.classList.contains("is-entering")).toBe(true);
		expect(fed.style.getPropertyValue("--u-landmark-enter-delay")).toMatch(
			/^\d+ms$/,
		);
	});

	it("a frozen pan translates the shown illustration; moveend re-decides", async () => {
		await scene();
		act(() => {
			map.fire("movestart");
			map.setCenter([0.06, 0]);
			map.fire("move");
		});
		const fed = markerOf("fed-square");
		expect(fed.style.visibility).toBe("visible");
		expect(translate3dOf(fed)?.x).toBeCloseTo(440, 2);
		expect(labelsOf("landmarks")).toHaveLength(1);
		act(() => {
			map.fire("moveend");
		});
		expect(fed.style.visibility).toBe("visible");
		expect(translate3dOf(fed)?.x).toBeCloseTo(440, 2);
	});

	it("fonts.ready clears the size cache and re-places with the real box", async () => {
		await scene();
		const fed = markerOf("fed-square");
		setElementSize(fed, 100, 30);
		await act(async () => {
			await flushFontsReady();
		});
		const rects = labelsOf("landmarks");
		expect(rects).toHaveLength(1);
		// collision box = (measured + 2×4 padding) × 0.82 / 0.88
		expect(rects[0].x2 - rects[0].x1).toBeCloseTo((100 + 8) * 0.82, 1);
		expect(rects[0].y2 - rects[0].y1).toBeCloseTo((30 + 8) * 0.88, 1);
	});
});
