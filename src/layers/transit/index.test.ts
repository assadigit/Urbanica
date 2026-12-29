/**
 * The transit line layers (orchestrator/CONTRACTS-DETAIL.md §3, §4, §5, §7)
 * against the fixture's real GTFS cut-outs: the layer ids, the zoom
 * thresholds, the train colour coming from the feature, the V/Line dash,
 * and the network-view fade.
 */
// @ts-expect-error — no type definitions for "node:fs" in this project (theme.test.ts does the same)
import { readFileSync } from "node:fs";
import type { FeatureCollection } from "geojson";
import { describe, expect, it } from "vitest";
import { theme } from "../../map/theme";
import type { TransitData } from "../../map/data";
import {
	TRANSIT_MIN_ZOOM,
	TRANSIT_MODES,
	VLINE_DASH,
	transitLayerIds,
	transitLayers,
	transitSourceId,
	transitSources,
} from "./index";

const load = (mode: string): FeatureCollection =>
	JSON.parse(
		readFileSync(`tests/fixtures/detail-tiles/transit/${mode}-lines.geojson`, "utf8"),
	) as FeatureCollection;

const transit: TransitData = {
	train: load("train"),
	tram: load("tram"),
	bus: load("bus"),
};

const layers = transitLayers(transit);

describe("the layer-id list (§4, plus the V/Line layer)", () => {
	it("is bottom-up bus, tram, casing, Metro line, V/Line line", () => {
		expect(layers.map((layer) => layer.id)).toEqual([
			...transitLayerIds,
		]);
		expect(transitLayerIds).toEqual([
			"transit-bus-line",
			"transit-tram-line",
			"transit-train-casing",
			"transit-train-line",
			"transit-train-vline",
		]);
	});
	it("one source per mode that has loaded (§4)", () => {
		expect(Object.keys(transitSources(transit))).toEqual([
			"transit-train",
			"transit-tram",
			"transit-bus",
		]);
		expect(transitSources({ train: null, tram: null, bus: null })).toEqual({});
	});
	it("omits a mode whose file has not landed", () => {
		expect(
			transitLayers({ ...transit, bus: null }).map((l) => l.id),
		).not.toContain("transit-bus-line");
	});
});

describe("zoom thresholds (§5)", () => {
	const minzooms = new Map(layers.map((layer) => [layer.id, layer.minzoom]));
	it("train 11, tram 12.5, bus 14.5", () => {
		expect(TRANSIT_MIN_ZOOM.train).toBe(11);
		expect(TRANSIT_MIN_ZOOM.tram).toBe(12.5);
		expect(TRANSIT_MIN_ZOOM.bus).toBe(14.5);
		expect(minzooms.get("transit-train-line")).toBe(11);
		expect(minzooms.get("transit-train-vline")).toBe(11);
		expect(minzooms.get("transit-tram-line")).toBe(12.5);
		expect(minzooms.get("transit-bus-line")).toBe(14.5);
	});
});

describe("paint (§7)", () => {
	it("the train colour is the feature's own PTV colour", () => {
		const train = layers.find((l) => l.id === "transit-train-line");
		expect(train?.paint?.["line-color"]).toEqual(["get", "colour"]);
	});
	it("tram and bus take the contract's colours", () => {
		const tram = layers.find((l) => l.id === "transit-tram-line");
		const bus = layers.find((l) => l.id === "transit-bus-line");
		expect(tram?.paint?.["line-color"]).toBe(theme.detail.tramLine);
		expect(bus?.paint?.["line-color"]).toBe(theme.detail.busLine);
		// the bus width is constant (its start zoom is above the width table's top)
		expect(bus?.paint?.["line-width"]).toBe(1.25);
	});
	it("the train casing is white, wider than the line", () => {
		const casing = layers.find((l) => l.id === "transit-train-casing");
		const line = layers.find((l) => l.id === "transit-train-line");
		expect(casing?.paint?.["line-color"]).toBe(theme.stationDotCasing);
		// zoomInterp builds ["interpolate",["linear"],["zoom"], z0, v0, z1, v1];
		// the casing sits 1.5 px above the line at both stops
		const casingWidth = casing?.paint?.["line-width"] as unknown as number[];
		const lineWidth = line?.paint?.["line-width"] as unknown as number[];
		expect(casingWidth[4] - lineWidth[4]).toBeCloseTo(1.5, 5);
		expect(casingWidth[6] - lineWidth[6]).toBeCloseTo(1.5, 5);
		expect(casingWidth[3]).toBe(11);
		expect(casingWidth[5]).toBe(14);
	});
	it("V/Line is dashed, Metro is not", () => {
		const vline = layers.find((l) => l.id === "transit-train-vline");
		const metro = layers.find((l) => l.id === "transit-train-line");
		expect(vline?.paint?.["line-dasharray"]).toEqual(VLINE_DASH);
		expect(metro?.paint?.["line-dasharray"]).toBeUndefined();
		expect(vline?.filter).toEqual(["==", ["get", "operator"], "V/Line"]);
		expect(metro?.filter).toEqual(["!=", ["get", "operator"], "V/Line"]);
	});
	it("train and tram fade out into the detail band, bus does not", () => {
		const train = layers.find((l) => l.id === "transit-train-line");
		const tram = layers.find((l) => l.id === "transit-tram-line");
		const bus = layers.find((l) => l.id === "transit-bus-line");
		expect(train?.paint?.["line-opacity"]).toBeTypeOf("object");
		expect(tram?.paint?.["line-opacity"]).toBeTypeOf("object");
		expect(bus?.paint?.["line-opacity"]).toBe(0.55);
	});
});

describe("the fixture's line files (§3, §8)", () => {
	it("carry every mode with the contract's properties", () => {
		for (const mode of TRANSIT_MODES) {
			const lines = transit[mode];
			expect(lines).not.toBeNull();
			for (const feature of lines?.features ?? []) {
				expect(typeof feature.properties?.name).toBe("string");
				expect(typeof feature.properties?.colour).toBe("string");
				if (mode === "train")
					expect(["Metro", "V/Line"]).toContain(
						feature.properties?.operator,
					);
			}
		}
		expect(transit.train?.features.length).toBe(30);
		expect(transit.tram?.features.length).toBe(24);
		expect(transit.bus?.features.length).toBe(75);
	});
	it("the train cut-outs carry both operators, so both layers draw", () => {
		const operators = new Set(
			transit.train?.features.map((f) => f.properties?.operator),
		);
		expect(operators).toContain("Metro");
		expect(operators).toContain("V/Line");
	});
});
