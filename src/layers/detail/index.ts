/**
 * Detail layers (orchestrator/CONTRACTS-DETAIL.md §4): the road hierarchy,
 * water and small parks of the zoom 14–15 detail tile set, drawn through
 * the `detail` vector source over the unchanged base map. Layer ids, draw
 * order, filters, zoom thresholds, colours and widths are the contract's;
 * the thresholds are Agent B's to calibrate (contract §5) — see
 * docs/progress/B-MAP-LAYERS.md for the calibration record.
 *
 * The tile set (contract §1) carries four source layers — `roads`, `pois`,
 * `water`, `landuse` — with `kind` / `kind_detail` properties. The road
 * hierarchy is a classification of those two properties:
 *
 *   freeway    kind highway
 *   arterial   kind major_road
 *   street     kind minor_road, kind_detail outside the lane list
 *   lane       kind minor_road, kind_detail in the lane list
 *   footpath   kind path
 *   railway    kind rail, kind_detail rail
 *   tram track kind rail, kind_detail tram
 *
 * Anything else in `roads` (ferries, disused tracks, …) draws nothing.
 * The names (road, stop, landmark, shopping labels) are native MapLibre
 * symbol layers with the browser's fonts — the style has no `glyphs` URL
 * — and arrive with Session 2 of the round.
 */
import type {
	FilterSpecification,
	LayerSpecification,
	VectorSourceSpecification,
} from "maplibre-gl";
import type { DetailTiles } from "../../map/data";
import { URBANICA_TILES_TEMPLATE } from "../../map/tileProtocol";
import { theme } from "../../map/theme";

/** The one vector source every layer below draws from (contract §4). */
export const detailSourceId = "detail" as const;

/** The source: bounded by detail.json so no tile is fetched outside the set. */
export const detailSource = (
	tiles: DetailTiles,
): VectorSourceSpecification => ({
	type: "vector",
	tiles: [URBANICA_TILES_TEMPLATE],
	bounds: tiles.bounds,
	minzoom: tiles.minzoom,
	// zoom 16 is the overzoom of the zoom-15 tiles (spec §1)
	maxzoom: tiles.maxzoom,
});

/** Tile source layers (contract §1): nothing else is written to the tiles. */
export const DETAIL_SOURCE_LAYERS = {
	roads: "roads",
	pois: "pois",
	water: "water",
	landuse: "landuse",
} as const;

/**
 * Zoom thresholds (contract §5, Agent B calibrates). Fractional values are
 * deliberate: MapLibre interpolates layer opacity across the minzoom edge,
 * so a stop appearing at 14.6 fades in through 14.6–15.6 rather than
 * popping in at the integer step.
 */
export const DETAIL_ZOOMS = {
	/** parks, water, roads, railways, tram tracks */
	base: 14,
	/** station dots (headliner treatment, contract §2) */
	station: 14.6,
	/** lanes and alleys, footpaths, tram-stop dots */
	lane: 15,
	footpath: 15,
	tramStop: 15,
	/** bus-stop dots */
	busStop: 16,
} as const;

/* ------------------------------------------------------------------ *
 * Road classification (contract §4) — one place, used by both the    *
 * layer filters and the tests, so the two cannot drift apart.        *
 * ------------------------------------------------------------------ */

/** `kind_detail` values that make a minor road a lane or alley. */
export const LANE_KIND_DETAILS = [
	"service",
	"alley",
	"laneway",
	"parking_aisle",
	"driveway",
] as const;

/** `landuse` kinds that draw as small parks (contract §1). */
export const PARK_KINDS = [
	"park",
	"garden",
	"playground",
	"nature_reserve",
	"zoo",
] as const;

export type RoadClass =
	| "highway"
	| "arterial"
	| "street"
	| "lane"
	| "footpath"
	| "railway"
	| "tram";

/**
 * The pure classification behind the layer filters. `null` (draw nothing)
 * for every combination outside the contract — ferries, disused tracks,
 * unknown kinds. The filters below are its expression-form twin.
 */
export const roadClass = (
	kind: unknown,
	kindDetail: unknown,
): RoadClass | null => {
	if (kind === "highway") return "highway";
	if (kind === "major_road") return "arterial";
	if (kind === "minor_road") {
		const lane = (LANE_KIND_DETAILS as readonly string[]).includes(
			kindDetail as string,
		);
		return lane ? "lane" : "street";
	}
	if (kind === "path") return "footpath";
	if (kind === "rail") {
		if (kindDetail === "rail") return "railway";
		if (kindDetail === "tram") return "tram";
	}
	return null;
};

/** `["==", ["get", prop], value]` — the common comparison shape. */
const is = (prop: string, value: string): FilterSpecification =>
	["==", ["get", prop], value] as unknown as FilterSpecification;

/** A minor road whose kind_detail is one of the lane list (or not). */
const laneKindDetail = [
	"match",
	["get", "kind_detail"],
	[...LANE_KIND_DETAILS],
	true,
	false,
] as unknown as FilterSpecification;

export const highwayFilter = is("kind", "highway");
export const arterialFilter = is("kind", "major_road");
export const streetFilter = [
	"all",
	is("kind", "minor_road"),
	["!", laneKindDetail],
] as unknown as FilterSpecification;
export const laneFilter = [
	"all",
	is("kind", "minor_road"),
	laneKindDetail,
] as unknown as FilterSpecification;
export const footpathFilter = is("kind", "path");
export const railwayFilter = [
	"all",
	is("kind", "rail"),
	is("kind_detail", "rail"),
] as unknown as FilterSpecification;
export const tramTrackFilter = [
	"all",
	is("kind", "rail"),
	is("kind_detail", "tram"),
] as unknown as FilterSpecification;

/** The landuse kinds that draw a park fill (contract §1). */
export const parkFilter = [
	"match",
	["get", "kind"],
	[...PARK_KINDS],
	true,
	false,
] as unknown as FilterSpecification;

/** Water fills: areal water only — rivers-as-lines stay with Vicmap water. */
export const waterFilter = [
	"match",
	["geometry-type"],
	["Polygon", "MultiPolygon"],
	true,
	false,
] as unknown as FilterSpecification;

/* ------------------------------------------------------------------ *
 * Width ramps (contract §7 gives a range per class; the ramps below  *
 * interpolate zoom 14 → 16 across exactly those ranges)             *
 * ------------------------------------------------------------------ */

/** `["interpolate", ["linear"], ["zoom"], z0, v0, z1, v1]` as data. */
const ramp = (z0: number, v0: number, z1: number, v1: number) =>
	["interpolate", ["linear"], ["zoom"], z0, v0, z1, v1] as unknown;

/** The contract's width ranges, bottom-up in the draw order. */
export const ROAD_WIDTHS = {
	highwayCasing: ramp(DETAIL_ZOOMS.base, 5, 16, 9),
	highway: ramp(DETAIL_ZOOMS.base, 3.5, 16, 6.5),
	arterialCasing: ramp(DETAIL_ZOOMS.base, 3, 16, 6),
	arterial: ramp(DETAIL_ZOOMS.base, 2, 16, 4),
	streetCasing: ramp(DETAIL_ZOOMS.base, 2, 16, 4),
	street: ramp(DETAIL_ZOOMS.base, 1.2, 16, 2.4),
	lane: ramp(DETAIL_ZOOMS.lane, 1, 16, 1.5),
	footpath: 1,
	rail: ramp(DETAIL_ZOOMS.base, 1.5, 16, 2.5),
	tram: 1.5,
} as const;

/** Shared line layout: casings and lines are round, dashes are butt. */
const roundLine = {
	layout: { "line-cap": "round", "line-join": "round" },
} as const;
const buttLine = { layout: { "line-cap": "butt", "line-join": "round" } } as const;

/** A casing + line pair for one road class, bottom-up in the contract's order. */
const roadPair = (
	id: "highway" | "major" | "minor",
	filter: FilterSpecification,
	casingColour: string,
	lineColour: string,
	casingWidth: unknown,
	lineWidth: unknown,
): LayerSpecification[] => [
	{
		id: `detail-${id}-casing`,
		type: "line",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter,
		minzoom: DETAIL_ZOOMS.base,
		...roundLine,
		paint: {
			"line-color": casingColour,
			"line-width": casingWidth as number,
		},
	},
	{
		id: `detail-${id}`,
		type: "line",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter,
		minzoom: DETAIL_ZOOMS.base,
		...roundLine,
		paint: {
			"line-color": lineColour,
			"line-width": lineWidth as number,
		},
	},
];

/**
 * Parks and water from the tiles, drawn under the Vicmap scenery (the
 * Vicmap polygons stay authoritative; the detail set adds the small
 * features Vicmap does not carry). `detail-water` is a base layer, not an
 * overlay (contract §9); `detail-park` is the `parks` overlay group.
 */
export const detailSurfaceLayers: LayerSpecification[] = [
	{
		id: "detail-park",
		type: "fill",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.landuse,
		filter: parkFilter,
		minzoom: DETAIL_ZOOMS.base,
		paint: { "fill-color": theme.detailPark },
	},
	{
		id: "detail-water",
		type: "fill",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.water,
		filter: waterFilter,
		minzoom: DETAIL_ZOOMS.base,
		paint: { "fill-color": theme.water },
	},
];

/**
 * The road hierarchy where `streets-casing` / `streets-line` were: above
 * the precincts and the central-city layers, below the transit lines
 * (contract §4). Freeway casing #d9d4c9 / line #ffffff, arterial
 * #dedad2 / #ffffff, street #e3e1dc / #ffffff, lane #e8e6e2, footpath
 * #d8d6d2 dashed, railway #9a968f, tram track #c47a5a with a white dash
 * (the gaps show the white street line beneath).
 */
export const detailRoadLayers: LayerSpecification[] = [
	...roadPair(
		"highway",
		highwayFilter,
		theme.detailFreewayCasing,
		theme.detailRoadLine,
		ROAD_WIDTHS.highwayCasing,
		ROAD_WIDTHS.highway,
	),
	...roadPair(
		"major",
		arterialFilter,
		theme.detailArterialCasing,
		theme.detailRoadLine,
		ROAD_WIDTHS.arterialCasing,
		ROAD_WIDTHS.arterial,
	),
	...roadPair(
		"minor",
		streetFilter,
		theme.detailStreetCasing,
		theme.detailRoadLine,
		ROAD_WIDTHS.streetCasing,
		ROAD_WIDTHS.street,
	),
	{
		id: "detail-lane",
		type: "line",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter: laneFilter,
		minzoom: DETAIL_ZOOMS.lane,
		...buttLine,
		paint: {
			"line-color": theme.detailLane,
			"line-width": ROAD_WIDTHS.lane as number,
		},
	},
	{
		id: "detail-path",
		type: "line",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter: footpathFilter,
		minzoom: DETAIL_ZOOMS.footpath,
		...buttLine,
		paint: {
			"line-color": theme.detailFootpath,
			"line-width": ROAD_WIDTHS.footpath,
			"line-dasharray": [2, 1.5],
		},
	},
	{
		id: "detail-rail",
		type: "line",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter: railwayFilter,
		minzoom: DETAIL_ZOOMS.base,
		...roundLine,
		paint: {
			"line-color": theme.detailRail,
			"line-width": ROAD_WIDTHS.rail as number,
		},
	},
	{
		id: "detail-tram-track",
		type: "line",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter: tramTrackFilter,
		minzoom: DETAIL_ZOOMS.base,
		...buttLine,
		paint: {
			"line-color": theme.detailTramTrack,
			"line-width": ROAD_WIDTHS.tram,
			"line-dasharray": [2, 2],
		},
	},
];

/* ------------------------------------------------------------------ *
 * Stop dots (contract §2, §7): stations headliner-dark with a white  *
 * ring, tram stops green, bus stops orange — each at its zoom.       *
 * Labels are Session 2 (native symbols, the browser's fonts).        *
 * ------------------------------------------------------------------ */

/** kind filters for the pois source layer. */
export const stationFilter = is("kind", "station");
export const tramStopFilter = is("kind", "tram_stop");
export const busStopFilter = is("kind", "bus_stop");

/** The station dot grows a little with zoom, like the road widths do. */
const stationRadius = ramp(DETAIL_ZOOMS.station, 2.5, 16, 3.5);
const stationRing = ramp(DETAIL_ZOOMS.station, 1.5, 16, 2);

export const detailStopLayers: LayerSpecification[] = [
	{
		id: "detail-stop-bus",
		type: "circle",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: busStopFilter,
		minzoom: DETAIL_ZOOMS.busStop,
		paint: {
			"circle-color": theme.detailBusStop,
			"circle-radius": 1,
		},
	},
	{
		id: "detail-stop-tram",
		type: "circle",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: tramStopFilter,
		minzoom: DETAIL_ZOOMS.tramStop,
		paint: {
			"circle-color": theme.detailTramStop,
			"circle-radius": 1.5,
		},
	},
	{
		id: "detail-stop-station",
		type: "circle",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: stationFilter,
		minzoom: DETAIL_ZOOMS.station,
		paint: {
			"circle-color": theme.stationDot,
			"circle-stroke-color": theme.stationDotCasing,
			"circle-stroke-width": stationRing as number,
			"circle-radius": stationRadius as number,
		},
	},
];

/**
 * Every detail layer, bottom-up in the contract §4 order (transit line
 * layers slot between `detail-tram-track` and the stops — see
 * src/layers/transit — and the Session 2 label layers after them).
 */
export const detailLayers: LayerSpecification[] = [
	...detailSurfaceLayers,
	...detailRoadLayers,
	...detailStopLayers,
];

/* ------------------------------------------------------------------ *
 * Session 2: native labels, taxi ranks, landmarks (contract §4 ids,   *
 * §2 thresholds, §7 colours). Native MapLibre symbol layers draw     *
 * text with the browser's fonts: the style carries no `glyphs` URL,  *
 * so every glyph rasterizes locally (maplibre-gl glyph_manager) —     *
 * verified in the browser against the fixture; see the session       *
 * report in docs/progress/B-MAP-LAYERS.md. The DOM street and        *
 * station labels are retired by this session (their components no    *
 * longer mount in MapCanvas).                                        *
 * ------------------------------------------------------------------ */

import type {
	CircleLayerSpecification,
	SymbolLayerSpecification,
} from "maplibre-gl";

/** The label font stack (CONTRACTS-DETAIL §7): the project stack. */
export const LABEL_FONT = [
	"-apple-system",
	"BlinkMacSystemFont",
	"Inter",
	"sans-serif",
] as const;
/**
 * The bold face (station labels, 12 px bold): maplibre's local
 * rasterizer sniffs the weight out of the FIRST family name, so the list
 * leads with "Inter bold"; a browser without Inter falls through to
 * -apple-system/sans-serif at the sniffed weight, still bold.
 */
export const LABEL_FONT_BOLD = [
	"Inter bold",
	"-apple-system",
	"BlinkMacSystemFont",
	"Inter",
	"sans-serif",
] as const;

/* ---- road names, along the line (§5: majors 15.0, minors 15.6) ------ */

/** A road's name: `name`, else its `ref` (freeways carry a ref). */
const roadNameField = ["coalesce", ["get", "name"], ["get", "ref"]] as unknown;

export const detailRoadNameLayers: SymbolLayerSpecification[] = [
	{
		id: "detail-road-name-major",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter: [
			"all",
			highwayFilter,
			["any", ["has", "name"], ["has", "ref"]],
		] as unknown as FilterSpecification,
		minzoom: 15,
		layout: {
			"symbol-placement": "line",
			"text-field": roadNameField as never,
			"text-font": [...LABEL_FONT],
			"text-size": 11,
			"symbol-spacing": 240,
		},
		paint: {
			"text-color": "#7a7a78",
			"text-halo-color": "#ffffff",
			"text-halo-width": 1.5,
		},
	},
	{
		id: "detail-road-name-major-arterial",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter: [
			"all",
			arterialFilter,
			["any", ["has", "name"], ["has", "ref"]],
		] as unknown as FilterSpecification,
		minzoom: 15,
		layout: {
			"symbol-placement": "line",
			"text-field": roadNameField as never,
			"text-font": [...LABEL_FONT],
			"text-size": 11,
			"symbol-spacing": 240,
		},
		paint: {
			"text-color": "#7a7a78",
			"text-halo-color": "#ffffff",
			"text-halo-width": 1.5,
		},
	},
	{
		id: "detail-road-name-minor",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter: [
			"all",
			streetFilter,
			["has", "name"],
		] as unknown as FilterSpecification,
		minzoom: 15.6,
		layout: {
			"symbol-placement": "line",
			"text-field": ["get", "name"] as never,
			"text-font": [...LABEL_FONT],
			"text-size": 10,
			"symbol-spacing": 240,
		},
		paint: {
			"text-color": "#8b8b89",
			"text-halo-color": "#ffffff",
			"text-halo-width": 1.5,
		},
	},
];

/* ---- stops' and taxi names (§2) -------------------------------------- */

/** `kind = taxi` (the taxi-rank dot filter of §2). */
export const taxiFilter = [
	"==",
	["get", "kind"],
	"taxi",
] as unknown as FilterSpecification;

/**
 * Station labels: 12 px bold, from zoom 15 for every station; on the
 * network view (§2) the stations with `min_zoom` ≤ 13 label from zoom 12.
 * The tile source only serves zooms 14–15, so the tile-backed label
 * starts drawing when tiles first arrive and the zoom-12 half of the rule
 * waits for a network-view station data source (REQUEST B-4).
 */
export const detailStationLabelLayers: SymbolLayerSpecification[] = [
	{
		id: "transit-station-label",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: [
			"all",
			stationFilter,
			["has", "name"],
		] as unknown as FilterSpecification,
		minzoom: 12,
		layout: {
			"text-field": ["get", "name"] as never,
			"text-font": [...LABEL_FONT_BOLD],
			"text-size": 12,
			"text-anchor": "top",
			"text-offset": [0, 0.6],
		},
		paint: {
			"text-color": "#1d1d1f",
			"text-halo-color": "#ffffff",
			"text-halo-width": 1.5,
			"text-opacity": [
				"step",
				["zoom"],
				0,
				12,
				["case", ["<=", ["get", "min_zoom"], 13], 1, 0],
				15,
				1,
			] as never,
		},
	},
];

/** Tram-stop names: 10.5 px from zoom 15.6 (§2). */
export const detailTramStopLabelLayers: SymbolLayerSpecification[] = [
	{
		id: "detail-stop-tram-label",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: [
			"all",
			tramStopFilter,
			["has", "name"],
		] as unknown as FilterSpecification,
		minzoom: 15.6,
		layout: {
			"text-field": ["get", "name"] as never,
			"text-font": [...LABEL_FONT],
			"text-size": 10.5,
			"text-anchor": "top",
			"text-offset": [0, 0.6],
		},
		paint: {
			"text-color": "#0d4a33",
			"text-halo-color": "#ffffff",
			"text-halo-width": 1.25,
		},
	},
];

/** Taxi-rank dot (15.6, §2) and its name when one exists. */
export const detailTaxiDot: CircleLayerSpecification = {
	id: "detail-taxi",
	type: "circle",
	source: detailSourceId,
	"source-layer": DETAIL_SOURCE_LAYERS.pois,
	filter: taxiFilter,
	minzoom: 15.6,
	paint: {
		"circle-color": "#f2b705",
		"circle-stroke-color": "#6b5410",
		"circle-stroke-width": 1,
		"circle-radius": 4,
	},
};
export const detailTaxiLabelLayers: SymbolLayerSpecification[] = [
	{
		id: "detail-taxi-label",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: [
			"all",
			taxiFilter,
			["has", "name"],
		] as unknown as FilterSpecification,
		minzoom: 15.6,
		layout: {
			"text-field": ["get", "name"] as never,
			"text-font": [...LABEL_FONT],
			"text-size": 10,
			"text-anchor": "top",
			"text-offset": [0, 0.8],
		},
		paint: {
			"text-color": "#7a5d0b",
			"text-halo-color": "#ffffff",
			"text-halo-width": 1.25,
		},
	},
];

/* ---- landmarks (§2 classes, §7 colours) ------------------------------ */

/** The §2 headliner kinds (a station draws through its own stop layers). */
export const HEADLINER_KINDS = [
	"stadium",
	"museum",
	"arts_centre",
	"casino",
	"conference_centre",
	"exhibition_centre",
	"market",
	"zoo",
	"aquarium",
] as const;
/** The §2 civic kinds. */
export const CIVIC_KINDS = [
	"gallery",
	"theatre",
	"monument",
	"memorial",
	"library",
	"university",
	"college",
	"hospital",
	"townhall",
	"bus_station",
	"ferry_terminal",
	"aerodrome",
	"winery",
	"landmark",
	"lighthouse",
	"botanical_garden",
] as const;

/** The §2 class of a poi: headliner (the list, or attraction ≤ 14), civic, none. */
export const landmarkClass = (
	properties: Record<string, unknown> | undefined,
): "headliner" | "civic" | "none" => {
	const kind = properties?.kind;
	if (HEADLINER_KINDS.includes(kind as never)) return "headliner";
	if (
		kind === "attraction" &&
		typeof properties?.min_zoom === "number" &&
		properties.min_zoom <= 14
	)
		return "headliner";
	if (CIVIC_KINDS.includes(kind as never)) return "civic";
	return "none";
};

/** The same classification as a style expression (the opacity steps read it). */
const landmarkClassExpression = [
	"case",
	[
		"any",
		["match", ["get", "kind"], [...HEADLINER_KINDS], true, false],
		[
			"all",
			["==", ["get", "kind"], "attraction"],
			["<=", ["get", "min_zoom"], 14],
		],
	],
	"headliner",
	["match", ["get", "kind"], [...CIVIC_KINDS], true, false],
	"civic",
	"none",
] as unknown;
const landmarkFilter = ["!=", landmarkClassExpression, "none"] as unknown as FilterSpecification;

/** Dot opacity: headliner 14.6, civic 15.6 (§2's dot column). */
const landmarkDotOpacity = [
	"step",
	["zoom"],
	0,
	14.6,
	["case", ["==", landmarkClassExpression, "headliner"], 1, 0],
	15.6,
	1,
] as unknown;
/** Label opacity: headliner 15.0, civic 15.6 (§2's label column). */
const landmarkLabelOpacity = [
	"step",
	["zoom"],
	0,
	15,
	["case", ["==", landmarkClassExpression, "headliner"], 1, 0],
	15.6,
	1,
] as unknown;

export const detailLandmarkLayers: LayerSpecification[] = [
	{
		id: "detail-landmark-dot",
		type: "circle",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: landmarkFilter,
		minzoom: 14.6,
		paint: {
			"circle-color": "#5b6b7a",
			"circle-radius": 2.5,
			"circle-opacity": landmarkDotOpacity as never,
		},
	},
	{
		id: "detail-landmark-label",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: landmarkFilter,
		minzoom: 15,
		layout: {
			"text-field": ["get", "name"] as never,
			"text-font": [...LABEL_FONT],
			"text-size": 11.5,
			"text-anchor": "top",
			"text-offset": [0, 0.5],
		},
		paint: {
			"text-color": "#3f4247",
			"text-halo-color": "#ffffff",
			"text-halo-width": 1.5,
			"text-opacity": landmarkLabelOpacity as never,
		},
	},
];

/** The §4 stop ids in order, for the overlay group table and the tests. */
export const detailStopIds = detailStopLayers.map((layer) => layer.id);
