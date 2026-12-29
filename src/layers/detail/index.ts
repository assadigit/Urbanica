/**
 * The detail set (orchestrator/CONTRACTS-DETAIL.md §1–§7): the self-hosted
 * OpenStreetMap tiles behind "roads of every kind, railway lines and tram
 * tracks, every station, tram stop and bus stop, taxi ranks, rivers, small
 * parks and landmarks" (spec-map-detail.md §1).
 *
 * One vector source — `detail`, tiles served through the urbanica-tiles
 * protocol (src/map/tileProtocol.ts), zooms 14 and 15, zoom 16 overzooms —
 * feeds every layer here. Each layer is emitted only when its own tile layer
 * is listed in detail.json, so a set without a layer never produces a layer
 * that references it.
 *
 * Road filters are the contract's §4 exactly:
 *   freeway = kind `highway` · arterial = `major_road` · street =
 *   `minor_road` with kind_detail other than service/alley/laneway/
 *   parking_aisle/driveway · lane = `minor_road` with one of those ·
 *   footpath = `path` · railway = `rail` with kind_detail `rail` ·
 *   tram track = `rail` with kind_detail `tram`.
 * A tile kind outside the contract's enum (the fixture keeps Protomaps'
 * `other` and `ferry`) matches no filter and draws nothing — the production
 * build (Agent A) writes only the five contract kinds.
 *
 * Names are NATIVE MapLibre labels: the style has no `glyphs` URL, so
 * maplibre-gl 6.23.1 rasterizes `text-font` with the browser's fonts
 * (src/render/glyph_manager.ts: with no glyphs URL every glyph goes through
 * TinySDF) — verified in the browser against the fixture, see
 * docs/progress/B-MAP-LAYERS.md. The DOM street and station labels are
 * removed once these draw (CONTRACTS §4 "Native labels").
 */
import type {
	CircleLayerSpecification,
	ExpressionSpecification,
	FillLayerSpecification,
	FilterSpecification,
	LayerSpecification,
	LineLayerSpecification,
	SymbolLayerSpecification,
	VectorSourceSpecification,
} from "maplibre-gl";

/** A `kind` membership test, as a boolean expression. */
const isKind = (...kinds: string[]): ExpressionSpecification => [
	"match",
	["get", "kind"],
	kinds,
	true,
	false,
];
import type { DetailTiles } from "../../map/data";
import { FONT_STACK, FONT_STACK_BOLD, zoomInterp } from "../../map/expressions";
import { theme } from "../../map/theme";

export const detailSourceId = "detail" as const;
/** The tiles URL of the protocol (CONTRACTS-DETAIL §4). */
export const DETAIL_TILE_TEMPLATE = "urbanica-tiles://{z}/{x}/{y}";
/** The zooms the tile set covers (CONTRACTS-DETAIL §1; detail.json agrees). */
export const DETAIL_MIN_ZOOM = 14;
export const DETAIL_MAX_ZOOM = 15;
/** The zoom §7's width ranges end at (zoom 16 extrapolates them). */
export const ROAD_WIDTH_MAX_ZOOM = 15.5;

/* ---- thresholds (CONTRACTS-DETAIL §5, starting values) ------------------ */

export const DETAIL_ZOOMS = {
	/** parks, water, roads, railways, tram tracks */
	scenery: 14.0,
	/** bus routes (while the switch is on) — drawn by the transit module */
	bus: 14.5,
	/** headliner dots, station dots, owner-named shopping dots */
	headliner: 14.6,
	/** major road names, headliner labels, footpaths, lanes, tram-stop dots */
	majorNames: 15.0,
	/** minor road names, civic landmarks, tram-stop names, taxi ranks, other chains */
	minorNames: 15.6,
	/** bus-stop dots */
	busStop: 16.0,
	/** the network-view station label (§2 "from zoom 12.0 when min_zoom ≤ 13") */
	stationNetworkLabel: 12.0,
} as const;

/* ---- tile-layer membership ---------------------------------------------- */

/** The tile layers the contract writes (CONTRACTS-DETAIL §1). */
export const DETAIL_TILE_LAYERS = [
	"roads",
	"pois",
	"water",
	"landuse",
] as const;
export type DetailTileLayer = (typeof DETAIL_TILE_LAYERS)[number];

const has = (tiles: DetailTiles, layer: DetailTileLayer): boolean =>
	tiles.layers.includes(layer);

/** The contract's source shape (§4): bounds stay on it so no tile is asked for outside the set. */
export const detailSource = (tiles: DetailTiles): VectorSourceSpecification => ({
	type: "vector",
	tiles: [DETAIL_TILE_TEMPLATE],
	minzoom: tiles.minzoom,
	maxzoom: tiles.maxzoom,
	bounds: tiles.bounds,
});

/* ---- class predicates (pure; the tests run them over the fixture) ------- */

/** The kind_detail values that make a minor road a lane or alley (§4). */
export const LANE_KIND_DETAILS = [
	"service",
	"alley",
	"laneway",
	"parking_aisle",
	"driveway",
] as const;

export type RoadClass =
	| "freeway"
	| "arterial"
	| "street"
	| "lane"
	| "footpath"
	| "railway"
	| "tram track"
	| "none";

/** The road class of a tile feature per the §4 filters. */
export const roadClassOf = (
	properties: Record<string, unknown> | undefined,
): RoadClass => {
	const kind = properties?.kind;
	const detail = properties?.kind_detail;
	if (kind === "highway") return "freeway";
	if (kind === "major_road") return "arterial";
	if (kind === "minor_road")
		return LANE_KIND_DETAILS.includes(detail as never)
			? "lane"
			: "street";
	if (kind === "path") return "footpath";
	if (kind === "rail") {
		if (detail === "rail") return "railway";
		if (detail === "tram") return "tram track";
		return "none";
	}
	return "none";
};

/** The §2 headliner landmark kinds (a station with min_zoom ≤ 14 draws as a station). */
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
/** The §2 civic landmark kinds. */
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

export type LandmarkClass = "headliner" | "civic" | "none";

/**
 * The landmark class of a poi (§2): the headliner list, plus `attraction`
 * with min_zoom ≤ 14 (the §2 headliner row) — stations draw through their
 * own stop layers and are excluded on purpose.
 */
export const landmarkClassOf = (
	properties: Record<string, unknown> | undefined,
): LandmarkClass => {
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

/* ---- the §4 filters, as expressions ------------------------------------- */

/** street = minor_road that is NOT a lane (§4). */
export const STREET_FILTER: FilterSpecification = [
	"all",
	isKind("minor_road"),
	[
		"!",
		[
			"match",
			["get", "kind_detail"],
			[...LANE_KIND_DETAILS],
			true,
			false,
		],
	],
];
/** lane = minor_road that IS one of the lane kind_details (§4). */
export const LANE_FILTER: FilterSpecification = [
	"all",
	isKind("minor_road"),
	[
		"match",
		["get", "kind_detail"],
		[...LANE_KIND_DETAILS],
		true,
		false,
	],
];
/** railway = rail with kind_detail rail (§4). */
export const RAILWAY_FILTER: FilterSpecification = [
	"all",
	isKind("rail"),
	["==", ["get", "kind_detail"], "rail"],
];
/** tram track = rail with kind_detail tram (§4). */
export const TRAM_TRACK_FILTER: FilterSpecification = [
	"all",
	isKind("rail"),
	["==", ["get", "kind_detail"], "tram"],
];

/* ---- layer builders ------------------------------------------------------ */

const line = (
	id: string,
	filter: FilterSpecification,
	paint: LineLayerSpecification["paint"],
	minzoom: number = DETAIL_ZOOMS.scenery,
): LineLayerSpecification => ({
	id,
	type: "line",
	source: detailSourceId,
	"source-layer": "roads",
	filter,
	minzoom,
	layout: { "line-cap": "round", "line-join": "round" },
	paint,
});

const circle = (
	id: string,
	filter: FilterSpecification,
	paint: CircleLayerSpecification["paint"],
	minzoom: number,
): CircleLayerSpecification => ({
	id,
	type: "circle",
	source: detailSourceId,
	"source-layer": "pois",
	filter,
	minzoom,
	paint,
});

const pointLabel = (
	id: string,
	filter: FilterSpecification,
	paint: SymbolLayerSpecification["paint"],
	layout: SymbolLayerSpecification["layout"],
	minzoom: number,
): SymbolLayerSpecification => ({
	id,
	type: "symbol",
	source: detailSourceId,
	"source-layer": "pois",
	filter,
	minzoom,
	layout,
	paint,
});

/* ---- scenery: water and small parks (below the Vicmap scenery) --------- */

export const detailWaterLayer = (
	tiles: DetailTiles,
): FillLayerSpecification[] =>
	has(tiles, "water")
		? [
				{
					id: "detail-water",
					type: "fill",
					source: detailSourceId,
					"source-layer": "water",
					minzoom: DETAIL_ZOOMS.scenery,
					paint: { "fill-color": theme.water, "fill-antialias": false },
				},
			]
		: [];

/** The landuse kinds of the contract's §1 (zoo included — a park by another name). */
export const PARK_KINDS = [
	"park",
	"garden",
	"playground",
	"nature_reserve",
	"zoo",
] as const;

export const detailParkLayer = (
	tiles: DetailTiles,
): FillLayerSpecification[] =>
	has(tiles, "landuse")
		? [
				{
					id: "detail-park",
					type: "fill",
					source: detailSourceId,
					"source-layer": "landuse",
					filter: isKind(...PARK_KINDS),
					minzoom: DETAIL_ZOOMS.scenery,
					paint: {
						"fill-color": theme.detail.parkSmall,
						"fill-antialias": false,
					},
				},
			]
		: [];

/* ---- roads (§7 width ranges: zoom 14 → 15.5, zoom 16 extrapolates) ------ */

/** Casing and line widths per kind at zoom 14 → 15.5 (§7 "5–9 px" etc.). */
export const ROAD_WIDTH = {
	freeway: { casing: [5, 9], line: [3, 7] },
	arterial: { casing: [3, 6], line: [1.5, 4.5] },
	street: { casing: [2, 4], line: [1, 3] },
} as const;
/** lane lines carry no casing (§7: 1–1.5 px). */
export const LANE_WIDTH = [1, 1.5] as const;

const roadWidth = (
	kind: keyof typeof ROAD_WIDTH,
	part: "casing" | "line",
) => {
	const [w14, w15] = ROAD_WIDTH[kind][part];
	return zoomInterp(DETAIL_MIN_ZOOM, w14, ROAD_WIDTH_MAX_ZOOM, w15);
};

export const roadLayers = (tiles: DetailTiles): LineLayerSpecification[] =>
	!has(tiles, "roads")
		? []
		: [
				// casings first, bottom-up, then the lines (no line is cut by a
				// casing drawn above it)
				line("detail-highway-casing", isKind("highway"), {
					"line-color": theme.detail.freewayCasing,
					"line-width": roadWidth("freeway", "casing"),
				}),
				line("detail-major-casing", isKind("major_road"), {
					"line-color": theme.detail.arterialCasing,
					"line-width": roadWidth("arterial", "casing"),
				}),
				line("detail-minor-casing", STREET_FILTER, {
					"line-color": theme.detail.streetCasing,
					"line-width": roadWidth("street", "casing"),
				}),
				line("detail-highway", isKind("highway"), {
					"line-color": theme.street,
					"line-width": roadWidth("freeway", "line"),
				}),
				line("detail-major", isKind("major_road"), {
					"line-color": theme.street,
					"line-width": roadWidth("arterial", "line"),
				}),
				line("detail-minor", STREET_FILTER, {
					"line-color": theme.street,
					"line-width": roadWidth("street", "line"),
				}),
				line(
					"detail-lane",
					LANE_FILTER,
					{
						"line-color": theme.detail.lane,
						"line-width": zoomInterp(
							DETAIL_ZOOMS.majorNames,
							LANE_WIDTH[0],
							ROAD_WIDTH_MAX_ZOOM,
							LANE_WIDTH[1],
						),
					},
					DETAIL_ZOOMS.majorNames,
				),
				line(
					"detail-path",
					isKind("path"),
					{
						"line-color": theme.detail.footpath,
						"line-width": zoomInterp(
							DETAIL_ZOOMS.majorNames,
							1,
							ROAD_WIDTH_MAX_ZOOM,
							1.25,
						),
						"line-dasharray": [2, 1.5],
					},
					DETAIL_ZOOMS.majorNames,
				),
				line("detail-rail", RAILWAY_FILTER, {
					"line-color": theme.detail.railway,
					"line-width": zoomInterp(DETAIL_MIN_ZOOM, 1.5, ROAD_WIDTH_MAX_ZOOM, 2.5),
				}),
				line("detail-tram-track", TRAM_TRACK_FILTER, {
					"line-color": theme.detail.tramTrack,
					"line-width": zoomInterp(DETAIL_MIN_ZOOM, 1.5, ROAD_WIDTH_MAX_ZOOM, 2),
					"line-dasharray": [2, 2],
				}),
			];

/* ---- road names (native, along the line) -------------------------------- */

/** A road is named by `name` or, lacking one, by its `ref` (freeways). */
export const ROAD_NAME_FIELD: unknown = [
	"coalesce",
	["get", "name"],
	["get", "ref"],
];

export const detailRoadNameLayers = (
	tiles: DetailTiles,
): SymbolLayerSpecification[] =>
	!has(tiles, "roads")
		? []
		: [
				{
					id: "detail-road-name-major",
					type: "symbol",
					source: detailSourceId,
					"source-layer": "roads",
					filter: [
						"all",
						isKind("highway", "major_road"),
						["any", ["has", "name"], ["has", "ref"]],
					],
					minzoom: DETAIL_ZOOMS.majorNames,
					layout: {
						"symbol-placement": "line",
						"text-field": ROAD_NAME_FIELD as never,
						"text-font": [...FONT_STACK],
						"text-size": 11,
						"symbol-spacing": 240,
					},
					paint: {
						"text-color": theme.detail.roadNameMajor,
						"text-halo-color": theme.streetCasing,
						"text-halo-width": 1.5,
					},
				},
				{
					id: "detail-road-name-minor",
					type: "symbol",
					source: detailSourceId,
					"source-layer": "roads",
					filter: ["all", STREET_FILTER, ["has", "name"]],
					minzoom: DETAIL_ZOOMS.minorNames,
					layout: {
						"symbol-placement": "line",
						"text-field": ["get", "name"] as never,
						"text-font": [...FONT_STACK],
						"text-size": 10,
						"symbol-spacing": 240,
					},
					paint: {
						"text-color": theme.detail.roadNameMinor,
						"text-halo-color": theme.streetCasing,
						"text-halo-width": 1.5,
					},
				},
			];

/* ---- stops: station, tram, bus, taxi (§2, §7) --------------------------- */

/** The bus, tram-stop and taxi dots (§4 order: before the tram-stop label). */
export const detailStopDots = (tiles: DetailTiles): LayerSpecification[] =>
	!has(tiles, "pois")
		? []
		: [
				circle(
					"detail-stop-bus",
					isKind("bus_stop"),
					{
						"circle-color": theme.detail.busStopDot,
						"circle-radius": 2,
					},
					DETAIL_ZOOMS.busStop,
				),
				circle(
					"detail-stop-tram",
					isKind("tram_stop"),
					{
						"circle-color": theme.detail.tramStopDot,
						"circle-radius": zoomInterp(
							DETAIL_ZOOMS.majorNames,
							2.5,
							ROAD_WIDTH_MAX_ZOOM,
							3,
						),
					},
					DETAIL_ZOOMS.majorNames,
				),
				circle(
					"detail-taxi",
					isKind("taxi"),
					{
						"circle-color": theme.detail.taxiDot,
						"circle-stroke-color": theme.detail.taxiDotOutline,
						"circle-stroke-width": 1,
						"circle-radius": 4,
					},
					DETAIL_ZOOMS.minorNames,
				),
			];

/** The station dot, between the tram-stop label and the station label (§4). */
export const detailStationDot = (
	tiles: DetailTiles,
): LayerSpecification[] =>
	!has(tiles, "pois")
		? []
		: [
				circle(
					"detail-stop-station",
					isKind("station"),
					{
						"circle-color": theme.stationDot,
						"circle-stroke-color": theme.stationDotCasing,
						"circle-stroke-width": 1.5,
						"circle-radius": zoomInterp(
							DETAIL_ZOOMS.headliner,
							3.5,
							ROAD_WIDTH_MAX_ZOOM,
							5,
						),
					},
					DETAIL_ZOOMS.headliner,
				),
			];

/**
 * Station labels: 12 px bold, from zoom 15 for every station; on the network
 * view (§2) the stations with `min_zoom` ≤ 13 label from zoom 12 — the tile
 * source only serves zooms 14–15, so the tile-backed label starts drawing
 * when tiles first arrive and the zoom-12 half of the rule waits for a
 * network-view data source (REQUEST in docs/progress/B-MAP-LAYERS.md). The
 * step expression keeps one layer for both thresholds.
 */
const stationLabelTextOpacity: ExpressionSpecification = [
	"step",
	["zoom"],
	0,
	DETAIL_ZOOMS.stationNetworkLabel,
	["case", ["<=", ["get", "min_zoom"], 13], 1, 0],
	15.0,
	1,
];

export const detailStationLabelLayers = (
	tiles: DetailTiles,
): SymbolLayerSpecification[] =>
	!has(tiles, "pois")
		? []
		: [
				{
					id: "transit-station-label",
					type: "symbol",
					source: detailSourceId,
					"source-layer": "pois",
					filter: ["all", isKind("station"), ["has", "name"]],
					minzoom: DETAIL_ZOOMS.stationNetworkLabel,
					layout: {
						"text-field": ["get", "name"] as never,
						"text-font": [...FONT_STACK_BOLD],
						"text-size": 12,
						"text-anchor": "top",
						"text-offset": [0, 0.6],
					},
					paint: {
						"text-color": theme.stationDot,
						"text-halo-color": theme.stationDotCasing,
						"text-halo-width": 1.5,
						"text-opacity": stationLabelTextOpacity as never,
					},
				},
			];

/** Tram-stop names: 10.5 px from zoom 15.6 (§2). */
export const detailTramStopLabelLayers = (
	tiles: DetailTiles,
): SymbolLayerSpecification[] =>
	!has(tiles, "pois")
		? []
		: [
				pointLabel(
					"detail-stop-tram-label",
					["all", isKind("tram_stop"), ["has", "name"]],
					{
						"text-color": theme.detail.tramStopLabel,
						"text-halo-color": theme.stationDotCasing,
						"text-halo-width": 1.25,
					},
					{
						"text-field": ["get", "name"] as never,
						"text-font": [...FONT_STACK],
						"text-size": 10.5,
						"text-anchor": "top",
						"text-offset": [0, 0.6],
					},
					DETAIL_ZOOMS.minorNames,
				),
			];

/** Taxi-rank names: 10 px when one exists (§2). */
export const detailTaxiLabelLayers = (
	tiles: DetailTiles,
): SymbolLayerSpecification[] =>
	!has(tiles, "pois")
		? []
		: [
				pointLabel(
					"detail-taxi-label",
					["all", isKind("taxi"), ["has", "name"]],
					{
						"text-color": theme.detail.taxiLabel,
						"text-halo-color": theme.stationDotCasing,
						"text-halo-width": 1.25,
					},
					{
						"text-field": ["get", "name"] as never,
						"text-font": [...FONT_STACK],
						"text-size": 10,
						"text-anchor": "top",
						"text-offset": [0, 0.8],
					},
					DETAIL_ZOOMS.minorNames,
				),
			];

/* ---- landmarks (§2, §7) -------------------------------------------------- */

/** The landmark class of a feature, as a style expression (§2 lists). */
const landmarkClass: ExpressionSpecification = [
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
];
const landmarkFilter: FilterSpecification = [
	"!=",
	landmarkClass,
	"none",
];
/** Dot opacity steps the class thresholds: headliner 14.6, civic 15.6. */
const landmarkDotOpacity: ExpressionSpecification = [
	"step",
	["zoom"],
	0,
	DETAIL_ZOOMS.headliner,
	["case", ["==", landmarkClass, "headliner"], 1, 0],
	DETAIL_ZOOMS.minorNames,
	1,
];
/** Label opacity steps the class thresholds: headliner 15.0, civic 15.6. */
const landmarkLabelOpacity: ExpressionSpecification = [
	"step",
	["zoom"],
	0,
	15.0,
	["case", ["==", landmarkClass, "headliner"], 1, 0],
	DETAIL_ZOOMS.minorNames,
	1,
];

export const detailLandmarkLayers = (
	tiles: DetailTiles,
): LayerSpecification[] =>
	!has(tiles, "pois")
		? []
		: [
				circle(
					"detail-landmark-dot",
					landmarkFilter,
					{
						"circle-color": theme.detail.landmarkDot,
						"circle-radius": zoomInterp(
							DETAIL_ZOOMS.headliner,
							2,
							ROAD_WIDTH_MAX_ZOOM,
							2.5,
						),
						"circle-opacity": landmarkDotOpacity as never,
					},
					DETAIL_ZOOMS.headliner,
				),
				pointLabel(
					"detail-landmark-label",
					landmarkFilter,
					{
						"text-color": theme.detail.landmarkLabel,
						"text-halo-color": theme.stationDotCasing,
						"text-halo-width": 1.5,
						"text-opacity": landmarkLabelOpacity as never,
					},
					{
						"text-field": ["get", "name"] as never,
						"text-font": [...FONT_STACK],
						"text-size": 11.5,
						"text-anchor": "top",
						"text-offset": [0, 0.5],
					},
					15.0,
				),
			];

/* ---- the whole group, bottom-up (§4's layer-id list) -------------------- */

/**
 * Every detail layer over the tile source, in the contract's bottom-up
 * order. Style slots them: park and water below the Vicmap scenery, the
 * roads where the CBD street layers are today, the rest above the metro
 * perimeter (CONTRACTS-DETAIL §4 "In src/map/style.ts").
 */
export const detailLayers = (tiles: DetailTiles): LayerSpecification[] => [
	...detailParkLayer(tiles),
	...detailWaterLayer(tiles),
	...roadLayers(tiles),
	...detailRoadNameLayers(tiles),
	...detailStopDots(tiles),
	...detailTaxiLabelLayers(tiles),
	...detailTramStopLabelLayers(tiles),
	...detailStationDot(tiles),
	...detailStationLabelLayers(tiles),
	...detailLandmarkLayers(tiles),
];
