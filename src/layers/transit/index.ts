/**
 * Transit line layers (orchestrator/CONTRACTS-DETAIL.md §3, §4, §7): the
 * GTFS-derived train, tram and bus lines as three GeoJSON sources, drawn
 * above the roads and below the metropolitan perimeter. Train lines carry
 * each line's PTV colour (`colour` property) with a white casing from
 * zoom 11 — the network view — tram lines from 12.5, bus routes from 14.5
 * behind their own sub-toggle. V/Line routes draw dashed 4/3 (owner
 * decision, docs/DECISIONS.md "Map detail everywhere", item 4).
 *
 * The line files are LAZY: nothing is fetched until the camera reaches the
 * line's zoom AND its overlay group is on (src/map/TransitLoader.tsx), so
 * the opening view downloads no transit bytes (spec §2: the opening view
 * loads no line files).
 *
 * Layer ids are the contract's, with ONE addition: `line-dasharray` cannot
 * read feature properties (maplibre style-spec: "arrays cannot be read
 * from or derived from feature properties"), so the V/Line dash needs its
 * own layer next to `transit-train-line`. See the REQUEST in
 * docs/progress/B-MAP-LAYERS.md to bless `transit-train-line-vline`.
 */
import type { FeatureCollection } from "geojson";
import type {
	ExpressionSpecification,
	FilterSpecification,
	LayerSpecification,
	SourceSpecification,
} from "maplibre-gl";
import { theme } from "../../map/theme";

/** Source ids (contract §4). */
export const transitTrainSourceId = "transit-train" as const;
export const transitTramSourceId = "transit-tram" as const;
export const transitBusSourceId = "transit-bus" as const;

/**
 * The zoom each network becomes visible (contract §5): train lines and
 * their station labels from 11 (the network view), tram lines 12.5, bus
 * routes 14.5. These are the same thresholds the lazy loader uses, so a
 * layer never exists before its data can.
 */
export const TRANSIT_ZOOMS = {
	train: 11,
	tram: 12.5,
	bus: 14.5,
} as const;

/** One GeoJSON source per network; the data arrived already validated. */
export const transitSource = (
	data: FeatureCollection,
): SourceSpecification => ({ type: "geojson", data });

/** Metro lines: every train feature whose operator is not V/Line. */
export const metroTrainFilter = [
	"!=",
	["get", "operator"],
	"V/Line",
] as unknown as FilterSpecification;

/** V/Line routes: dashed 4/3, the owner's decision item 4. */
export const vlineTrainFilter = [
	"==",
	["get", "operator"],
	"V/Line",
] as unknown as FilterSpecification;

/** The GTFS line colour of each feature (`#rrggbb`, contract §3). */
const lineColour = ["get", "colour"] as unknown as ExpressionSpecification;

/**
 * The three line layers, bottom-up (contract §4): bus (thinnest, 55 %
 * opacity, above the roads but below the rail networks), tram, then the
 * train casing + line pair. The V/Line layer sits directly above
 * `transit-train-line` — the dashed twin of the solid Metro layer.
 */
export const transitBusLineLayer: LayerSpecification = {
	id: "transit-bus-line",
	type: "line",
	source: transitBusSourceId,
	minzoom: TRANSIT_ZOOMS.bus,
	layout: { "line-cap": "round", "line-join": "round" },
	paint: {
		"line-color": theme.transitBus,
		"line-width": 1.25,
		"line-opacity": 0.55,
	},
};

export const transitTramLineLayer: LayerSpecification = {
	id: "transit-tram-line",
	type: "line",
	source: transitTramSourceId,
	minzoom: TRANSIT_ZOOMS.tram,
	layout: { "line-cap": "round", "line-join": "round" },
	paint: {
		"line-color": theme.transitTram,
		"line-width": 1.5,
	},
};

export const transitTrainCasingLayer: LayerSpecification = {
	id: "transit-train-casing",
	type: "line",
	source: transitTrainSourceId,
	minzoom: TRANSIT_ZOOMS.train,
	layout: { "line-cap": "round", "line-join": "round" },
	paint: {
		"line-color": theme.transitTrainCasing,
		"line-width": 3.5,
	},
};

export const transitTrainLineLayer: LayerSpecification = {
	id: "transit-train-line",
	type: "line",
	source: transitTrainSourceId,
	filter: metroTrainFilter,
	minzoom: TRANSIT_ZOOMS.train,
	layout: { "line-cap": "round", "line-join": "round" },
	paint: {
		"line-color": lineColour,
		"line-width": 2,
	},
};

/** REQUEST (see the module header): the dashed V/Line twin layer. */
export const transitTrainVlineLayer: LayerSpecification = {
	id: "transit-train-line-vline",
	type: "line",
	source: transitTrainSourceId,
	filter: vlineTrainFilter,
	minzoom: TRANSIT_ZOOMS.train,
	layout: { "line-cap": "butt", "line-join": "round" },
	paint: {
		"line-color": lineColour,
		"line-width": 2,
		"line-dasharray": [4, 3],
	},
};

/** All train layers in draw order (casing below the lines, V/Line last). */
export const transitTrainLayers: LayerSpecification[] = [
	transitTrainCasingLayer,
	transitTrainLineLayer,
	transitTrainVlineLayer,
];

/** The layers of each network, present only when that network's data has. */
export const transitLayers = (transit: {
	train: FeatureCollection | null;
	tram: FeatureCollection | null;
	bus: FeatureCollection | null;
}): LayerSpecification[] => [
	...(transit.bus ? [transitBusLineLayer] : []),
	...(transit.tram ? [transitTramLineLayer] : []),
	...(transit.train ? transitTrainLayers : []),
];
