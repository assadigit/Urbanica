/**
 * Streets layer: CBD and Southbank street detail only (docs/SPEC.md),
 * fading in from zoom 12 so the overview stays calm. White casings over
 * a soft gray centre line give the classic readable street look.
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import { theme } from "../../map/theme";

export const streetsSourceId = "streets" as const;
/** streets appear from this zoom level */
export const streetsMinZoom = 12;

export const streetsSource = (
	data: FeatureCollection,
): SourceSpecification => ({
	type: "geojson",
	data,
});

const casingWidth = [
	"interpolate",
	["linear"],
	["zoom"],
	streetsMinZoom,
	2.5,
	15.5,
	7,
];
const lineWidth = [
	"interpolate",
	["linear"],
	["zoom"],
	streetsMinZoom,
	1,
	15.5,
	4.5,
];

export const streetsLayers: LayerSpecification[] = [
	{
		id: "streets-casing",
		type: "line",
		source: streetsSourceId,
		minzoom: streetsMinZoom,
		layout: { "line-cap": "round", "line-join": "round" },
		paint: {
			"line-color": theme.streetCasing,
			"line-width": casingWidth as unknown as number,
		},
	},
	{
		id: "streets-line",
		type: "line",
		source: streetsSourceId,
		minzoom: streetsMinZoom,
		layout: { "line-cap": "round", "line-join": "round" },
		paint: {
			"line-color": theme.street,
			"line-width": lineWidth as unknown as number,
		},
	},
];
