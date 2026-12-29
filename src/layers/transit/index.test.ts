/**
 * The transit line layers against the contract (orchestrator/
 * CONTRACTS-DETAIL.md §3, §4, §7): PTV line colours from the feature
 * properties, the white casing, the V/Line dash, the zoom thresholds and
 * the per-network presence. The V/Line dashed layer is a REQUEST — see
 * docs/progress/B-MAP-LAYERS.md.
 */
import type { FeatureCollection } from "geojson";
import { describe, expect, it } from "vitest";
import { theme } from "../../map/theme";
import {
	TRANSIT_ZOOMS,
	metroTrainFilter,
	transitBusLineLayer,
	transitLayers,
	transitTramLineLayer,
	transitTrainCasingLayer,
	transitTrainLineLayer,
	transitTrainVlineLayer,
	vlineTrainFilter,
} from "./index";

const line = (operator?: string): FeatureCollection => ({
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: {
				id: "fixture-line",
				name: "Fixture line",
				colour: "#0b5cab",
				...(operator ? { operator } : {}),
			},
			geometry: {
				type: "MultiLineString",
				coordinates: [[[144.95, -37.81], [144.96, -37.82]]],
			},
		},
	],
});

const allNetworks = {
	train: line("Metro"),
	tram: line(),
	bus: line(),
};

describe("layer ids and order (contract §4)", () => {
	it("the transit layers come bottom-up bus, tram, train casing, train, V/Line", () => {
		expect(transitLayers(allNetworks).map((l) => l.id)).toEqual([
			"transit-bus-line",
			"transit-tram-line",
			"transit-train-casing",
			"transit-train-line",
			"transit-train-line-vline",
		]);
	});

	it("each network's layers appear only with its own data", () => {
		expect(
			transitLayers({ train: line("Metro"), tram: null, bus: null }).map(
				(l) => l.id,
			),
		).toEqual([
			"transit-train-casing",
			"transit-train-line",
			"transit-train-line-vline",
		]);
		expect(transitLayers({ train: null, tram: null, bus: null })).toEqual([]);
	});
});

describe("colours, widths and the dash (contract §7)", () => {
	it("train lines read each line's own PTV colour", () => {
		if (transitTrainLineLayer.type !== "line") throw new Error("not a line");
		expect(transitTrainLineLayer.paint?.["line-color"]).toEqual([
			"get",
			"colour",
		]);
		expect(transitTrainLineLayer.paint?.["line-width"]).toBe(2);
	});

	it("the train casing is white and wider than the line", () => {
		if (transitTrainCasingLayer.type !== "line") throw new Error("not a line");
		expect(transitTrainCasingLayer.paint?.["line-color"]).toBe(
			theme.transitTrainCasing,
		);
		expect(transitTrainCasingLayer.paint?.["line-width"]).toBeGreaterThan(
			(transitTrainLineLayer as { paint?: { "line-width"?: number } }).paint?.[
				"line-width"
			] ?? 0,
		);
	});

	it("the V/Line twin draws dashed 4/3, the Metro lines solid", () => {
		if (transitTrainVlineLayer.type !== "line") throw new Error("not a line");
		if (transitTrainLineLayer.type !== "line") throw new Error("not a line");
		expect(transitTrainVlineLayer.paint?.["line-dasharray"]).toEqual([4, 3]);
		expect(transitTrainLineLayer.paint?.["line-dasharray"]).toBeUndefined();
		// the two filters partition the train file on operator
		expect(JSON.stringify(vlineTrainFilter)).toContain('"V/Line"');
		expect(JSON.stringify(metroTrainFilter)).toContain('"V/Line"');
		expect(JSON.stringify(metroTrainFilter)).toContain('"!="');
	});

	it("tram lines are PTV tram green at 1.5 px", () => {
		if (transitTramLineLayer.type !== "line") throw new Error("not a line");
		expect(transitTramLineLayer.paint?.["line-color"]).toBe(theme.transitTram);
		expect(transitTramLineLayer.paint?.["line-width"]).toBe(1.5);
	});

	it("bus routes are PTV bus orange, 1.25 px, 55 % opacity", () => {
		if (transitBusLineLayer.type !== "line") throw new Error("not a line");
		expect(transitBusLineLayer.paint?.["line-color"]).toBe(theme.transitBus);
		expect(transitBusLineLayer.paint?.["line-width"]).toBe(1.25);
		expect(transitBusLineLayer.paint?.["line-opacity"]).toBe(0.55);
	});
});

describe("zoom thresholds (contract §5)", () => {
	it("train 11, tram 12.5, bus 14.5 — and the layers agree with the loader", () => {
		expect(TRANSIT_ZOOMS).toEqual({ train: 11, tram: 12.5, bus: 14.5 });
		expect(transitTrainLineLayer.minzoom).toBe(TRANSIT_ZOOMS.train);
		expect(transitTrainVlineLayer.minzoom).toBe(TRANSIT_ZOOMS.train);
		expect(transitTrainCasingLayer.minzoom).toBe(TRANSIT_ZOOMS.train);
		expect(transitTramLineLayer.minzoom).toBe(TRANSIT_ZOOMS.tram);
		expect(transitBusLineLayer.minzoom).toBe(TRANSIT_ZOOMS.bus);
	});
});
