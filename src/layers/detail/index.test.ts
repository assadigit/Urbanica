/**
 * The detail layer stack against the committed fixture
 * (orchestrator/CONTRACTS-DETAIL.md §1, §2, §4, §5, §7): the layer ids in
 * the contract's bottom-up order, the §4 road filters run over the fixture
 * tiles' real features, the §5 thresholds on the layers, and the §7 width
 * ordering (the round's road-hierarchy gate is "at zoom 15 a freeway is
 * wider than a street, and a street wider than a lane").
 */
// @ts-expect-error — no type definitions for "node:fs" in this project (theme.test.ts does the same)
import { readFileSync } from "node:fs";
// @ts-expect-error — pbf ships no type definitions either
import Protobuf from "pbf";
import { VectorTile } from "@mapbox/vector-tile";
import { describe, expect, it } from "vitest";
import type { DetailTiles } from "../../map/data";
import { theme } from "../../map/theme";
import {
	DETAIL_MAX_ZOOM,
	DETAIL_MIN_ZOOM,
	DETAIL_TILE_LAYERS,
	DETAIL_TILE_TEMPLATE,
	DETAIL_ZOOMS,
	HEADLINER_KINDS,
	LANE_KIND_DETAILS,
	ROAD_WIDTH,
	detailLayers,
	detailSource,
	detailSourceId,
	landmarkClassOf,
	roadClassOf,
} from "./index";

/** the fixture's detail.json, as the loader would hand it to the style */
const meta = JSON.parse(
	readFileSync("tests/fixtures/detail-tiles/detail.json", "utf8"),
) as {
	bounds: [number, number, number, number];
	minzoom: number;
	maxzoom: number;
	layers: string[];
};

const tiles: DetailTiles = {
	template: DETAIL_TILE_TEMPLATE,
	bounds: meta.bounds,
	minzoom: meta.minzoom,
	maxzoom: meta.maxzoom,
	layers: meta.layers,
};

/** every feature of a tile layer across the fixture's tiles */
const fixtureFeatures = (
	tileLayer: string,
): { properties?: Record<string, unknown> }[] => {
	const features: { properties?: Record<string, unknown> }[] = [];
	for (const path of [
		"14/14788/10053",
		"14/14788/10054",
		"14/14789/10052",
		"14/14789/10053",
		"15/29578/20107",
	]) {
		const buffer = readFileSync(
			`tests/fixtures/detail-tiles/detail/${path}.pbf`,
		);
		const tile = new VectorTile(new Protobuf(buffer));
		const layer = tile.layers[tileLayer];
		if (!layer) continue;
		for (let i = 0; i < layer.length; i++)
			features.push(layer.feature(i));
	}
	return features;
};

describe("the detail source (CONTRACTS-DETAIL §4)", () => {
	it("serves tiles through the protocol at the set's zooms and bounds", () => {
		const source = detailSource(tiles);
		expect(source.type).toBe("vector");
		expect(source.tiles).toEqual([DETAIL_TILE_TEMPLATE]);
		expect(source.minzoom).toBe(14);
		expect(source.maxzoom).toBe(15);
		expect(source.bounds).toEqual([144.8877, -37.9355, 144.9866, -37.7881]);
	});
});

describe("the layer-id list (§4, bottom-up)", () => {
	it("is exactly the contract's order for this source", () => {
		const ids = detailLayers(tiles).map((layer) => layer.id);
		expect(ids).toEqual([
			"detail-park",
			"detail-water",
			"detail-highway-casing",
			"detail-major-casing",
			"detail-minor-casing",
			"detail-highway",
			"detail-major",
			"detail-minor",
			"detail-lane",
			"detail-path",
			"detail-rail",
			"detail-tram-track",
			"detail-road-name-major",
			"detail-road-name-minor",
			"detail-stop-bus",
			"detail-stop-tram",
			"detail-taxi",
			"detail-taxi-label",
			"detail-stop-tram-label",
			"detail-stop-station",
			"transit-station-label",
			"detail-landmark-dot",
			"detail-landmark-label",
		]);
	});
	it("omits a layer whose tile layer the set does not carry", () => {
		expect(
			detailLayers({ ...tiles, layers: ["roads", "water", "landuse"] }).map(
				(l) => l.id,
			),
		).not.toContain("detail-stop-station");
	});
});

describe("the road filters over the fixture tiles (§4)", () => {
	it("classify every fixture road the contract's way", () => {
		const classes = new Map<string, number>();
		for (const feature of fixtureFeatures("roads")) {
			const cls = roadClassOf(feature.properties);
			classes.set(cls, (classes.get(cls) ?? 0) + 1);
		}
		// the CBD tiles carry every class in volume
		expect(classes.get("freeway")).toBeGreaterThan(0);
		expect(classes.get("arterial")).toBeGreaterThan(0);
		expect(classes.get("street")).toBeGreaterThan(0);
		expect(classes.get("lane")).toBeGreaterThan(0);
		expect(classes.get("footpath")).toBeGreaterThan(0);
		expect(classes.get("railway")).toBeGreaterThan(0);
		expect(classes.get("tram track")).toBeGreaterThan(0);
		// kinds outside the contract's enum (the fixture keeps Protomaps'
		// `other` and `ferry`) draw nothing
		expect(classes.get("none")).toBeGreaterThan(0);
	});
	it("make a service road a lane and a residential road a street", () => {
		expect(
			roadClassOf({ kind: "minor_road", kind_detail: "service" }),
		).toBe("lane");
		expect(
			roadClassOf({ kind: "minor_road", kind_detail: "residential" }),
		).toBe("street");
		expect(
			roadClassOf({ kind: "minor_road", kind_detail: "laneway" }),
		).toBe("lane");
		for (const detail of LANE_KIND_DETAILS)
			expect(roadClassOf({ kind: "minor_road", kind_detail: detail })).toBe(
				"lane",
			);
	});
	it("cover the pois the fixture actually carries", () => {
		const kinds = new Set(
			fixtureFeatures("pois").map((f) => f.properties?.kind),
		);
		for (const kind of ["station", "tram_stop", "bus_stop", "taxi"])
			expect(kinds.has(kind)).toBe(true);
	});
});

describe("landmark classes (§2)", () => {
	it("headliners, attraction with min_zoom ≤ 14, civics", () => {
		expect(landmarkClassOf({ kind: "stadium" })).toBe("headliner");
		expect(landmarkClassOf({ kind: "museum" })).toBe("headliner");
		expect(landmarkClassOf({ kind: "attraction", min_zoom: 13 })).toBe(
			"headliner",
		);
		expect(landmarkClassOf({ kind: "attraction", min_zoom: 15 })).toBe("none");
		expect(landmarkClassOf({ kind: "library" })).toBe("civic");
		expect(landmarkClassOf({ kind: "hospital" })).toBe("civic");
		// stations draw through their own stop layers, not as landmarks
		expect(landmarkClassOf({ kind: "station", min_zoom: 11 })).toBe("none");
		expect(landmarkClassOf({ kind: "post_office" })).toBe("none");
	});
	it("the fixture tiles carry headliners and civics", () => {
		const classes = new Map<string, number>();
		for (const feature of fixtureFeatures("pois")) {
			const cls = landmarkClassOf(feature.properties);
			classes.set(cls, (classes.get(cls) ?? 0) + 1);
		}
		expect(classes.get("headliner")).toBeGreaterThan(0);
		expect(classes.get("civic")).toBeGreaterThan(0);
	});
});

describe("zoom thresholds (§5, §2)", () => {
	const minzooms = new Map(
		detailLayers(tiles).map((layer) => [layer.id, layer.minzoom]),
	);
	it("draw scenery from 14, lanes and footpaths from 15, bus stops at 16", () => {
		expect(minzooms.get("detail-park")).toBe(DETAIL_ZOOMS.scenery);
		expect(minzooms.get("detail-water")).toBe(14);
		expect(minzooms.get("detail-highway")).toBe(14);
		expect(minzooms.get("detail-rail")).toBe(14);
		expect(minzooms.get("detail-tram-track")).toBe(14);
		expect(minzooms.get("detail-lane")).toBe(15);
		expect(minzooms.get("detail-path")).toBe(15);
		expect(minzooms.get("detail-stop-bus")).toBe(16);
		expect(minzooms.get("detail-stop-tram")).toBe(15);
		expect(minzooms.get("detail-stop-station")).toBeCloseTo(14.6);
		expect(minzooms.get("detail-taxi")).toBeCloseTo(15.6);
		expect(minzooms.get("detail-road-name-major")).toBe(15);
		expect(minzooms.get("detail-road-name-minor")).toBeCloseTo(15.6);
		expect(minzooms.get("transit-station-label")).toBe(12);
		expect(minzooms.get("detail-stop-tram-label")).toBeCloseTo(15.6);
	});
});

describe("road widths (§7)", () => {
	it("keep the hierarchy ordered at both ends of the zoom range", () => {
		// a freeway is wider than a street, a street wider than a lane (the
		// round's gate), at zoom 14 and at 15.5
		for (const part of ["casing", "line"] as const) {
			const freeway = ROAD_WIDTH.freeway[part];
			const arterial = ROAD_WIDTH.arterial[part];
			const street = ROAD_WIDTH.street[part];
			expect(freeway[1]).toBeGreaterThan(street[1]);
			expect(arterial[1]).toBeGreaterThan(street[1]);
			expect(freeway[0]).toBeGreaterThan(street[0]);
		}

	});
	it("use the contract's colours", () => {
		const layers = new Map(
			detailLayers(tiles).map((l) => [l.id, l as unknown as { paint: Record<string, unknown> }]),
		);
		expect(layers.get("detail-highway-casing")?.paint["line-color"]).toBe(
			theme.detail.freewayCasing,
		);
		expect(layers.get("detail-lane")?.paint["line-color"]).toBe(
			theme.detail.lane,
		);
		expect(layers.get("detail-tram-track")?.paint["line-dasharray"]).toEqual([
			2, 2,
		]);
	});
});

describe("the tile set's facts (§1)", () => {
	it("covers zooms 14 and 15 with the contract's layers", () => {
		expect(DETAIL_MIN_ZOOM).toBe(14);
		expect(DETAIL_MAX_ZOOM).toBe(15);
		expect(DETAIL_TILE_LAYERS).toEqual(["roads", "pois", "water", "landuse"]);
		expect(tiles.layers).toEqual([...DETAIL_TILE_LAYERS]);
	});
});
