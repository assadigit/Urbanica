/**
 * Water layer: bays as calm pale-blue fills, rivers as slightly deeper
 * lines of the same family. Water draws above land outlines and below
 * hover/selection tints, matching the layered look of the concepts.
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import { theme } from "../../map/theme";

export const waterSourceId = "water" as const;

export const waterSource = (data: FeatureCollection): SourceSpecification => ({
	type: "geojson",
	data,
});

/** POIs for the water name overlay; coordinates stay valid for real data. */
export const waterLabels: {
	id: string;
	name: string;
	lng: number;
	lat: number;
}[] = [
	{
		id: "port-phillip-bay",
		name: "Port Phillip Bay",
		lng: 144.925,
		lat: -37.9,
	},
	{ id: "yarra-river", name: "Yarra River", lng: 144.993, lat: -37.826 },
];

export const waterLayers: LayerSpecification[] = [
	{
		id: "water-fill",
		type: "fill",
		source: waterSourceId,
		filter: ["==", ["geometry-type"], "Polygon"],
		paint: { "fill-color": theme.water },
	},
	{
		id: "water-line",
		type: "line",
		source: waterSourceId,
		filter: ["==", ["geometry-type"], "LineString"],
		paint: {
			"line-color": theme.waterLine,
			"line-width": ["interpolate", ["linear"], ["zoom"], 10, 2, 13, 5],
		},
	},
];
