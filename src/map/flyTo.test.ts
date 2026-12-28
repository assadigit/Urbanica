import { describe, expect, it } from "vitest";
import { fixtureLgas, fixtureStrategicCentres } from "./fixtures";
import type { CameraView } from "./selection";
import {
	bindFlyToEvents,
	FLY_TO_CENTRE_EVENT,
	FLY_TO_LGA_EVENT,
	flyToCamera,
	flyToCentreCamera,
	flyToLgaCamera,
	flyToTarget,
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
		expect(camera?.zoom).toBe(13);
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
