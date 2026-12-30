/**
 * The detail set (orchestrator/CONTRACTS-DETAIL.md §2, §6, §7): the
 * self-hosted OpenStreetMap tiles behind "roads of every kind, railway lines
 * and tram tracks, every station, tram stop and bus stop, taxi ranks, rivers,
 * parks and landmarks" plus affordable shopping (docs/SPEC.md).
 *
 * One vector source — `detail`, tiles through the urbanica-tiles protocol
 * (src/map/protocol.ts), zooms 14 and 15, zoom 16 overzooms — feeds every
 * layer here. Layers come in groups so style.ts can slot them around the
 * existing Vicmap scenery and the metro perimeter (CONTRACTS §5.1 order):
 *
 *   water group   detail-water-fill              beside the Vicmap water
 *   park group    detail-parks-fill,             beside the Vicmap parks;
 *                 detail-waterway-line           a creek stays visible through a park
 *   road group    casings → fills → footpath     above the land and scenery
 *   rail group    railway + white breaks, tram   above the roads
 *   point group   stops, landmarks, shopping     above the transit lines and the perimeter
 *
 * Thresholds are the contract's (§6): lower bounds, inclusive. Widths are
 * §7.2 (zoom 14 → 15.5), colours §7.1 from src/map/theme.ts. Every property
 * is a string; a feature without one omits it, so filters use `kind`/`class`
 * equality and never a truthiness test. Each layer is emitted only when its
 * own tile layer is listed in detail.json, so a set without a layer never
 * produces a layer that references it.
 *
 * Nothing here names anything: street, station, landmark and shopping names
 * are HTML overlays (./Labels.tsx) that read these layers back through
 * queryRenderedFeatures — there is no glyph server.
 */
import type {
	CircleLayerSpecification,
	ExpressionSpecification,
	FillLayerSpecification,
	FilterSpecification,
	LineLayerSpecification,
	SourceSpecification,
	VectorSourceSpecification,
} from "maplibre-gl";
import type { DetailTiles } from "../../core/contracts";
import type { DetailTileLayer } from "../../map/data";
import { zoomInterp } from "../../map/expressions";
import { theme } from "../../map/theme";

export const detailSourceId = "detail" as const;

/** The zooms the tile set covers (CONTRACTS-DETAIL §1, §6). */
export const DETAIL_MIN_ZOOM = 14;
export const DETAIL_MAX_ZOOM = 15;
/** The zoom §7.2's widths end at. */
export const ROAD_WIDTH_MAX_ZOOM = 15.5;

/** The contract's source shape (§9): bounds stay on it so no tile is asked for outside the set. */
export const detailSource = (tiles: DetailTiles): VectorSourceSpecification => ({
	type: "vector",
	tiles: [tiles.template],
	minzoom: tiles.minzoom,
	maxzoom: tiles.maxzoom,
	bounds: tiles.bounds,
});

const has = (tiles: DetailTiles, layer: DetailTileLayer): boolean =>
	tiles.layers.includes(layer);

/** A detail line layer; every line of the set draws from zoom 14 unless `minzoom` says later. */
const line = (
	id: string,
	layer: DetailTileLayer,
	filter: FilterSpecification,
	paint: LineLayerSpecification["paint"],
	minzoom: number = DETAIL_MIN_ZOOM,
): LineLayerSpecification => ({
	id,
	type: "line",
	source: detailSourceId,
	"source-layer": layer,
	filter,
	minzoom,
	layout: { "line-cap": "round", "line-join": "round" },
	paint,
});

const circle = (
	id: string,
	layer: DetailTileLayer,
	filter: FilterSpecification,
	paint: CircleLayerSpecification["paint"],
	minzoom: number,
): CircleLayerSpecification => ({
	id,
	type: "circle",
	source: detailSourceId,
	"source-layer": layer,
	filter,
	minzoom,
	paint,
});

const isKind = (...kinds: string[]): FilterSpecification => [
	"match",
	["get", "kind"],
	kinds,
	true,
	false,
];

/* ---- scenery --------------------------------------------------------- */

export const detailWaterLayers = (tiles: DetailTiles): FillLayerSpecification[] =>
	has(tiles, "water")
		? [
				{
					id: "detail-water-fill",
					type: "fill",
					source: detailSourceId,
					"source-layer": "water",
					minzoom: DETAIL_MIN_ZOOM,
					// the Vicmap water tone: the tile polygons (ponds, canals,
					// river reaches Vicmap lacks) complete the picture in one blue
					paint: { "fill-color": theme.water, "fill-antialias": false },
				},
			]
		: [];

export const detailParkLayers = (
	tiles: DetailTiles,
): (FillLayerSpecification | LineLayerSpecification)[] => {
	const layers: (FillLayerSpecification | LineLayerSpecification)[] = [];
	if (has(tiles, "parks")) {
		const fill: FillLayerSpecification = {
			id: "detail-parks-fill",
			type: "fill",
			source: detailSourceId,
			"source-layer": "parks",
			minzoom: DETAIL_MIN_ZOOM,
			// Round 4: beaches are park polygons drawn with a sand fill
			// (CONTRACTS-DETAIL §7.1) — the only kind that is not green
			paint: {
				"fill-color": ["match", ["get", "kind"], "beach", theme.beachFill, theme.park],
				"fill-antialias": false,
			},
		};
		layers.push(fill);
	}
	// above every fill: a creek through a park stays a creek
	if (has(tiles, "waterway")) {
		layers.push(
			line("detail-waterway-line", "waterway", true, {
				"line-color": theme.waterLine,
				"line-width": zoomInterp(DETAIL_MIN_ZOOM, 1, ROAD_WIDTH_MAX_ZOOM, 2),
			}),
		);
	}
	return layers;
};

/* ---- roads (§7.2 widths) ---------------------------------------------- */

/** Casing and fill widths at zoom 14 → 15.5, per kind (§7.2). */
export const ROAD_WIDTH = {
	freeway: { casing: [5, 10], fill: [3.5, 8] },
	arterial: { casing: [4, 7.5], fill: [2.5, 6] },
	street: { casing: [2.5, 7], fill: [1, 4.5] },
	lane: { casing: [1.2, 3], fill: [0.5, 1.8] },
} as const;
/** The zooms of the §7.2 table. */
export const ROAD_WIDTH_ZOOMS = [DETAIL_MIN_ZOOM, ROAD_WIDTH_MAX_ZOOM] as const;
export const ROAD_KINDS = ["freeway", "arterial", "street", "lane"] as const;
export type RoadKind = (typeof ROAD_KINDS)[number];
/** Lanes and footpaths are never named (CONTRACTS-DETAIL §4 of the brief). */
export const FOOTPATH_MIN_ZOOM = 15;

const roadWidth = (kind: RoadKind, part: "casing" | "fill") => {
	const [w14, w15] = ROAD_WIDTH[kind][part];
	return zoomInterp(ROAD_WIDTH_ZOOMS[0], w14, ROAD_WIDTH_ZOOMS[1], w15);
};

/**
 * Bottom → top: every casing first, then every fill, so no fill is cut by a
 * casing drawn above it. Freeways get the widest casing and the top fill.
 */
export const detailRoadLayers = (tiles: DetailTiles): LineLayerSpecification[] =>
	has(tiles, "roads")
		? [
				line("detail-lane-casing", "roads", isKind("lane"), {
					"line-color": theme.streetCasing,
					"line-width": roadWidth("lane", "casing"),
				}),
				line("detail-street-casing", "roads", isKind("street"), {
					"line-color": theme.streetCasing,
					"line-width": roadWidth("street", "casing"),
				}),
				line("detail-arterial-casing", "roads", isKind("arterial"), {
					"line-color": theme.arterialCasing,
					"line-width": roadWidth("arterial", "casing"),
				}),
				// the freeway casing is white at zoom 14 and takes its own
				// edge colour from zoom 15 (§7.1 "freeway edge at zoom ≥ 15")
				line("detail-freeway-casing", "roads", isKind("freeway"), {
					"line-color": [
						"step",
						["zoom"],
						theme.streetCasing,
						15,
						theme.freewayCasing,
					],
					"line-width": roadWidth("freeway", "casing"),
				}),
				line("detail-lane-fill", "roads", isKind("lane"), {
					"line-color": theme.lane,
					"line-width": roadWidth("lane", "fill"),
				}),
				line("detail-street-fill", "roads", isKind("street"), {
					"line-color": theme.street,
					"line-width": roadWidth("street", "fill"),
				}),
				line("detail-arterial-fill", "roads", isKind("arterial"), {
					"line-color": theme.arterial,
					"line-width": roadWidth("arterial", "fill"),
				}),
				line("detail-freeway-fill", "roads", isKind("freeway"), {
					"line-color": theme.freeway,
					"line-width": roadWidth("freeway", "fill"),
				}),
				// footpaths from zoom 15, dashed (dash lengths are multiples
				// of the line width)
				line(
					"detail-footpath-line",
					"roads",
					isKind("footpath"),
					{
						"line-color": theme.footpath,
						"line-width": zoomInterp(FOOTPATH_MIN_ZOOM, 0.6, ROAD_WIDTH_MAX_ZOOM, 1.2),
						"line-dasharray": [3, 2],
					},
					FOOTPATH_MIN_ZOOM,
				),
			]
		: [];

/** The road layers the street-name overlay reads (named freeways, arterials and streets). */
export const roadLabelLayerIds = [
	"detail-freeway-fill",
	"detail-arterial-fill",
	"detail-street-fill",
] as const;

/* ---- rail -------------------------------------------------------------- */

export const detailRailLayers = (tiles: DetailTiles): LineLayerSpecification[] =>
	has(tiles, "rail")
		? [
				line("detail-railway-line", "rail", isKind("railway"), {
					"line-color": theme.railway,
					"line-width": zoomInterp(DETAIL_MIN_ZOOM, 1.5, ROAD_WIDTH_MAX_ZOOM, 2.5),
				}),
				// white dashes over the grey: the railway's "white dash breaks" (§7.1)
				line("detail-railway-break", "rail", isKind("railway"), {
					"line-color": theme.streetCasing,
					"line-width": zoomInterp(DETAIL_MIN_ZOOM, 0.75, ROAD_WIDTH_MAX_ZOOM, 1.25),
					"line-dasharray": [3, 3],
				}),
				line("detail-tram-line", "rail", isKind("tram"), {
					"line-color": theme.tramTrack,
					"line-width": zoomInterp(DETAIL_MIN_ZOOM, 1, ROAD_WIDTH_MAX_ZOOM, 1.5),
				}),
			]
		: [];

/* ---- points (§6 thresholds, §7.1 colours) ------------------------------ */

/** Stops: stations from 14, tram and bus stops from 15, taxi ranks from 16 (§6). */
export const STOP_MIN_ZOOM = {
	station: 14,
	tram_stop: 15,
	bus_stop: 15,
	taxi_rank: 16,
} as const;
export const LANDMARK_MIN_ZOOM = 14;
/** Shopping: pins from 15, fruit-vegetable shops and supermarkets from 16 (§6). */
export const SHOPPING_MIN_ZOOM = { pin: 15, dot: 16 } as const;
/**
 * The Round 4 high-count retail kinds draw as coloured dots from zoom 15.5
 * and are named from 15.5 (the fruit_veg pattern — never pins: 2,800 cheap
 * eats as pins would end the calm map).
 */
export const SHOPPING_NEWCOMER_DOT_MIN_ZOOM = 15.5;
/** The kinds drawn as pins (named from 15.5). */
export const SHOPPING_PIN_KINDS = [
	"market",
	"discount_chain",
	"op_shop",
	"chemist",
	"discount_chemist",
	"middle_east_grocer",
	"iranian_grocer",
	"printing",
	"bicycle_shop",
] as const;
/** The kinds drawn as dots from zoom 16: fruit_veg is named, supermarket never is. */
export const SHOPPING_DOT_KINDS = ["fruit_veg", "supermarket"] as const;
/** The Round 4 kinds drawn as named dots from zoom 15.5 (§6). */
export const SHOPPING_NEWCOMER_DOT_KINDS = ["cheap_eats", "budget_supermarket"] as const;

/** A dot with a white halo, growing with zoom between `z` and `z + 2`. */
const halo = (
	colour: string,
	radius: number,
	grown: number,
	stroke: number,
	z = DETAIL_MIN_ZOOM,
) => ({
	"circle-color": colour,
	"circle-stroke-color": theme.stationDotCasing,
	"circle-stroke-width": stroke,
	"circle-radius": zoomInterp(z, radius, z + 2, grown),
});

/**
 * A pin: a coloured disc with a white rim and a white core — visibly a
 * marker, where a dot is a plain disc. Two circle layers, no image asset.
 * (Round 4: the source layer is a parameter — the government service pin
 * reads the services layer, every other pin the shopping layer.)
 */
const pin = (
	id: string,
	sourceLayer: DetailTileLayer,
	filter: FilterSpecification,
	colour: ExpressionSpecification | string,
	minzoom: number,
): CircleLayerSpecification[] => [
	circle(
		id,
		sourceLayer,
		filter,
		{
			"circle-color": colour,
			"circle-stroke-color": theme.stationDotCasing,
			"circle-stroke-width": 1.5,
			"circle-radius": zoomInterp(SHOPPING_MIN_ZOOM.pin, 5.5, SHOPPING_MIN_ZOOM.pin + 1, 6.5),
		},
		minzoom,
	),
	circle(
		`${id}-core`,
		sourceLayer,
		filter,
		{
			"circle-color": theme.stationDotCasing,
			"circle-radius": zoomInterp(SHOPPING_MIN_ZOOM.pin, 1.6, SHOPPING_MIN_ZOOM.pin + 1, 2),
		},
		minzoom,
	),
];

export const detailPointLayers = (tiles: DetailTiles): CircleLayerSpecification[] => [
	// stations keep the dark dot and white halo they already had
	...(has(tiles, "stops")
		? [
				circle(
					"detail-station-dot",
					"stops",
					isKind("station"),
					halo(theme.stationDot, 2.5, 4.5, 1.5),
					STOP_MIN_ZOOM.station,
				),
				circle(
					"detail-tram-stop-dot",
					"stops",
					isKind("tram_stop"),
					halo(theme.tramStopDot, 2, 3, 1, STOP_MIN_ZOOM.tram_stop),
					STOP_MIN_ZOOM.tram_stop,
				),
				circle(
					"detail-bus-stop-dot",
					"stops",
					isKind("bus_stop"),
					halo(theme.busStopDot, 2, 3, 1, STOP_MIN_ZOOM.bus_stop),
					STOP_MIN_ZOOM.bus_stop,
				),
				circle(
					"detail-taxi-rank-dot",
					"stops",
					isKind("taxi_rank"),
					halo(theme.taxiRankDot, 3, 3.5, 1, STOP_MIN_ZOOM.taxi_rank),
					STOP_MIN_ZOOM.taxi_rank,
				),
			]
		: []),
	...(has(tiles, "landmarks")
		? [
				circle(
					"detail-landmark-dot",
					"landmarks",
					["has", "name"],
					halo(theme.landmarkDot, 2.5, 4, 1.5),
					LANDMARK_MIN_ZOOM,
				),
			]
		: []),
	...(has(tiles, "shopping")
		? [
				...pin(
					"detail-shopping-pin",
					"shopping",
					[
						"all",
						["match", ["get", "kind"], [...SHOPPING_PIN_KINDS], true, false],
						["has", "name"],
					],
					[
						"match",
						["get", "kind"],
						"market",
						theme.marketPin,
						"discount_chain",
						theme.discountPin,
						"op_shop",
						theme.opShopPin,
						"chemist",
						theme.chemistPin,
						"discount_chemist",
						theme.discountChemistPin,
						"middle_east_grocer",
						theme.middleEastGrocerPin,
						"iranian_grocer",
						theme.iranianGrocerPin,
						"printing",
						theme.printingPin,
						theme.bicycleShopPin,
					],
					SHOPPING_MIN_ZOOM.pin,
				),
				circle(
					"detail-fruit-veg-dot",
					"shopping",
					isKind("fruit_veg"),
					{
						"circle-color": theme.fruitVegDot,
						"circle-stroke-color": theme.stationDotCasing,
						"circle-stroke-width": 1,
						"circle-radius": zoomInterp(SHOPPING_MIN_ZOOM.dot, 2.5, SHOPPING_MIN_ZOOM.dot + 1, 3),
					},
					SHOPPING_MIN_ZOOM.dot,
				),
				// supermarkets: plain dots, never named (§6) — no halo, no core
				circle(
					"detail-supermarket-dot",
					"shopping",
					isKind("supermarket"),
					{
						"circle-color": theme.supermarketDot,
						"circle-radius": zoomInterp(SHOPPING_MIN_ZOOM.dot, 2.5, SHOPPING_MIN_ZOOM.dot + 1, 3),
					},
					SHOPPING_MIN_ZOOM.dot,
				),
				// Round 4: the high-count newcomer kinds — cheap eats and
				// budget supermarkets — are named dots from zoom 15.5 (the
				// fruit_veg pattern, a lighter threshold: newcomers look for
				// these on every street)
				circle(
					"detail-cheap-eats-dot",
					"shopping",
					isKind("cheap_eats"),
					{
						"circle-color": theme.cheapEatsDot,
						"circle-stroke-color": theme.stationDotCasing,
						"circle-stroke-width": 1,
						"circle-radius": zoomInterp(SHOPPING_NEWCOMER_DOT_MIN_ZOOM, 2, SHOPPING_NEWCOMER_DOT_MIN_ZOOM + 1, 2.5),
					},
					SHOPPING_NEWCOMER_DOT_MIN_ZOOM,
				),
				circle(
					"detail-budget-supermarket-dot",
					"shopping",
					isKind("budget_supermarket"),
					{
						"circle-color": theme.budgetSupermarketDot,
						"circle-stroke-color": theme.stationDotCasing,
						"circle-stroke-width": 1,
						"circle-radius": zoomInterp(SHOPPING_NEWCOMER_DOT_MIN_ZOOM, 2.5, SHOPPING_NEWCOMER_DOT_MIN_ZOOM + 1, 3),
					},
					SHOPPING_NEWCOMER_DOT_MIN_ZOOM,
				),
			]
		: []),
];

/** Every layer id of this module, bottom → top within its group (handy in tests). */
export const detailLayerIds = {
	water: ["detail-water-fill"],
	parks: ["detail-parks-fill", "detail-waterway-line"],
	roads: [
		"detail-lane-casing",
		"detail-street-casing",
		"detail-arterial-casing",
		"detail-freeway-casing",
		"detail-lane-fill",
		"detail-street-fill",
		"detail-arterial-fill",
		"detail-freeway-fill",
		"detail-footpath-line",
	],
	rail: ["detail-railway-line", "detail-railway-break", "detail-tram-line"],
	points: [
		"detail-station-dot",
		"detail-tram-stop-dot",
		"detail-bus-stop-dot",
		"detail-taxi-rank-dot",
		"detail-landmark-dot",
		"detail-shopping-pin",
		"detail-shopping-pin-core",
		"detail-fruit-veg-dot",
		"detail-supermarket-dot",
		"detail-cheap-eats-dot",
		"detail-budget-supermarket-dot",
	],
	services: [
		"detail-service-dot",
		"detail-government-pin",
		"detail-government-pin-core",
	],
	facilities: [
		"detail-bbq-dot",
		"detail-outdoor-gym-dot",
		"detail-bicycle-repair-dot",
		"detail-picnic-site-dot",
	],
} as const;

/** The source as style.ts registers it (only once detail.json has arrived). */
export const detailSourceEntry = (
	tiles: DetailTiles,
): Record<string, SourceSpecification> => ({ [detailSourceId]: detailSource(tiles) });

/* ---- services and facilities (Round 4, §6 thresholds, §7.1 colours) ------ */

/** Services draw from zoom 15: named dots for the everyday kinds, a pin for the curated government sites. */
export const SERVICE_MIN_ZOOM = 15;
/** Facilities draw from zoom 15 as small nameless dots. */
export const FACILITY_MIN_ZOOM = 15;
/** The service kinds drawn as plain named dots. */
export const SERVICE_DOT_KINDS = ["medical_centre", "bank", "community_centre", "budget_gym", "aquatic_centre"] as const;
/** The curated government service sites: pins, named from 15.5. */
export const SERVICE_PIN_KINDS = ["government_service"] as const;

/** The services layers: one dot layer for the everyday kinds (a match on the colour), a pin for the government sites. */
export const detailServiceLayers = (tiles: DetailTiles): CircleLayerSpecification[] =>
	has(tiles, "services")
		? [
				circle(
					"detail-service-dot",
					"services",
					["match", ["get", "kind"], [...SERVICE_DOT_KINDS], true, false],
					{
						"circle-color": [
							"match",
							["get", "kind"],
							"medical_centre",
							theme.medicalCentreDot,
							"bank",
							theme.bankDot,
							"community_centre",
							theme.communityCentreDot,
							"budget_gym",
							theme.budgetGymDot,
							theme.aquaticCentreDot,
						],
						"circle-stroke-color": theme.stationDotCasing,
						"circle-stroke-width": 1,
						"circle-radius": zoomInterp(SERVICE_MIN_ZOOM, 2.5, SERVICE_MIN_ZOOM + 1.5, 3.5),
					},
					SERVICE_MIN_ZOOM,
				),
				// the curated government service sites keep the pin shape of
				// the map's named places (§7.1 government_service)
				...pin(
					"detail-government-pin",
					"services",
					[
						"all",
						["match", ["get", "kind"], [...SERVICE_PIN_KINDS], true, false],
						["has", "name"],
					],
					theme.governmentServicePin,
					SERVICE_MIN_ZOOM,
				),
			]
		: [];

/** The facilities layers: small nameless dots, one per kind (§7.1). */
export const detailFacilityLayers = (tiles: DetailTiles): CircleLayerSpecification[] =>
	has(tiles, "facilities")
		? [
				circle("detail-bbq-dot", "facilities", isKind("bbq"), {
					"circle-color": theme.bbqDot,
					"circle-stroke-color": theme.stationDotCasing,
					"circle-stroke-width": 0.75,
					"circle-radius": zoomInterp(FACILITY_MIN_ZOOM, 1.75, FACILITY_MIN_ZOOM + 1.5, 2.25),
				}, FACILITY_MIN_ZOOM),
				circle("detail-outdoor-gym-dot", "facilities", isKind("outdoor_gym"), {
					"circle-color": theme.outdoorGymDot,
					"circle-stroke-color": theme.stationDotCasing,
					"circle-stroke-width": 0.75,
					"circle-radius": zoomInterp(FACILITY_MIN_ZOOM, 1.75, FACILITY_MIN_ZOOM + 1.5, 2.25),
				}, FACILITY_MIN_ZOOM),
				circle("detail-bicycle-repair-dot", "facilities", isKind("bicycle_repair"), {
					"circle-color": theme.bicycleRepairDot,
					"circle-stroke-color": theme.stationDotCasing,
					"circle-stroke-width": 0.75,
					"circle-radius": zoomInterp(FACILITY_MIN_ZOOM, 1.75, FACILITY_MIN_ZOOM + 1.5, 2.25),
				}, FACILITY_MIN_ZOOM),
				circle("detail-picnic-site-dot", "facilities", isKind("picnic_site"), {
					"circle-color": theme.picnicSiteDot,
					"circle-stroke-color": theme.stationDotCasing,
					"circle-stroke-width": 0.75,
					"circle-radius": zoomInterp(FACILITY_MIN_ZOOM, 1.75, FACILITY_MIN_ZOOM + 1.5, 2.25),
				}, FACILITY_MIN_ZOOM),
			]
		: [];

/** The layers of one group, or none while the tile layer they read is absent from the set. */
export const detailLayers = {
	water: detailWaterLayers,
	parks: detailParkLayers,
	roads: detailRoadLayers,
	rail: detailRailLayers,
	points: detailPointLayers,
	services: detailServiceLayers,
	facilities: detailFacilityLayers,
};
