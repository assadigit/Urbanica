// @vitest-environment jsdom
/**
 * Characterization tests for the landmark tap card (src/layers/
 * landmarks/Card.tsx), captured before any of this lane's refactoring:
 * the card's markup (dialog role, name, place line, source line), the
 * anchoring rule (above the point where it fits below the header,
 * below the point otherwise, clamped to the map, clear of the phone
 * bottom sheet and — on desktop — shifted left of the map key), and the
 * closing paths (overlay off, Escape, a bare map click, a search-place
 * pick) plus the fly-to-landmark event that opens the card and flies
 * the camera.
 */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultOverlays, useOverlays } from "../../core/store";
import {
	__resetLandmarksForTests,
	useLandmarks,
	type Landmark,
} from "../../features/landmarks";
import { FLY_TO_LANDMARK_EVENT, FLY_TO_PLACE_EVENT } from "../../map/flyTo";
import LandmarkCard from "./Card";

/* ------------------------------------------------------------------ *
 * The fake map and DOM doubles (inlined per test file: a shared module
 * would add public exports to this lane and change A0's export-contract
 * snapshot, ruling R17 — see the request file
 * refactor/requests/a2-test-double-module.md).
 * ------------------------------------------------------------------ */

/** The MapRef surface the card and cameraMove reach for. */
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
	jumpTo(camera: Record<string, unknown>): void;
	flyTo(camera: Record<string, unknown>): void;
	/** recorded `jumpTo`/`flyTo` cameras, in call order */
	cameraMoves: { kind: "jump" | "fly"; camera: Record<string, unknown> }[];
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
	const cameraMoves: FakeMap["cameraMoves"] = [];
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
		jumpTo: (camera) => cameraMoves.push({ kind: "jump", camera }),
		flyTo: (camera) => cameraMoves.push({ kind: "fly", camera }),
		cameraMoves,
		dispose: () => container.remove(),
	};
	return map;
};

/**
 * jsdom's offset sizes are always 0; every element reports the production
 * code's own text-length estimate instead (or the entry set through
 * setElementSize, which wins — the card measures its own box fresh each
 * pass, so a re-placing move after the set is exact).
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

/** Read the card's `translate(x, y)` (no centring halves) back into numbers. */
const translateOf = (element: HTMLElement): { x: number; y: number } | null => {
	const match = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(
		element.style.transform,
	);
	return match ? { x: Number(match[1]), y: Number(match[2]) } : null;
};

/* ------------------------------------------------------------------ */

/** The map the mocked useMap() hands the component; set per case. */
const hoisted = vi.hoisted(() => ({ map: undefined as unknown as FakeMap }));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: hoisted.map }),
}));

const landmark: Landmark = {
	id: "fed-square",
	name: "Federation Square",
	shortLabel: "Fed Square",
	aliases: [],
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
};

let map: FakeMap;
let container: HTMLElement;

const card = (): HTMLElement => {
	const found = container.querySelector<HTMLElement>(
		'[data-testid="landmark-card"]',
	);
	expect(found).toBeTruthy();
	return found as HTMLElement;
};

/** Open the card on a copy of the landmark at [lng, lat], then place it. */
const scene = (lng: number, lat: number): void => {
	map = createFakeMap({ zoom: 13 });
	hoisted.map = map;
	useLandmarks.setState({
		landmarks: [{ ...landmark, lng, lat }],
		openId: landmark.id,
	});
	({ container } = render(<LandmarkCard />));
	setElementSize(card(), 200, 100);
	move();
};

const move = (): void => {
	act(() => {
		map.fire("move");
	});
};

beforeEach(() => {
	resetMedia();
	resetFonts();
	__resetLandmarksForTests();
	useOverlays.setState({ overlays: defaultOverlays() });
	useLandmarks.setState({ landmarks: [landmark], openId: null });
});

afterEach(() => {
	cleanup();
	map?.dispose();
});

describe("LandmarkCard (the tap card)", () => {
	it("renders the record's own copy and anchors above the point, clamped inside the map", () => {
		scene(0, 0);
		const element = card();
		expect(element.getAttribute("role")).toBe("dialog");
		expect(element.getAttribute("aria-label")).toBe("Federation Square");
		expect(element.dataset.landmarkId).toBe("fed-square");
		expect(element.querySelector("h2")?.textContent).toBe("Federation Square");
		expect(element.querySelector(".landmark-card-place")?.textContent).toBe(
			"Carlton VIC 3000",
		);
		expect(translateOf(element)).toEqual({ x: 400, y: 286 });
	});

	it("with no room below the header it sits below the point", () => {
		scene(0, 0.29); // the point is at y = 110
		expect(translateOf(card())).toEqual({ x: 400, y: 124 });
	});

	it("the phone bottom sheet reserves more of the bottom than the desktop edge", () => {
		scene(0, -0.3); // the point is at y = 700; the card above it spans 586–686
		expect(translateOf(card())).toEqual({ x: 400, y: 586 });
		setMedia(PHONE_QUERY, true);
		move();
		expect(translateOf(card())).toEqual({ x: 400, y: 582 });
	});

	it("on desktop the card shifts left of the map key and zoom buttons", () => {
		scene(0.4, -0.3); // the point is at (900, 700)
		expect(translateOf(card())).toEqual({ x: 470, y: 586 });
	});

	it("Escape, a bare map click and a search-place pick all close the card", () => {
		scene(0, 0);
		expect(card()).toBeTruthy();
		fireEvent.keyDown(window, { key: "Escape" });
		expect(container.querySelector('[data-testid="landmark-card"]')).toBeNull();

		act(() => {
			useLandmarks.setState({ openId: landmark.id });
		});
		move();
		expect(card()).toBeTruthy();
		act(() => {
			map.fire("click");
		});
		expect(container.querySelector('[data-testid="landmark-card"]')).toBeNull();

		act(() => {
			useLandmarks.setState({ openId: landmark.id });
		});
		move();
		expect(card()).toBeTruthy();
		fireEvent(window, new CustomEvent(FLY_TO_PLACE_EVENT));
		expect(container.querySelector('[data-testid="landmark-card"]')).toBeNull();
	});

	it("unticking the Landmarks overlay closes the card with the markers", () => {
		scene(0, 0);
		expect(card()).toBeTruthy();
		act(() => {
			useOverlays.setState({
				overlays: { ...defaultOverlays(), landmarks: false },
			});
		});
		expect(container.querySelector('[data-testid="landmark-card"]')).toBeNull();
	});

	it("the fly-to-landmark event opens the card and flies the camera (reduced motion off)", () => {
		map = createFakeMap({ zoom: 13, center: [0, 0] });
		hoisted.map = map;
		({ container } = render(<LandmarkCard />));
		expect(container.querySelector('[data-testid="landmark-card"]')).toBeNull();

		act(() => {
			window.dispatchEvent(
				new CustomEvent(FLY_TO_LANDMARK_EVENT, {
					detail: { id: landmark.id, lng: 0.01, lat: 0.02 },
				}),
			);
		});
		expect(card()).toBeTruthy();
		expect(map.cameraMoves).toHaveLength(1);
		expect(map.cameraMoves[0].kind).toBe("fly");
		const camera = map.cameraMoves[0].camera as {
			center?: [number, number];
			zoom?: number;
		};
		expect(camera.center?.[0]).toBeCloseTo(0.01, 1);
		expect(camera.center?.[1]).toBeCloseTo(0.02, 1);
		expect(camera.zoom).toBeCloseTo(15.5, 1);
	});

	it("a fly-to-landmark detail that is not usable opens nothing and flies nothing", () => {
		map = createFakeMap({ zoom: 13, center: [0, 0] });
		hoisted.map = map;
		({ container } = render(<LandmarkCard />));
		act(() => {
			window.dispatchEvent(
				new CustomEvent(FLY_TO_LANDMARK_EVENT, { detail: { id: 1 } }),
			);
			window.dispatchEvent(
				new CustomEvent(FLY_TO_LANDMARK_EVENT, { detail: null }),
			);
		});
		expect(container.querySelector('[data-testid="landmark-card"]')).toBeNull();
		expect(map.cameraMoves).toHaveLength(0);
	});
});
