/**
 * The detail layers against the contract (orchestrator/CONTRACTS-DETAIL.md
 * §1, §4, §5, §7): the road classification, the draw order, the width
 * hierarchy (the e2e gate: "at zoom 15 a freeway is not wider than a
 * street, or a street not wider than a lane" — proven here on the
 * expressions themselves, in the browser on the rendered pixels) and the
 * zoom thresholds. The property combinations come from the committed
 * fixture tiles (tests/fixtures/detail-tiles — real OpenStreetMap data).
 */
import { describe, expect, it } from "vitest";
import { theme } from "../../map/theme";
import {
	DETAIL_SOURCE_LAYERS,
	LANE_KIND_DETAILS,
	PARK_KINDS,
	detailLandmarkLayers,
	detailLayers,
	detailRoadLayers,
	detailRoadNameLayers,
	detailSource,
	detailSourceId,
	detailStationLabelLayers,
	detailStopLayers,
	detailSurfaceLayers,
	detailTaxiDot,
	detailTaxiLabelLayers,
	detailTramStopLabelLayers,
	footpathFilter,
	highwayFilter,
	arterialFilter,
	laneFilter,
	landmarkClass,
	parkFilter,
	railwayFilter,
	roadClass,
	streetFilter,
	tramTrackFilter,
	waterFilter,
	type RoadClass,
} from "./index";

const layer = (id: string) => {
	const found = detailLayers.find((l) => l.id === id);
	if (!found) throw new Error(`layer ${id} missing from detailLayers`);
	return found;
};

/** The layer as its line form (every road layer is one). */
const lineLayer = (id: string) => {
	const l = layer(id);
	if (l.type !== "line") throw new Error(`${id} is not a line layer`);
	return l;
};

/** The layer's tile source layer ("roads", "pois", …). */
const sourceLayerOf = (id: string): string | undefined =>
	(layer(id) as { "source-layer"?: string })["source-layer"];

/** Evaluates a `["interpolate", ["linear"], ["zoom"], z0, v0, z1, v1]` ramp. */
const rampAt = (expression: unknown, zoom: number): number => {
	const parts = expression as [string, unknown, unknown, number, number, number, number];
	if (parts[0] !== "interpolate") return parts as unknown as number; // a constant
	const [z0, v0, z1, v1] = [parts[3], parts[4], parts[5], parts[6]];
	const t = Math.min(Math.max((zoom - z0) / (z1 - z0), 0), 1);
	return v0 + t * (v1 - v0);
};

describe("the road classification (contract §4)", () => {
	/** Real kind / kind_detail pairs from the fixture tiles. */
	const cases: [string, string | undefined, RoadClass | null][] = [
		// a freeway: kind highway (West Gate Fwy / Monash Fwy)
		["highway", "motorway", "highway"],
		// arterials: kind major_road
		["major_road", "primary", "arterial"],
		["major_road", "trunk", "arterial"],
		["major_road", "secondary", "arterial"],
		["major_road", "tertiary", "arterial"],
		// streets: minor roads outside the lane list
		["minor_road", "residential", "street"],
		["minor_road", "unclassified", "street"],
		["minor_road", "living_street", "street"],
		["minor_road", "pedestrian", "street"],
		["minor_road", undefined, "street"],
		// lanes and alleys: the contract's kind_detail list
		...LANE_KIND_DETAILS.map(
			(detail) => ["minor_road", detail, "lane"] as [string, string, RoadClass],
		),
		// footpaths: kind path, whatever the detail
		["path", "footway", "footpath"],
		["path", "steps", "footpath"],
		["path", "cycleway", "footpath"],
		["path", undefined, "footpath"],
		// railway and tram track
		["rail", "rail", "railway"],
		["rail", "tram", "tram"],
		// nothing else draws (ferries, disused tracks, unknown kinds)
		["rail", "disused", null],
		["other", "ferry", null],
		["ferry", undefined, null],
	];

	it.each(cases)("kind %s / kind_detail %s → %s", (kind, kindDetail, expected) => {
		expect(roadClass(kind, kindDetail)).toBe(expected);
	});

	it("the lane list is exactly the contract's", () => {
		expect(LANE_KIND_DETAILS).toEqual([
			"service",
			"alley",
			"laneway",
			"parking_aisle",
			"driveway",
		]);
	});

	it("the filters are the classification's expression twin", () => {
		// street and lane are complementary on minor_road: every minor road
		// lands in exactly one of the two, never both, never neither
		const kindDetails = [
			...LANE_KIND_DETAILS,
			"residential",
			"unclassified",
			"living_street",
			undefined,
		];
		for (const kindDetail of kindDetails) {
			const street = roadClass("minor_road", kindDetail) === "street";
			const lane = roadClass("minor_road", kindDetail) === "lane";
			expect(street !== lane, `minor_road/${kindDetail}`).toBe(true);
		}
		// the street filter excludes each lane kind_detail explicitly
		const streetFilterText = JSON.stringify(streetFilter);
		for (const detail of LANE_KIND_DETAILS)
			expect(streetFilterText, detail).toContain(`"${detail}"`);
		expect(JSON.stringify(laneFilter)).toContain('"minor_road"');
		expect(JSON.stringify(railwayFilter)).toContain('"rail"');
		expect(JSON.stringify(tramTrackFilter)).toContain('"tram"');
		expect(JSON.stringify(footpathFilter)).toContain('"path"');
		expect(JSON.stringify(highwayFilter)).toContain('"highway"');
		expect(JSON.stringify(arterialFilter)).toContain('"major_road"');
	});
});

describe("draw order and ids (contract §4)", () => {
	it("every layer id is the contract's, bottom-up", () => {
		expect(detailLayers.map((l) => l.id)).toEqual([
			"detail-park",
			"detail-water",
			"detail-highway-casing",
			"detail-highway",
			"detail-major-casing",
			"detail-major",
			"detail-minor-casing",
			"detail-minor",
			"detail-lane",
			"detail-path",
			"detail-rail",
			"detail-tram-track",
			"detail-stop-bus",
			"detail-stop-tram",
			"detail-stop-station",
		]);
	});

	it("every layer draws from the one detail source and its tile source layer", () => {
		for (const l of detailLayers) {
			if (!("source" in l)) continue;
			expect(l.source, l.id).toBe(detailSourceId);
		}
		expect(sourceLayerOf("detail-minor")).toBe(DETAIL_SOURCE_LAYERS.roads);
		expect(sourceLayerOf("detail-park")).toBe(DETAIL_SOURCE_LAYERS.landuse);
		expect(sourceLayerOf("detail-water")).toBe(DETAIL_SOURCE_LAYERS.water);
		expect(sourceLayerOf("detail-stop-station")).toBe(DETAIL_SOURCE_LAYERS.pois);
	});

	it("parks and water sit below the roads in the module's own order", () => {
		const order = detailLayers.map((l) => l.id);
		expect(order.indexOf("detail-park")).toBeLessThan(order.indexOf("detail-water"));
		expect(order.indexOf("detail-water")).toBeLessThan(order.indexOf("detail-highway-casing"));
	});
});

describe("the width hierarchy (contract §7, the e2e gate)", () => {
	const widthAt = (id: string, zoom: number): number =>
		rampAt(lineLayer(id).paint?.["line-width"], zoom);

	it("at zoom 15 the freeway is visibly wider than the street, the street than the lane", () => {
		const freeway = widthAt("detail-highway-casing", 15);
		const street = widthAt("detail-minor-casing", 15);
		const lane = widthAt("detail-lane", 15);
		expect(freeway).toBeGreaterThan(street + 1);
		expect(street).toBeGreaterThan(lane + 0.5);
		// and at 15.5 and 16 as well (the overzoom)
		for (const zoom of [15.5, 16]) {
			expect(widthAt("detail-highway-casing", zoom)).toBeGreaterThan(
				widthAt("detail-minor-casing", zoom),
			);
			expect(widthAt("detail-minor-casing", zoom)).toBeGreaterThan(
				widthAt("detail-lane", zoom),
			);
		}
	});

	it("the arterial sits between the freeway and the street at every zoom", () => {
		for (const zoom of [14, 15, 16]) {
			expect(widthAt("detail-highway-casing", zoom)).toBeGreaterThan(
				widthAt("detail-major-casing", zoom),
			);
			expect(widthAt("detail-major-casing", zoom)).toBeGreaterThan(
				widthAt("detail-minor-casing", zoom),
			);
		}
	});

	it("the contract's width ranges are the ramp endpoints", () => {
		expect(widthAt("detail-highway-casing", 14)).toBe(5);
		expect(widthAt("detail-highway-casing", 16)).toBe(9);
		expect(widthAt("detail-major-casing", 14)).toBe(3);
		expect(widthAt("detail-major-casing", 16)).toBe(6);
		expect(widthAt("detail-minor-casing", 14)).toBe(2);
		expect(widthAt("detail-minor-casing", 16)).toBe(4);
		expect(widthAt("detail-lane", 14)).toBe(1);
		expect(widthAt("detail-lane", 16)).toBe(1.5);
	});

	it("the road lines are white inside their warm casings", () => {
		expect(lineLayer("detail-highway-casing").paint?.["line-color"]).toBe(
			theme.detailFreewayCasing,
		);
		expect(lineLayer("detail-highway").paint?.["line-color"]).toBe("#ffffff");
		expect(lineLayer("detail-major-casing").paint?.["line-color"]).toBe(
			theme.detailArterialCasing,
		);
		expect(lineLayer("detail-minor-casing").paint?.["line-color"]).toBe(
			theme.detailStreetCasing,
		);
		expect(lineLayer("detail-lane").paint?.["line-color"]).toBe(theme.detailLane);
		expect(lineLayer("detail-path").paint?.["line-color"]).toBe(theme.detailFootpath);
		expect(lineLayer("detail-rail").paint?.["line-color"]).toBe(theme.detailRail);
		expect(lineLayer("detail-tram-track").paint?.["line-color"]).toBe(
			theme.detailTramTrack,
		);
	});

	it("the footpath and the tram track are dashed", () => {
		expect(lineLayer("detail-path").paint?.["line-dasharray"]).toEqual([2, 1.5]);
		expect(lineLayer("detail-tram-track").paint?.["line-dasharray"]).toEqual([2, 2]);
	});
});

describe("zoom thresholds (contract §5)", () => {
	const minzoom = (id: string) => layer(id).minzoom;

	it("parks, water, roads, railways and tram tracks from 14", () => {
		for (const id of [
			"detail-park",
			"detail-water",
			"detail-highway-casing",
			"detail-highway",
			"detail-major",
			"detail-minor",
			"detail-rail",
			"detail-tram-track",
		])
			expect(minzoom(id), id).toBe(14);
	});

	it("lanes, alleys and footpaths from 15", () => {
		expect(minzoom("detail-lane")).toBe(15);
		expect(minzoom("detail-path")).toBe(15);
	});

	it("station dots 14.6, tram stops 15, bus stops 16", () => {
		expect(minzoom("detail-stop-station")).toBe(14.6);
		expect(minzoom("detail-stop-tram")).toBe(15);
		expect(minzoom("detail-stop-bus")).toBe(16);
	});

	it("the station dot keeps its white ring and grows with zoom", () => {
		const station = layer("detail-stop-station");
		if (station.type !== "circle") throw new Error("not a circle");
		expect(station.paint?.["circle-color"]).toBe(theme.stationDot);
		expect(station.paint?.["circle-stroke-color"]).toBe(theme.stationDotCasing);
		expect(rampAt(station.paint?.["circle-stroke-width"], 16)).toBeGreaterThan(
			rampAt(station.paint?.["circle-stroke-width"], 14.6),
		);
	});

	it("tram stops are PTV green, bus stops PTV orange", () => {
		const tram = layer("detail-stop-tram");
		const bus = layer("detail-stop-bus");
		if (tram.type !== "circle" || bus.type !== "circle") throw new Error("not circles");
		expect(tram.paint?.["circle-color"]).toBe(theme.detailTramStop);
		expect(bus.paint?.["circle-color"]).toBe(theme.detailBusStop);
	});
});

describe("the source (contract §1, §4)", () => {
	it("addresses the tiles through the urbanica-tiles protocol, bounded", () => {
		const source = detailSource({
			bounds: [144.8877, -37.9355, 144.9866, -37.7881],
			minzoom: 14,
			maxzoom: 15,
		});
		expect(source.type).toBe("vector");
		if (source.type !== "vector") return;
		expect(source.tiles).toEqual(["urbanica-tiles://{z}/{x}/{y}"]);
		expect(source.bounds).toEqual([144.8877, -37.9355, 144.9866, -37.7881]);
		expect(source.minzoom).toBe(14);
		// maxzoom 15: zoom 16 overzooms the zoom-15 tiles
		expect(source.maxzoom).toBe(15);
	});

	it("small parks are one step lighter than the Vicmap park green", () => {
		const park = layer("detail-park");
		if (park.type !== "fill") throw new Error("not a fill");
		expect(park.paint?.["fill-color"]).toBe(theme.detailPark);
		// lighter: closer to white on every channel than theme.park
		const parse = (hex: string): [number, number, number] => [
			Number.parseInt(hex.slice(1, 3), 16),
			Number.parseInt(hex.slice(3, 5), 16),
			Number.parseInt(hex.slice(5, 7), 16),
		];
		const [r, g, b] = parse(theme.detailPark);
		const [vr, vg, vb] = parse(theme.park);
		expect(r).toBeGreaterThan(vr);
		expect(g).toBeGreaterThan(vg);
		expect(b).toBeGreaterThan(vb);
	});

	it("the park filter admits exactly the contract's landuse kinds", () => {
		const filter = JSON.stringify(parkFilter);
		for (const kind of PARK_KINDS) expect(filter, kind).toContain(`"${kind}"`);
		expect(filter).not.toContain('"kind_detail"');
	});

	it("water fills are areal only", () => {
		const filter = JSON.stringify(waterFilter);
		expect(filter).toContain('"Polygon"');
		expect(filter).toContain('"MultiPolygon"');
		expect(filter).not.toContain('"LineString"');
	});
});

describe("the module's layer groups", () => {
	it("surface, roads and stops partition the layers", () => {
		expect(detailSurfaceLayers.map((l) => l.id)).toEqual([
			"detail-park",
			"detail-water",
		]);
		expect(detailRoadLayers).toHaveLength(10);
		expect(detailStopLayers.map((l) => l.id)).toEqual([
			"detail-stop-bus",
			"detail-stop-tram",
			"detail-stop-station",
		]);
		expect(
			detailSurfaceLayers.length + detailRoadLayers.length + detailStopLayers.length,
		).toBe(detailLayers.length);
	});
});

/* ---- Session 2: the native labels, taxi and landmarks ----------------- */

describe("the native labels (CONTRACTS-DETAIL §4, §5)", () => {
	it("road names: majors at 15, minors at 15.6, along the line", () => {
		const major = detailRoadNameLayers.find(
			(l) => l.id === "detail-road-name-major",
		);
		const minor = detailRoadNameLayers.find(
			(l) => l.id === "detail-road-name-minor",
		);
		expect(major?.minzoom).toBe(15);
		expect(minor?.minzoom).toBe(15.6);
		for (const layer of detailRoadNameLayers) {
			if (layer.type !== "symbol") throw new Error("not a symbol");
			expect(layer.layout?.["symbol-placement"]).toBe("line");
			// the browser's fonts: the project stack, no glyphs URL anywhere
			expect(JSON.stringify(layer.layout?.["text-font"])).toContain("Inter");
			expect(JSON.stringify(layer.layout?.["text-font"])).toContain(
				"sans-serif",
			);
		}
		// a freeway with only a ref still labels (coalesce name → ref)
		expect(JSON.stringify(detailRoadNameLayers[0].layout)).toContain(
			"coalesce",
		);
	});

	it("station labels are 12 px bold from zoom 15, min_zoom ≤ 13 from 12", () => {
		const label = detailStationLabelLayers[0];
		expect(label.id).toBe("transit-station-label");
		expect(label.minzoom).toBe(12);
		expect(label.layout?.["text-size"]).toBe(12);
		// the bold stack leads with "Inter bold" (the local rasterizer sniffs it)
		expect((label.layout?.["text-font"] as string[] | undefined)?.[0]).toBe(
			"Inter bold",
		);
		const opacity = JSON.stringify(label.paint?.["text-opacity"]);
		expect(opacity).toContain("12");
		expect(opacity).toContain("13");
		expect(opacity).toContain("15");
	});

	it("tram-stop names from 15.6 at 10.5 px", () => {
		const label = detailTramStopLabelLayers[0];
		expect(label.id).toBe("detail-stop-tram-label");
		expect(label.minzoom).toBe(15.6);
		expect(label.layout?.["text-size"]).toBe(10.5);
	});

	it("taxi ranks: the dot and the label from 15.6, yellow with a dark outline", () => {
		expect(detailTaxiDot.id).toBe("detail-taxi");
		expect(detailTaxiDot.minzoom).toBe(15.6);
		expect(detailTaxiDot.paint?.["circle-color"]).toBe("#f2b705");
		expect(detailTaxiDot.paint?.["circle-stroke-color"]).toBe("#6b5410");
		expect(detailTaxiLabelLayers[0].id).toBe("detail-taxi-label");
		expect(detailTaxiLabelLayers[0].minzoom).toBe(15.6);
	});
});

describe("landmarks (CONTRACTS-DETAIL §2)", () => {
	it("headliner, attraction with min_zoom ≤ 14, civic, none", () => {
		expect(landmarkClass({ kind: "stadium" })).toBe("headliner");
		expect(landmarkClass({ kind: "museum" })).toBe("headliner");
		expect(landmarkClass({ kind: "attraction", min_zoom: 13 })).toBe(
			"headliner",
		);
		expect(landmarkClass({ kind: "attraction", min_zoom: 15 })).toBe("none");
		expect(landmarkClass({ kind: "library" })).toBe("civic");
		expect(landmarkClass({ kind: "hospital" })).toBe("civic");
		expect(landmarkClass({ kind: "station", min_zoom: 11 })).toBe("none");
		expect(landmarkClass({ kind: "post_office" })).toBe("none");
	});
	it("the dot steps the class thresholds, the label one zoom later", () => {
		const dot = detailLandmarkLayers.find((l) => l.id === "detail-landmark-dot");
		const label = detailLandmarkLayers.find(
			(l) => l.id === "detail-landmark-label",
		);
		expect(dot?.minzoom).toBe(14.6);
		expect(label?.minzoom).toBe(15);
		const dotOpacity = JSON.stringify(
			(dot as unknown as { paint: Record<string, unknown> }).paint[
				"circle-opacity"
			],
		);
		const labelOpacity = JSON.stringify(
			(label as unknown as { paint: Record<string, unknown> }).paint[
				"text-opacity"
			],
		);
		expect(dotOpacity).toContain("14.6");
		expect(labelOpacity).toContain("15,"); // the headliner label step
		for (const text of [dotOpacity, labelOpacity]) {
			expect(text).toContain("15.6");
			expect(text).toContain("headliner");
			expect(text).toContain("civic");
		}
	});
});
