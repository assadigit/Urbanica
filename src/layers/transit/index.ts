/**
 * Transit lines (orchestrator/CONTRACTS-DETAIL.md §3, §6, §7.1): the train,
 * tram and bus lines of metropolitan Melbourne from the GTFS Schedule build
 * (public/data/transit/{train,tram,bus}-lines.geojson — one MultiLineString
 * per line with `operator`).
 *
 * Each mode is its own GeoJSON source, added only once its file has been
 * fetched lazily by ./Loader.tsx (train from zoom 11, tram from 12.5, bus
 * from 14.5 while the legend switch is on — src/map/data.ts
 * `TRANSIT_MIN_ZOOM`). The bus layers and source are present only while the
 * switch is on: `transitLayers(transit, busRoutes)` leaves them out
 * otherwise, whatever has been loaded.
 *
 * `operator = vline` draws dashed. `line-dasharray` cannot be driven by a
 * feature property (MapLibre style spec: "arrays cannot be read from or
 * derived from feature properties"), so V/Line is a second train layer with
 * a filter and a dash array. Widths are zoom 12 → 14; each opacity is the
 * §7.1 value times a fade that is 1 up to zoom 13.5 and 0 at 15 (§6), so the
 * GTFS lines never draw beside the tile tracks they approximate.
 */
import type { FeatureCollection } from "geojson";
import type {
	LineLayerSpecification,
	SourceSpecification,
} from "maplibre-gl";
import type { TransitMode } from "../../core/contracts";
import { TRANSIT_MIN_ZOOM, type TransitData } from "../../map/data";
import { zoomInterp } from "../../map/expressions";
import { theme } from "../../map/theme";

export const TRANSIT_MODES: readonly TransitMode[] = ["train", "tram", "bus"];

export const transitSourceId = (mode: TransitMode): string => `transit-${mode}`;

/** §7.1: widths at zoom 12 → 15 and the line opacities, per mode. */
export const TRANSIT_LINE = {
	train: { color: theme.trainLine, width: [0.8, 1.6], opacity: 0.38 },
	tram: { color: theme.tramLine, width: [0.7, 1.3], opacity: 0.45 },
	bus: { color: theme.busLine, width: [0.6, 1.1], opacity: 0.45 },
} as const;
/** The zooms of the §7.1 width table. */
export const TRANSIT_WIDTH_ZOOMS = [12, 14] as const;
/**
 * The fade of §6/§7: the network view yields to the tile tracks it
 * approximates. Train and tram opacity is multiplied by a fade that is 1 up
 * to zoom 13.5 and 0 at 15 (zoomInterp is flat below its first stop, so
 * "1 up to 13.5" needs no extra term). Bus lines do not fade — no tile
 * layer shows bus routes — and keep their 0.45 opacity from zoom 14.5 up.
 */
export const TRANSIT_FADE_ZOOMS = [13.5, 15] as const;
/** The V/Line dash (lengths are multiples of the line width). */
export const VLINE_DASH: [number, number] = [3, 2];

export const transitSource = (lines: FeatureCollection): SourceSpecification => ({
	type: "geojson",
	data: lines,
});

/** The sources of the modes that have loaded; bus only while the switch is on. */
export const transitSources = (
	transit: TransitData,
	busRoutes: boolean,
): Record<string, SourceSpecification> => {
	const result: Record<string, SourceSpecification> = {};
	for (const mode of TRANSIT_MODES) {
		const lines = transit[mode];
		if (lines && (mode !== "bus" || busRoutes))
			result[transitSourceId(mode)] = transitSource(lines);
	}
	return result;
};

const line = (
	id: string,
	mode: TransitMode,
	operator: string | null,
	dash: [number, number] | null,
): LineLayerSpecification => {
	const spec = TRANSIT_LINE[mode];
	const fades = mode !== "bus";
	return {
		id,
		type: "line",
		source: transitSourceId(mode),
		...(operator === null ? {} : { filter: ["==", ["get", "operator"], operator] }),
		minzoom: TRANSIT_MIN_ZOOM[mode],
		layout: { "line-cap": "round", "line-join": "round" },
		paint: {
			"line-color": spec.color,
			"line-opacity": fades
				? zoomInterp(TRANSIT_FADE_ZOOMS[0], spec.opacity, TRANSIT_FADE_ZOOMS[1], 0)
				: spec.opacity,
			"line-width": zoomInterp(TRANSIT_WIDTH_ZOOMS[0], spec.width[0], TRANSIT_WIDTH_ZOOMS[1], spec.width[1]),
			...(dash === null ? {} : { "line-dasharray": dash }),
		},
	};
};

/** Bottom → top: trains (Metro solid, V/Line dashed), trams, buses. Only what has loaded. */
export const transitLayers = (
	transit: TransitData,
	busRoutes: boolean,
): LineLayerSpecification[] => [
	...(transit.train
		? [
				line("transit-train-metro", "train", "metro", null),
				line("transit-train-vline", "train", "vline", VLINE_DASH),
			]
		: []),
	...(transit.tram ? [line("transit-tram-line", "tram", null, null)] : []),
	...(transit.bus && busRoutes ? [line("transit-bus-line", "bus", null, null)] : []),
];

/** Every transit layer id, bottom → top. */
export const transitLayerIds = [
	"transit-train-metro",
	"transit-train-vline",
	"transit-tram-line",
	"transit-bus-line",
] as const;
