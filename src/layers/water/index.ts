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

/**
 * POIs for the water name overlay; coordinates stay valid for real data.
 * The bay label sits over Hobsons Bay (the northern arm) so it stays in
 * view at the opening zoom — anchored further out it would fall below
 * the viewport on both desktop and phone.
 */
export const waterLabels: {
	id: string;
	name: string;
	lng: number;
	lat: number;
}[] = [
	{
		id: "port-phillip-bay",
		name: "Port Phillip Bay",
		lng: 144.945,
		lat: -37.8475,
	},
	{ id: "yarra-river", name: "Yarra River", lng: 144.957, lat: -37.823 },
];

/**
 * Fill every areal water feature. Port Phillip Bay ships as a MultiPolygon
 * and the rivers as Polygons, so the filter admits both kinds — a
 * `geometry-type == Polygon` test would silently drop the bay. River lines
 * (`water-line`) are a separate layer over the fills.
 */
export const waterFillGeometryTypes = ["Polygon", "MultiPolygon"] as const;

export const waterLayers: LayerSpecification[] = [
	{
		id: "water-fill",
		type: "fill",
		source: waterSourceId,
		filter: [
			"match",
			["geometry-type"],
			[...waterFillGeometryTypes],
			true,
			false,
		],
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
