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
	CIVIC_LANDMARK_KINDS,
	DETAIL_SOURCE_LAYERS,
	HEADLINER_LANDMARK_KINDS,
	LANE_KIND_DETAILS,
	PARK_KINDS,
	detailFacilityLayers,
	detailLayers,
	detailRoadLayers,
	detailRoadNameLayers,
	detailSource,
	detailSourceId,
	detailStopLayers,
	detailSurfaceLayers,
	footpathFilter,
	highwayFilter,
	arterialFilter,
	laneFilter,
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

/** The layer as its symbol form (every label layer is one). */
const symbolLayer = (id: string) => {
	const l = layer(id);
	if (l.type !== "symbol") throw new Error(`${id} is not a symbol layer`);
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
		// the module's own bundle (the transit lines and the metro perimeter
		// slot between the road names and the stops in buildStyle — see
		// src/map/style.ts and its layer-order test)
		expect(detailLayers.map((l) => l.id)).toEqual([
			"detail-park",
			"detail-beach",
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
			// the REQUEST-1 port's facility dots (Round 4): after the stops,
			// above the shopping and services pairs in the style's order
			"detail-bbq-dot",
			"detail-outdoor-gym-dot",
			"detail-bicycle-repair-dot",
			"detail-picnic-site-dot",
		]);
	});

	it("every layer draws from the one detail source and its tile source layer", () => {
		for (const l of detailLayers) {
			if (!("source" in l)) continue;
			expect(l.source, l.id).toBe(detailSourceId);
		}
		expect(sourceLayerOf("detail-minor")).toBe(DETAIL_SOURCE_LAYERS.roads);
		expect(sourceLayerOf("detail-park")).toBe(DETAIL_SOURCE_LAYERS.landuse);
		expect(sourceLayerOf("detail-beach")).toBe(DETAIL_SOURCE_LAYERS.landuse);
		expect(sourceLayerOf("detail-water")).toBe(DETAIL_SOURCE_LAYERS.water);
		expect(sourceLayerOf("detail-stop-station")).toBe(DETAIL_SOURCE_LAYERS.pois);
		expect(sourceLayerOf("detail-bbq-dot")).toBe(DETAIL_SOURCE_LAYERS.pois);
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

	it("taxi ranks, tram-stop names, minor road names and civic landmarks from 15.6", () => {
		for (const id of [
			"detail-taxi",
			"detail-taxi-label",
			"detail-stop-tram-label",
			"detail-road-name-minor",
		])
			expect(minzoom(id), id).toBe(15.6);
		// the landmark layers open at the headliner threshold; the civic
		// half waits inside the filter (a minzoom cannot be per-feature)
		expect(minzoom("detail-landmark-dot")).toBe(14.6);
		expect(minzoom("detail-landmark-label")).toBe(15);
	});

	it("arterial road names from 15, station labels from 12 (the network view)", () => {
		expect(minzoom("detail-road-name-major")).toBe(15);
		expect(minzoom("transit-station-label")).toBe(12);
	});

	it("the station label's filter holds both rules: min_zoom ≤ 13 always, every station from 15", () => {
		const filter = JSON.stringify(symbolLayer("transit-station-label").filter);
		expect(filter).toContain('["<=",["get","min_zoom"],13]');
		expect(filter).toContain('[">=",["zoom"],15]');
	});

	it("road names run along the lines with the browser's font stack", () => {
		for (const id of ["detail-road-name-major", "detail-road-name-minor"]) {
			const found = layer(id);
			if (found.type !== "symbol") throw new Error(`${id} not a symbol`);
			expect(found.layout?.["symbol-placement"], id).toBe("line");
			expect(found.layout?.["text-field"], id).toEqual(["get", "name"]);
			expect(found.layout?.["text-font"], id).toEqual([
				"-apple-system",
				"BlinkMacSystemFont",
				"Inter",
				"sans-serif",
			]);
			// a white halo keeps the name readable over the road colours
			expect(found.paint?.["text-halo-color"], id).toBe("#ffffff");
		}
		const major = layer("detail-road-name-major");
		if (major.type !== "symbol") throw new Error("not a symbol");
		expect(major.layout?.["text-size"]).toBe(11);
		expect(major.paint?.["text-color"]).toBe(theme.detailRoadNameMajor);
		const minor = layer("detail-road-name-minor");
		if (minor.type !== "symbol") throw new Error("not a symbol");
		expect(minor.layout?.["text-size"]).toBe(10);
		expect(minor.paint?.["text-color"]).toBe(theme.detailRoadNameMinor);
	});

	it("the station label is bold: the weight marker rides the font stack", () => {
		const station = layer("transit-station-label");
		if (station.type !== "symbol") throw new Error("not a symbol");
		expect(station.layout?.["text-font"]).toEqual([
			"bold -apple-system",
			"BlinkMacSystemFont",
			"Inter",
			"sans-serif",
		]);
		expect(station.layout?.["text-size"]).toBe(12);
		expect(station.paint?.["text-color"]).toBe(theme.stationDot);
	});

	it("the taxi rank is the contract's yellow dot with a dark outline", () => {
		const taxi = layer("detail-taxi");
		if (taxi.type !== "circle") throw new Error("not a circle");
		expect(taxi.paint?.["circle-color"]).toBe(theme.detailTaxi);
		expect(taxi.paint?.["circle-stroke-color"]).toBe(theme.detailTaxiOutline);
		expect(taxi.paint?.["circle-radius"]).toBe(2);
	});

	it("the landmark filter splits headliners (14.6) from civic kinds (15.6)", () => {
		const dotFilter = JSON.stringify(
			(layer("detail-landmark-dot") as { filter?: unknown }).filter,
		);
		for (const kind of HEADLINER_LANDMARK_KINDS)
			expect(dotFilter, kind).toContain(kind);
		for (const kind of CIVIC_LANDMARK_KINDS) expect(dotFilter, kind).toContain(kind);
		// the civic branch carries its own zoom gate, the label its own
		expect(dotFilter).toContain('[">=",["zoom"],15.6]');
		// an attraction joins the headliners only with min_zoom ≤ 14
		expect(dotFilter).toContain("attraction");
		expect(dotFilter).toContain('["<=",["get","min_zoom"],14]');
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
	it("surface, roads, road names and stops partition the layers", () => {
		expect(detailSurfaceLayers.map((l) => l.id)).toEqual([
			"detail-park",
			"detail-beach",
			"detail-water",
		]);
		expect(detailRoadLayers).toHaveLength(10);
		expect(detailRoadNameLayers.map((l) => l.id)).toEqual([
			"detail-road-name-major",
			"detail-road-name-minor",
		]);
		expect(detailStopLayers.map((l) => l.id)).toEqual([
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
		expect(
			detailSurfaceLayers.length +
				detailRoadLayers.length +
				detailRoadNameLayers.length +
				detailStopLayers.length +
				/* the REQUEST-1 port's facility dots (Round 4) complete the
				   partition */
				detailFacilityLayers.length,
		).toBe(detailLayers.length);
	});
});

describe("the REQUEST-1 port's facility dots and beach fill (Round 4, owner ruling 31 December 2026)", () => {
	it("the facility dots read the tile pois kinds, each from zoom 15 with its own colour", () => {
		/* a below-threshold absence is unit-checked here on the built spec:
		   queryRenderedFeatures does not filter by a layer's minzoom, so the
		   e2e gates cannot express it (the encoded lesson of the label pass) */
		const expectations: [string, string, string][] = [
			["detail-bbq-dot", "bbq", theme.detailFacilityBbq],
			["detail-outdoor-gym-dot", "fitness_station", theme.detailFacilityOutdoorGym],
			["detail-bicycle-repair-dot", "bicycle_repair_station", theme.detailFacilityBicycleRepair],
			["detail-picnic-site-dot", "picnic_site", theme.detailFacilityPicnic],
		];
		for (const [id, kind, colour] of expectations) {
			const layer = detailFacilityLayers.find((l) => l.id === id);
			if (layer?.type !== "circle") throw new Error(`${id} missing or not a circle`);
			expect(layer.minzoom, `${id} draws from zoom 15`).toBe(15);
			expect(layer["source-layer"], `${id} reads the pois layer`).toBe(DETAIL_SOURCE_LAYERS.pois);
			expect(JSON.stringify(layer.filter), `${id} filters its kind`).toContain(`"${kind}"`);
			expect(layer.paint?.["circle-color"], `${id} colour`).toBe(colour);
		}
	});

	it("the beach fill reads the landuse layer's beach kind, from zoom 14 in the parks group's sand tone", () => {
		const beach = detailSurfaceLayers.find((l) => l.id === "detail-beach");
		if (beach?.type !== "fill") throw new Error("detail-beach missing or not a fill");
		expect(beach.minzoom).toBe(14);
		expect(beach["source-layer"]).toBe(DETAIL_SOURCE_LAYERS.landuse);
		expect(JSON.stringify(beach.filter)).toContain('"beach"');
		expect(beach.paint?.["fill-color"]).toBe(theme.detailBeach);
	});
});
