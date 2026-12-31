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
 * The names (road, stop, landmark labels — the shopping labels live in
 * src/layers/shopping) are native MapLibre symbol layers drawn with the
 * BROWSER's fonts: the style declares no `glyphs` URL, so MapLibre's
 * GlyphManager rasterises each grapheme locally through TinySDF with the
 * `text-font` array as a CSS font-family fallback list (maplibre-gl
 * 6.23, `_getTinySDF`; the stack string is the array joined with ",").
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
	/** the camera zoom the tile-set metadata loads at (DetailLoader) — one zoom ahead of the first tile request */
	meta: 13,
	/** parks, water, roads, railways, tram tracks */
	base: 14,
	/** the camera zoom shopping.json and its sprite load at (DetailLoader) — the first pin draws at 14.6 */
	shopping: 14.6,
	/** station dots (headliner treatment, contract §2) */
	station: 14.6,
	/** headliner landmark dots; owner-named shopping dots draw at the same zoom */
	landmarkHeadliner: 14.6,
	/** lanes and alleys, footpaths, tram-stop dots */
	lane: 15,
	footpath: 15,
	tramStop: 15,
	/** arterial road names, headliner landmark labels, station labels */
	roadNameMajor: 15,
	stationLabel: 15,
	landmarkHeadlinerLabel: 15,
	/** minor road names, civic landmarks, tram-stop names, taxi ranks */
	roadNameMinor: 15.6,
	tramStopLabel: 15.6,
	taxi: 15.6,
	landmarkCivic: 15.6,
	/** Round 4 (the REQUEST-1 port): the free facilities — nameless dots */
	facility: 15,
	/** bus-stop dots */
	busStop: 16,
	/** station labels on the network view (min_zoom ≤ 13 stations only) */
	networkStationLabel: 12,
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

/**
 * Beach fills (Round 4, the REQUEST-1 port): the `landuse` polygons the
 * amended kind list now carries (natural=beach), drawn with the calm sand
 * fill from zoom 14 like the parks — scenery, not points of interest
 * (round doc §4: "beaches exist as nameless landuse polygons").
 */
export const beachFilter = is("kind", "beach");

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
		// Round 4 (the REQUEST-1 port): the sand fill beside the park green
		// — the only landuse kind that is not green
		id: "detail-beach",
		type: "fill",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.landuse,
		filter: beachFilter,
		minzoom: DETAIL_ZOOMS.base,
		paint: { "fill-color": theme.detailBeach },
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
 * Stop dots, taxi ranks and native labels (contract §2, §4, §7).     *
 * Stations are headliner-dark with a white ring, tram stops green,   *
 * bus stops orange, taxi ranks yellow with a dark outline — each at  *
 * its zoom. Station labels show on the network view from zoom 12 for *
 * stations with min_zoom ≤ 13 and for every station from zoom 15.    *
 * ------------------------------------------------------------------ */

/** kind filters for the pois source layer. */
export const stationFilter = is("kind", "station");
export const tramStopFilter = is("kind", "tram_stop");
export const busStopFilter = is("kind", "bus_stop");
export const taxiFilter = is("kind", "taxi");

/**
 * The browser's font stack as a `text-font` fallback list (contract §7).
 * MapLibre joins the array into one CSS font-family string for the local
 * glyph rasteriser — no `glyphs` URL exists, so this is the whole type
 * mechanism.
 */
export const DETAIL_FONT_STACK = [
	"-apple-system",
	"BlinkMacSystemFont",
	"Inter",
	"sans-serif",
] as const;

/**
 * The station label stack: the leading "bold " is not a family but a
 * weight marker — MapLibre sniffs `bold` in the first entry to weight 700
 * (`GlyphManager._fontWeight`) while the browser falls through the
 * remaining families, exactly like the CSS `bold` keyword the DOM labels
 * used (contract §7: "label 12 px bold").
 */
const BOLD_FONT_STACK = [
	"bold -apple-system",
	"BlinkMacSystemFont",
	"Inter",
	"sans-serif",
] as const;

/** The station dot grows a little with zoom, like the road widths do. */
const stationRadius = ramp(DETAIL_ZOOMS.station, 2.5, 16, 3.5);
const stationRing = ramp(DETAIL_ZOOMS.station, 1.5, 16, 2);

/** A label that only exists on features that carry a name. */
const hasName = ["has", "name"] as unknown as FilterSpecification;

/** Shared symbol paint: dark ink on a white halo. */
const haloPaint = (colour: string) =>
	({ "text-color": colour, "text-halo-color": "#ffffff", "text-halo-width": 1.5 }) as const;

/**
 * The taxi rank: a 4 px yellow dot with a dark outline from zoom 15.6,
 * named when the tile carries a name (§2: 21 of 73 are). The label layer
 * id `detail-taxi-label` is a REQUEST addition to the contract's §4 list
 * (a circle layer cannot carry text) — see docs/progress/B-MAP-LAYERS.md.
 */
const taxiLayers: LayerSpecification[] = [
	{
		id: "detail-taxi",
		type: "circle",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: taxiFilter,
		minzoom: DETAIL_ZOOMS.taxi,
		paint: {
			"circle-color": theme.detailTaxi,
			"circle-stroke-color": theme.detailTaxiOutline,
			"circle-stroke-width": 1,
			"circle-radius": 2,
		},
	},
	{
		id: "detail-taxi-label",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: ["all", taxiFilter, hasName] as unknown as FilterSpecification,
		minzoom: DETAIL_ZOOMS.taxi,
		layout: {
			"text-field": ["get", "name"],
			"text-font": [...DETAIL_FONT_STACK],
			"text-size": 10,
			"text-anchor": "top",
			"text-offset": [0, 0.8],
		},
		paint: haloPaint(theme.detailTaxiLabel),
	},
];

/**
 * Tram-stop names from zoom 15.6 (the dot draws from 15): the PTV tram
 * green with a white halo, 10.5 px.
 */
const tramStopLabelLayer: LayerSpecification = {
	id: "detail-stop-tram-label",
	type: "symbol",
	source: detailSourceId,
	"source-layer": DETAIL_SOURCE_LAYERS.pois,
	filter: ["all", tramStopFilter, hasName] as unknown as FilterSpecification,
	minzoom: DETAIL_ZOOMS.tramStopLabel,
	layout: {
		"text-field": ["get", "name"],
		"text-font": [...DETAIL_FONT_STACK],
		"text-size": 10.5,
		"text-anchor": "top",
		"text-offset": [0, 0.7],
	},
	paint: haloPaint(theme.detailTramStopLabel),
};

/**
 * Station names: every station from zoom 15, and from zoom 12 — the
 * network view, where the train lines draw — for stations the tiles mark
 * `min_zoom` ≤ 13 (the major stations, contract §2). One layer holds both
 * rules: the `minzoom` is the earliest either needs and the filter carries
 * the zoom test.
 */
export const stationLabelFilter = [
	"all",
	stationFilter,
	["any", ["<=", ["get", "min_zoom"], 13], [">=", ["zoom"], DETAIL_ZOOMS.stationLabel]],
] as unknown as FilterSpecification;

const stationLabelLayer: LayerSpecification = {
	id: "transit-station-label",
	type: "symbol",
	source: detailSourceId,
	"source-layer": DETAIL_SOURCE_LAYERS.pois,
	filter: stationLabelFilter,
	minzoom: DETAIL_ZOOMS.networkStationLabel,
	layout: {
		"text-field": ["get", "name"],
		"text-font": [...BOLD_FONT_STACK],
		"text-size": 12,
		"text-anchor": "top",
		"text-offset": [0, 0.9],
	},
	paint: haloPaint(theme.stationDot),
};

/* -------------------------- landmarks ----------------------------- */

/** Headliner landmark kinds (contract §2): the dot arrives at 14.6. */
export const HEADLINER_LANDMARK_KINDS = [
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

/**
 * Civic landmark kinds (contract §2): dots and labels from 15.6. An
 * `attraction` outside the headliner rule draws nothing.
 */
export const CIVIC_LANDMARK_KINDS = [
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

const isHeadliner = [
	"any",
	["match", ["get", "kind"], [...HEADLINER_LANDMARK_KINDS], true, false],
	[
		"all",
		is("kind", "attraction"),
		["<=", ["get", "min_zoom"], 14],
	],
] as unknown as FilterSpecification;

const isCivic = [
	"match",
	["get", "kind"],
	[...CIVIC_LANDMARK_KINDS],
	true,
	false,
] as unknown as FilterSpecification;

/**
 * The curated illustrated landmarks (public/data/landmarks.json,
 * src/layers/landmarks) by their OpenStreetMap names: at street zoom
 * the illustration and its one-line label already name the place, so
 * the OSM dot and label for the same place would double-label it.
 * Both landmark filters exclude these names. The same Landmarks
 * overlay flag hides the illustrations and these layers together, so
 * unticking Landmarks still hides every landmark marker. Keep in step
 * with landmarks.json (the landmarks test checks the coverage).
 */
export const CURATED_LANDMARK_NAMES = [
	"ACMI",
	"Arts Centre Melbourne",
	"Australian Centre for the Moving Image",
	"Chinatown",
	"Eureka Skydeck",
	"Eureka Tower",
	"Federation Square",
	"Flinders Street Station",
	"Hosier Lane",
	"Luna Park",
	"Melbourne Chinatown",
	"Melbourne Cricket Ground",
	"Melbourne Museum",
	"Melbourne Park",
	"Melbourne Skydeck",
	"National Gallery of Victoria",
	"NGV International",
	"Queen Victoria Market",
	"Regent Theatre",
	"Rod Laver Arena",
	"Royal Botanic Gardens Melbourne",
	"Royal Botanic Gardens Victoria — Melbourne Gardens",
	"Royal Exhibition Building",
	"Royal Exhibition Building & Carlton Gardens",
	"Shrine of Remembrance",
	"State Library Victoria",
] as const;

const isNotCuratedLandmark = [
	"!",
	["match", ["get", "name"], [...CURATED_LANDMARK_NAMES], true, false],
] as unknown as FilterSpecification;

/**
 * The landmark filter of the dot layer: headliners from 14.6, civic
 * landmarks from 15.6 — one layer, the class threshold inside the filter
 * (a `minzoom` cannot be per-feature).
 */
export const landmarkDotFilter = [
	"all",
	isNotCuratedLandmark,
	[
		"any",
		isHeadliner,
		["all", [">=", ["zoom"], DETAIL_ZOOMS.landmarkCivic], isCivic],
	],
] as unknown as FilterSpecification;

/** The same two-step rule for the labels (15.0 headliner / 15.6 civic). */
export const landmarkLabelFilter = [
	"all",
	hasName,
	isNotCuratedLandmark,
	[
		"any",
		["all", [">=", ["zoom"], DETAIL_ZOOMS.landmarkHeadlinerLabel], isHeadliner],
		["all", [">=", ["zoom"], DETAIL_ZOOMS.landmarkCivic], isCivic],
	],
] as unknown as FilterSpecification;

/** 12 px for headliners, 11 px for civic landmarks (contract §7: 11–12 px). */
const landmarkTextSize = [
	"match",
	["get", "kind"],
	[...HEADLINER_LANDMARK_KINDS],
	12,
	11,
] as unknown;

const landmarkLayers: LayerSpecification[] = [
	{
		id: "detail-landmark-dot",
		type: "circle",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: landmarkDotFilter,
		minzoom: DETAIL_ZOOMS.landmarkHeadliner,
		paint: {
			"circle-color": theme.detailLandmarkDot,
			"circle-radius": 2.5,
		},
	},
	{
		id: "detail-landmark-label",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.pois,
		filter: landmarkLabelFilter,
		minzoom: DETAIL_ZOOMS.landmarkHeadlinerLabel,
		layout: {
			"text-field": ["get", "name"],
			"text-font": [...DETAIL_FONT_STACK],
			"text-size": landmarkTextSize as number,
			"text-anchor": "top",
			"text-offset": [0, 0.7],
		},
		paint: haloPaint(theme.detailLandmarkLabel),
	},
];

/**
 * Every stop, taxi and landmark layer, bottom-up in the contract §4 order
 * (the shopping layers of src/layers/shopping follow them):
 * bus-stop, tram-stop, taxi, tram-stop-label, station, station-label,
 * landmark-dot, landmark-label.
 */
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
	...taxiLayers,
	tramStopLabelLayer,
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
	stationLabelLayer,
	...landmarkLayers,
];

/* --------------------- native road names -------------------------- */

/**
 * Road names along the lines (contract §4/§7): arterials from zoom 15,
 * streets from 15.6, `symbol-placement: line` so the name follows the
 * street's own bearing. Lanes, alleys and footpaths stay nameless.
 */
export const detailRoadNameLayers: LayerSpecification[] = [
	{
		id: "detail-road-name-major",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter: ["all", arterialFilter, hasName] as unknown as FilterSpecification,
		minzoom: DETAIL_ZOOMS.roadNameMajor,
		layout: {
			"symbol-placement": "line",
			"text-field": ["get", "name"],
			"text-font": [...DETAIL_FONT_STACK],
			"text-size": 11,
		},
		paint: haloPaint(theme.detailRoadNameMajor),
	},
	{
		id: "detail-road-name-minor",
		type: "symbol",
		source: detailSourceId,
		"source-layer": DETAIL_SOURCE_LAYERS.roads,
		filter: ["all", streetFilter, hasName] as unknown as FilterSpecification,
		minzoom: DETAIL_ZOOMS.roadNameMinor,
		layout: {
			"symbol-placement": "line",
			"text-field": ["get", "name"],
			"text-font": [...DETAIL_FONT_STACK],
			"text-size": 10,
		},
		paint: haloPaint(theme.detailRoadNameMinor),
	},
];

/* ------------------------------------------------------------------ *
 * The free facilities (Round 4, the REQUEST-1 port): small nameless  *
 * dots from zoom 15, one per kind, straight off the tile pois layer   *
 * (the kinds the amended allow-lists write: bbq, fitness_station,     *
 * bicycle_repair_station, picnic_site — most carry no name, and no    *
 * layer ever names them).                                             *
 * ------------------------------------------------------------------ */

/** The facility kinds, in draw order (the tile pois kind values). */
export const FACILITY_KINDS = [
	"bbq",
	"fitness_station",
	"bicycle_repair_station",
	"picnic_site",
] as const;

/** The facility kind of each layer id (the legend and the tests read it). */
export const FACILITY_LAYER_KINDS: Record<string, (typeof FACILITY_KINDS)[number]> = {
	"detail-bbq-dot": "bbq",
	"detail-outdoor-gym-dot": "fitness_station",
	"detail-bicycle-repair-dot": "bicycle_repair_station",
	"detail-picnic-site-dot": "picnic_site",
};

/** A facility dot grows a little with zoom, like the station dot does. */
const facilityRadius = ramp(DETAIL_ZOOMS.facility, 1.75, 16, 2.25);

const facilityDot = (
	id: string,
	colour: string,
): LayerSpecification => ({
	id,
	type: "circle",
	source: detailSourceId,
	"source-layer": DETAIL_SOURCE_LAYERS.pois,
	filter: is("kind", FACILITY_LAYER_KINDS[id]),
	minzoom: DETAIL_ZOOMS.facility,
	paint: {
		"circle-color": colour,
		"circle-stroke-color": "#ffffff",
		"circle-stroke-width": 0.75,
		"circle-radius": facilityRadius as number,
	},
});

/** The four facility dots, bottom-up (round doc §7.1 colours). */
export const detailFacilityLayers: LayerSpecification[] = [
	facilityDot("detail-bbq-dot", theme.detailFacilityBbq),
	facilityDot("detail-outdoor-gym-dot", theme.detailFacilityOutdoorGym),
	facilityDot("detail-bicycle-repair-dot", theme.detailFacilityBicycleRepair),
	facilityDot("detail-picnic-site-dot", theme.detailFacilityPicnic),
];

/**
 * Every detail layer, bottom-up in the contract §4 order (transit line
 * layers slot between `detail-tram-track` and the road names — see
 * src/layers/transit — and the shopping layers after the landmarks; the
 * Round 4 facility dots follow the stops, and draw above the shopping and
 * services pairs in the style's order).
 */
export const detailLayers: LayerSpecification[] = [
	...detailSurfaceLayers,
	...detailRoadLayers,
	...detailRoadNameLayers,
	...detailStopLayers,
	...detailFacilityLayers,
];
