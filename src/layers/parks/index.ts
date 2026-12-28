/**
 * Parks layer: the "main parks everywhere" pass from docs/SPEC.md. Soft
 * green fills drawn above suburb land; park names stay in the DOM overlay
 * only if a future lane wants them (not required by the MVP text).
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import { theme } from "../../map/theme";

export const parksSourceId = "parks" as const;

export const parksSource = (data: FeatureCollection): SourceSpecification => ({
	type: "geojson",
	data,
});

export const parksLayers: LayerSpecification[] = [
	{
		id: "parks-fill",
		type: "fill",
		source: parksSourceId,
		paint: { "fill-color": theme.park },
	},
];
