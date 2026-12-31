import { describe, expect, it } from "vitest";
import { fixtureLgas, fixtureStrategicCentres } from "./fixtures";
import strategicCentresRaw from "../../public/data/strategic-centres.geojson?raw";
import type { FeatureCollection } from "geojson";
import { centralCityFromCentres } from "../layers/central-city";
import { toCentrePoints } from "../layers/centres";
import type { CameraView } from "./selection";
import {
	bindFlyToEvents,
	FLY_TO_CENTRE_EVENT,
	FLY_TO_LGA_EVENT,
	FLY_TO_PLACE_EVENT,
	flyToCamera,
	flyToCentreCamera,
	flyToLgaCamera,
	flyToTarget,
	FLY_TO_LANDMARK_EVENT,
	landmarkCamera,
	placeCamera,
} from "./flyTo";

const view: CameraView = {
	center: [144.9, -37.8],
	zoom: 8,
	width: 1280,
	height: 800,
};

describe("fly-to events (CONTRACTS §6)", () => {
	it("fits an LGA into the desktop free area, left of the panel", () => {
		const camera = flyToLgaCamera(fixtureLgas, "lga-f01", view, false);
		expect(camera).not.toBeNull();
		expect(camera?.zoom).toBeLessThanOrEqual(12.5);
		// lga-f01 is the col-1 cell (centre ≈ 144.72); the camera shifts west of it
		expect(camera?.center[0]).toBeLessThan(144.72);
	});

	it("centres a centre at z13 in the free area and ignores unknown ids", () => {
		const camera = flyToCentreCamera(fixtureStrategicCentres, "fixture-centre-b", view, false);
		expect(camera?.zoom).toBe(12);
		expect(flyToCentreCamera(fixtureStrategicCentres, "nope", view, false)).toBeNull();
		expect(flyToLgaCamera(fixtureLgas, "nope", view, false)).toBeNull();
		expect(flyToLgaCamera(null, "lga-f01", view, false)).toBeNull();
	});

	it("reads well-formed details only", () => {
		const lga = new CustomEvent(FLY_TO_LGA_EVENT, { detail: { lgaId: "lga-f01" } });
		expect(flyToTarget(lga)).toEqual({ type: "lga", lgaId: "lga-f01" });
		const centre = new CustomEvent(FLY_TO_CENTRE_EVENT, { detail: { centreId: "fixture-centre-a" } });
		expect(flyToTarget(centre)).toEqual({ type: "centre", centreId: "fixture-centre-a" });
		expect(flyToTarget(new CustomEvent(FLY_TO_LGA_EVENT, { detail: {} }))).toBeNull();
		expect(flyToTarget(new CustomEvent(FLY_TO_LGA_EVENT, { detail: "lga-f01" }))).toBeNull();
		expect(flyToCamera({ type: "lga", lgaId: "lga-f01" }, { lgas: null, strategicCentres: null }, view, false)).toBeNull();
	});

	it("moves the map on a dispatched event and unsubscribes", () => {
		const target = new EventTarget();
		const moved: unknown[] = [];
		const stop = bindFlyToEvents({
			lgas: fixtureLgas,
			strategicCentres: fixtureStrategicCentres,
			view: () => view,
			phone: () => false,
			move: (camera) => moved.push(camera),
			target,
		});
		target.dispatchEvent(new CustomEvent(FLY_TO_LGA_EVENT, { detail: { lgaId: "lga-f02" } }));
		target.dispatchEvent(new CustomEvent(FLY_TO_CENTRE_EVENT, { detail: { centreId: "fixture-centre-a" } }));
		target.dispatchEvent(new CustomEvent(FLY_TO_CENTRE_EVENT, { detail: { centreId: "missing" } }));
		expect(moved).toHaveLength(2);
		stop();
		target.dispatchEvent(new CustomEvent(FLY_TO_LGA_EVENT, { detail: { lgaId: "lga-f02" } }));
		expect(moved).toHaveLength(2);
	});
});

describe("the search-result fly-to (search-index round)", () => {
	it("centres a place at z16 in the desktop free area, left of the panel", () => {
		const point = { lng: 144.9612, lat: -37.8167 };
		const camera = placeCamera(point, view, false);
		// street level, never beyond the canvas maxZoom (16)
		expect(camera.zoom).toBe(16);
		// the floating panel (left 380) keeps the free area east of the canvas
		// centre, so the camera centre sits west of the point
		expect(camera.center[0]).toBeLessThan(point.lng);
		expect(Math.abs(camera.center[0] - point.lng)).toBeLessThan(0.005);
		// the header (top 70) pushes the free area slightly south: the point
		// lands below the canvas centre, the camera centre above it
		expect(camera.center[1]).toBeGreaterThan(point.lat);
		expect(Math.abs(camera.center[1] - point.lat)).toBeLessThan(0.005);
	});

	it("centres a phone place at z16 in the sheet-free area", () => {
		const point = { lng: 144.9612, lat: -37.8167 };
		const camera = placeCamera(point, view, true);
		expect(camera.zoom).toBe(16);
		// no left/right padding: the longitude stays on the point
		expect(camera.center[0]).toBeCloseTo(point.lng, 6);
		// the header (110) and the sheet (120) leave the free area slightly
		// above the canvas centre, so the camera centre sits south of it
		expect(camera.center[1]).toBeLessThan(point.lat);
		expect(Math.abs(camera.center[1] - point.lat)).toBeLessThan(0.005);
	});

	it("never exceeds the canvas maxZoom, whatever the view", () => {
		// a zoomed-out tiny canvas would otherwise ask for a huge zoom
		const tiny: CameraView = { center: [144.9, -37.8], zoom: 7, width: 240, height: 160 };
		expect(placeCamera({ lng: 144.9612, lat: -37.8167 }, tiny, false).zoom).toBeLessThanOrEqual(16);
		expect(placeCamera({ lng: 144.9612, lat: -37.8167 }, tiny, true).zoom).toBeLessThanOrEqual(16);
	});

	it("pins the event name the search box dispatches (searchIndex.ts flyToPlace)", () => {
		expect(FLY_TO_PLACE_EVENT).toBe("urbanica:fly-to-place");
	});

	it("centres a landmark at z15.5 — street zoom with room for the illustration and card", () => {
		const point = { lng: 144.983225, lat: -37.819909 };
		expect(landmarkCamera(point, view, false).zoom).toBe(15.5);
		expect(landmarkCamera(point, view, true).zoom).toBe(15.5);
		expect(FLY_TO_LANDMARK_EVENT).toBe("urbanica:fly-to-landmark");
	});
});

describe("the real strategic-centres file (Agent D, merged)", () => {
	const centres = JSON.parse(strategicCentresRaw) as FeatureCollection;
	it("is usable: 9 activity centres + the central city, Cobblebank future", () => {
		const points = toCentrePoints(centres);
		expect(points).toHaveLength(11);
		expect(points.filter((p) => p.status === "existing")).toHaveLength(10);
		expect(points.filter((p) => p.status === "future").map((p) => p.name)).toEqual(["Cobblebank"]);
		const [callout] = centralCityFromCentres(centres);
		expect(callout.name).toBe("Melbourne central city");
		expect(callout.kind).toBe("point");
	});

	it("flies to a centre at z12", () => {
		const camera = flyToCentreCamera(centres, "box-hill", view, true);
		expect(camera?.zoom).toBe(12);
	});
});
