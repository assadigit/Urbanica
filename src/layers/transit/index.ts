/**
 * Transit lines (orchestrator/CONTRACTS-DETAIL.md §3, §5, §7): the train,
 * tram and bus lines of metropolitan Melbourne from the GTFS build
 * (`public/data/transit/{train,tram,bus}-lines.geojson`, one feature per
 * line with `colour` and, on trains, `operator`).
 *
 * Each mode is its own GeoJSON source, added only once its file has been
 * fetched lazily by ./Loader.tsx (train from zoom 11, tram from 12.5, bus
 * from 14.5 — and only while its overlay group is on, CONTRACTS-DETAIL §9).
 *
 * The train colour is the feature's own `colour` (the PTV line colour from
 * GTFS). `operator: "V/Line"` draws dashed — `line-dasharray` cannot be
 * driven by a feature property, so V/Line is a second train layer with a
 * filter and a dash array (`transit-train-vline`, REQUEST to add the id to
 * contract §4's list). Widths interpolate from each mode's start zoom to
 * zoom 14; train and tram opacities fade out from zoom 13.5 to 15 so the
 * network view yields to the tile tracks it approximates (bus lines never
 * fade — no tile layer carries bus routes; the calibration history of the
 * archived pre-v1.3 round, kept as the starting value).
 */
import type { FeatureCollection } from "geojson";
import type {
	LineLayerSpecification,
	SourceSpecification,
} from "maplibre-gl";
import type { TransitData, TransitMode } from "../../map/data";
import { zoomInterp } from "../../map/expressions";
import { theme } from "../../map/theme";

export const TRANSIT_MODES: readonly TransitMode[] = [
	"train",
	"tram",
	"bus",
] as const;

/** `transit-train`, `transit-tram`, `transit-bus` (CONTRACTS-DETAIL §4). */
export const transitSourceId = (mode: TransitMode): string =>
	`transit-${mode}`;

/** The zooms each mode starts at (§5). */
export const TRANSIT_MIN_ZOOM = {
	train: 11.0,
	tram: 12.5,
	bus: 14.5,
} as const;
/** The network view yields to the tile tracks across this zoom range. */
export const TRANSIT_FADE_ZOOMS = [13.5, 15] as const;
/** Line widths grow from each mode's start zoom to this one. */
export const TRANSIT_WIDTH_MAX_ZOOM = 14 as const;
/** The V/Line dash (lengths are multiples of the line width; §7 says 4 / 3). */
export const VLINE_DASH: [number, number] = [4, 3];

/** Opacities: train and tram fade out, bus keeps its 55 % (§7). */
export const TRANSIT_OPACITY = {
	train: 0.9,
	tram: 0.8,
	bus: 0.55,
} as const;

/** Line widths at the start zoom → TRANSIT_WIDTH_MAX_ZOOM (§7 sizes). */
export const TRANSIT_WIDTH = {
	train: [1.5, 2.5],
	tram: [1, 1.5],
	bus: [1.25, 1.25],
} as const;

export const transitSource = (lines: FeatureCollection): SourceSpecification => ({
	type: "geojson",
	data: lines,
});

/** The sources of the modes that have loaded. */
export const transitSources = (
	transit: TransitData,
): Record<string, SourceSpecification> => {
	const result: Record<string, SourceSpecification> = {};
	for (const mode of TRANSIT_MODES) {
		const lines = transit[mode];
		if (lines) result[transitSourceId(mode)] = transitSource(lines);
	}
	return result;
};

const fadeOpacity = (
	mode: TransitMode,
): ReturnType<typeof zoomInterp> | number =>
	mode === "bus"
		? TRANSIT_OPACITY.bus
		: zoomInterp(
				TRANSIT_FADE_ZOOMS[0],
				TRANSIT_OPACITY[mode],
				TRANSIT_FADE_ZOOMS[1],
				0,
			);

const width = (mode: TransitMode) =>
	// bus stays 1.25 px at every zoom (§7): its start zoom (14.5) is above
	// TRANSIT_WIDTH_MAX_ZOOM, so an interpolation would need descending stops
	mode === "bus"
		? TRANSIT_WIDTH.bus[0]
		: zoomInterp(
				TRANSIT_MIN_ZOOM[mode],
				TRANSIT_WIDTH[mode][0],
				TRANSIT_WIDTH_MAX_ZOOM,
				TRANSIT_WIDTH[mode][1],
			);

/** Bottom → top: bus, tram, train casing, train lines (Metro, then V/Line). */
export const transitLayers = (
	transit: TransitData,
): LineLayerSpecification[] => [
	...(transit.bus
		? [
				{
					id: "transit-bus-line",
					type: "line",
					source: transitSourceId("bus"),
					minzoom: TRANSIT_MIN_ZOOM.bus,
					layout: { "line-cap": "round", "line-join": "round" },
					paint: {
						"line-color": theme.detail.busLine,
						"line-opacity": TRANSIT_OPACITY.bus,
						"line-width": width("bus"),
					},
				} satisfies LineLayerSpecification,
			]
		: []),
	...(transit.tram
		? [
				{
					id: "transit-tram-line",
					type: "line",
					source: transitSourceId("tram"),
					minzoom: TRANSIT_MIN_ZOOM.tram,
					layout: { "line-cap": "round", "line-join": "round" },
					paint: {
						"line-color": theme.detail.tramLine,
						"line-opacity": fadeOpacity("tram"),
						"line-width": width("tram"),
					},
				} satisfies LineLayerSpecification,
			]
		: []),
	...(transit.train
		? [
				{
					id: "transit-train-casing",
					type: "line",
					source: transitSourceId("train"),
					minzoom: TRANSIT_MIN_ZOOM.train,
					layout: { "line-cap": "round", "line-join": "round" },
					paint: {
						"line-color": theme.stationDotCasing,
						"line-opacity": fadeOpacity("train"),
						"line-width": zoomInterp(
							TRANSIT_MIN_ZOOM.train,
							TRANSIT_WIDTH.train[0] + 1.5,
							TRANSIT_WIDTH_MAX_ZOOM,
							TRANSIT_WIDTH.train[1] + 1.5,
						),
					},
				} satisfies LineLayerSpecification,
				{
					id: "transit-train-line",
					type: "line",
					source: transitSourceId("train"),
					filter: ["!=", ["get", "operator"], "V/Line"],
					minzoom: TRANSIT_MIN_ZOOM.train,
					layout: { "line-cap": "round", "line-join": "round" },
					paint: {
						"line-color": ["get", "colour"] as unknown as string,
						"line-opacity": fadeOpacity("train"),
						"line-width": width("train"),
					},
				} satisfies LineLayerSpecification,
				{
					id: "transit-train-vline",
					type: "line",
					source: transitSourceId("train"),
					filter: ["==", ["get", "operator"], "V/Line"],
					minzoom: TRANSIT_MIN_ZOOM.train,
					layout: { "line-cap": "round", "line-join": "round" },
					paint: {
						"line-color": ["get", "colour"] as unknown as string,
						"line-opacity": fadeOpacity("train"),
						"line-width": width("train"),
						"line-dasharray": VLINE_DASH,
					},
				} satisfies LineLayerSpecification,
			]
		: []),
];

/** Every transit layer id, bottom → top. */
export const transitLayerIds = [
	"transit-bus-line",
	"transit-tram-line",
	"transit-train-casing",
	"transit-train-line",
	"transit-train-vline",
] as const;
