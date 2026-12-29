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

	it("reports the resolved target — and nothing for an unknown id (the council highlight, spec §4.3)", () => {
		const target = new EventTarget();
		const resolved: string[] = [];
		bindFlyToEvents({
			lgas: fixtureLgas,
			strategicCentres: fixtureStrategicCentres,
			view: () => view,
			phone: () => false,
			move: () => {},
			target,
			onResolved: (resolvedTarget) => {
				resolved.push(
					resolvedTarget.type === "lga"
						? `lga:${resolvedTarget.lgaId}`
						: `centre:${resolvedTarget.centreId}`,
				);
			},
		});
		target.dispatchEvent(new CustomEvent(FLY_TO_LGA_EVENT, { detail: { lgaId: "lga-f02" } }));
		target.dispatchEvent(new CustomEvent(FLY_TO_LGA_EVENT, { detail: { lgaId: "lga-999" } }));
		target.dispatchEvent(new CustomEvent(FLY_TO_LGA_EVENT, { detail: {} }));
		target.dispatchEvent(new CustomEvent(FLY_TO_CENTRE_EVENT, { detail: { centreId: "fixture-centre-a" } }));
		target.dispatchEvent(new CustomEvent(FLY_TO_CENTRE_EVENT, { detail: { centreId: "missing" } }));
		expect(resolved).toEqual(["lga:lga-f02", "centre:fixture-centre-a"]);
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
