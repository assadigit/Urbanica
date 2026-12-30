import { describe, expect, it } from "vitest";
import { mercatorY, unmercatorY } from "./bounds";
import { sampleSuburbs } from "./sample";
import {
	SELECTION_MAX_ZOOM,
	councilSelectionPadding,
	selectionCamera,
	selectionInView,
	selectionPadding,
	selectionRect,
	suburbCorners,
	type CameraView,
} from "./selection";

/**
 * The real opening cameras (computed from the shipped suburbs.geojson,
 * cross-checked in the browser) anchor the decision tests: at both
 * sizes Carlton sits fully inside the free area, so clicking it at the
 * opening view must not move the map.
 */
const desktopOpening: CameraView = {
	center: [144.96484, -37.828445],
	zoom: 11.8,
	width: 1280,
	height: 800,
};
const phoneOpening: CameraView = {
	center: [144.96484, -37.828445],
	zoom: 12,
	width: 390,
	height: 844,
};

const carlton: [[number, number], [number, number]] = [
	[144.95848, -37.80791],
	[144.97572, -37.79225],
];
const cranbourne: [[number, number], [number, number]] = [
	[145.24923, -38.14482],
	[145.29541, -38.08077],
];
const pakenham: [[number, number], [number, number]] = [
	[145.43082, -38.12685],
	[145.5448, -38.01525],
];

describe("selectionPadding", () => {
	it("keeps the desktop panel and header free", () => {
		expect(selectionPadding(false)).toEqual({
			top: 70,
			right: 0,
			bottom: 0,
			left: 380,
		});
	});

	it("keeps the phone header and sheet free", () => {
		expect(selectionPadding(true)).toEqual({
			top: 110,
			right: 0,
			bottom: 120,
			left: 0,
		});
	});
});

describe("councilSelectionPadding", () => {
	it("keeps the desktop panel and header free with a context margin on the open sides", () => {
		expect(councilSelectionPadding(false)).toEqual({
			top: 70,
			right: 56,
			bottom: 56,
			left: 380,
		});
	});

	it("keeps the phone header and sheet free with side breathing room", () => {
		expect(councilSelectionPadding(true)).toEqual({
			top: 110,
			right: 12,
			bottom: 120,
			left: 12,
		});
	});
});

describe("suburbCorners", () => {
	it("finds a suburb by id", () => {
		expect(suburbCorners(sampleSuburbs, "carlton")).toEqual([
			[144.956, -37.803],
			[144.967, -37.793],
		]);
	});

	it("is null for an unknown id", () => {
		expect(suburbCorners(sampleSuburbs, "nowhere")).toBeNull();
	});
});

describe("selectionRect", () => {
	it("places Carlton inside the desktop opening view", () => {
		const rect = selectionRect(carlton, desktopOpening);
		expect(rect.x1).toBeGreaterThan(380);
		expect(rect.y1).toBeGreaterThan(70);
		expect(rect.x2).toBeLessThan(1280);
		expect(rect.y2).toBeLessThan(800);
	});

	it("projects a west-side suburb under the desktop panel", () => {
		// Footscray's real outline at the opening view: on the canvas, but
		// not clear of the floating panel — "visible" is not the same as
		// "in view" here.
		const rect = selectionRect(
			[
				[144.87929, -37.81529],
				[144.91648, -37.78635],
			],
			desktopOpening,
		);
		expect(rect.x1).toBeGreaterThan(0);
		expect(rect.x1).toBeLessThan(380);
	});
});

describe("selectionInView", () => {
	it("keeps Carlton in view at the desktop opening (click must not move)", () => {
		expect(selectionInView(carlton, desktopOpening, selectionPadding(false))).toBe(
			true,
		);
	});

	it("keeps Carlton in view at the phone opening", () => {
		expect(selectionInView(carlton, phoneOpening, selectionPadding(true))).toBe(
			true,
		);
	});

	it("does not count a suburb behind the panel as in view", () => {
		expect(
			selectionInView(
				[
					[144.87929, -37.81529],
					[144.91648, -37.78635],
				],
				desktopOpening,
				selectionPadding(false),
			),
		).toBe(false);
	});

	it("forgives a couple of pixels of slack at every edge", () => {
		// a camera at the null island, high zoom: corners are built from
		// exact pixel targets through the same mercator model
		const zoom = 16;
		const size = 512 * 2 ** zoom;
		const view: CameraView = {
			center: [0, 0],
			zoom,
			width: 1280,
			height: 800,
		};
		const lngAt = (x: number) => ((x - 640) * 360) / size;
		const latAt = (y: number) => unmercatorY(0.5 + (y - 400) / size);
		const boxAt = (
			x: number,
			y: number,
		): [[number, number], [number, number]] => [
			[lngAt(x), latAt(y + 1)],
			[lngAt(x + 1), latAt(y)],
		];
		// 1 px past the free area is forgiven, 3 px is not
		expect(selectionInView(boxAt(379, 69), view, selectionPadding(false))).toBe(
			true,
		);
		expect(selectionInView(boxAt(1278, 797), view, selectionPadding(false))).toBe(
			true,
		);
		expect(selectionInView(boxAt(377, 69), view, selectionPadding(false))).toBe(
			false,
		);
		expect(selectionInView(boxAt(379, 67), view, selectionPadding(false))).toBe(
			false,
		);
	});
});

describe("selectionCamera", () => {
	it("is null when the suburb is already fully in view", () => {
		expect(
			selectionCamera(carlton, desktopOpening, selectionPadding(false)),
		).toBeNull();
	});

	it("moves to Cranbourne from the desktop opening, whole outline in the free area", () => {
		const camera = selectionCamera(
			cranbourne,
			desktopOpening,
			selectionPadding(false),
		);
		expect(camera).not.toBeNull();
		if (camera === null) throw new Error("camera must exist");
		const rect = selectionRect(cranbourne, {
			center: camera.center,
			zoom: camera.zoom,
			width: desktopOpening.width,
			height: desktopOpening.height,
		});
		expect(rect.x1).toBeGreaterThanOrEqual(380 - 0.5);
		expect(rect.y1).toBeGreaterThanOrEqual(70 - 0.5);
		expect(rect.x2).toBeLessThanOrEqual(1280 + 0.5);
		expect(rect.y2).toBeLessThanOrEqual(800 + 0.5);
	});

	it("moves to Pakenham on a phone, clear of the header and the sheet", () => {
		const camera = selectionCamera(
			pakenham,
			phoneOpening,
			selectionPadding(true),
		);
		expect(camera).not.toBeNull();
		if (camera === null) throw new Error("camera must exist");
		const rect = selectionRect(pakenham, {
			center: camera.center,
			zoom: camera.zoom,
			width: phoneOpening.width,
			height: phoneOpening.height,
		});
		expect(rect.x1).toBeGreaterThanOrEqual(-0.5);
		expect(rect.y1).toBeGreaterThanOrEqual(110 - 0.5);
		expect(rect.x2).toBeLessThanOrEqual(390 + 0.5);
		expect(rect.y2).toBeLessThanOrEqual(844 - 120 + 0.5);
	});

	it("never zooms in past the cap for a small suburb", () => {
		// a Pakenham-sized block of one street: fitting it would zoom to
		// street level, so the cap must bind
		const small: [[number, number], [number, number]] = [
			[145.48, -38.07],
			[145.481, -38.069],
		];
		const camera = selectionCamera(
			small,
			desktopOpening,
			selectionPadding(false),
		);
		expect(camera).not.toBeNull();
		if (camera === null) throw new Error("camera must exist");
		expect(camera.zoom).toBe(SELECTION_MAX_ZOOM);
	});

	it("may zoom out to fit a large suburb", () => {
		const large: [[number, number], [number, number]] = [
			[144.4, -38.3],
			[145.6, -37.4],
		];
		const camera = selectionCamera(
			large,
			desktopOpening,
			selectionPadding(false),
		);
		expect(camera).not.toBeNull();
		if (camera === null) throw new Error("camera must exist");
		expect(camera.zoom).toBeLessThan(desktopOpening.zoom);
	});

	it("centres the outline in the free area, not on the canvas", () => {
		const camera = selectionCamera(
			cranbourne,
			desktopOpening,
			selectionPadding(false),
		);
		if (camera === null) throw new Error("camera must exist");
		const rect = selectionRect(cranbourne, {
			center: camera.center,
			zoom: camera.zoom,
			width: desktopOpening.width,
			height: desktopOpening.height,
		});
		const centre = (rect.x1 + rect.x2) / 2;
		// the free area's centre is 830 px in; the canvas centre is 640
		expect(Math.abs(centre - 830)).toBeLessThan(Math.abs(centre - 640) - 1);
	});

	it("moves a suburb that sits behind the desktop panel", () => {
		const footscray: [[number, number], [number, number]] = [
			[144.87929, -37.81529],
			[144.91648, -37.78635],
		];
		const camera = selectionCamera(
			footscray,
			desktopOpening,
			selectionPadding(false),
		);
		expect(camera).not.toBeNull();
	});
});

describe("unmercatorY", () => {
	it("inverts mercatorY", () => {
		for (const lat of [-69, -45.6, -37.83, 0, 12.25, 69]) {
			expect(unmercatorY(mercatorY(lat))).toBeCloseTo(lat, 10);
		}
	});

	it("clamps to the mercator limits", () => {
		expect(unmercatorY(-1)).toBeCloseTo(85.05, 2);
		expect(unmercatorY(2)).toBeCloseTo(-85.05, 2);
	});
});
