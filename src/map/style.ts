/**
 * Assembles the full MapLibre style from the layer modules in src/layers.
 * There are no raster or vector tile sources and no glyph servers — the
 * whole map is GeoJSON over a background colour, per docs/SPEC.md
 * ("No third-party map tiles"). Layer order bottom-up:
 * suburbs land/outline -> water -> parks -> hover/selected fills ->
 * streets -> selected outline (keeps the blue border crisp over street
 * detail).
 */
import type { StyleSpecification } from "maplibre-gl";
import { parksLayers, parksSource, parksSourceId } from "../layers/parks";
import {
	streetsLayers,
	streetsSource,
	streetsSourceId,
} from "../layers/streets";
import {
	suburbsBaseLayers,
	suburbsHighlightLayers,
	suburbsSelectedOutlineLayer,
	suburbsSource,
	suburbsSourceId,
} from "../layers/suburbs";
import { waterLayers, waterSource, waterSourceId } from "../layers/water";
import type { MapData } from "./data";
import { theme } from "./theme";

export function buildStyle(data: MapData): StyleSpecification {
	return {
		version: 8,
		sources: {
			[suburbsSourceId]: suburbsSource(data.suburbs),
			[waterSourceId]: waterSource(data.water),
			[parksSourceId]: parksSource(data.parks),
			[streetsSourceId]: streetsSource(data.streets),
		},
		layers: [
			{
				id: "background",
				type: "background",
				paint: { "background-color": theme.land },
			},
			...suburbsBaseLayers,
			...waterLayers,
			...parksLayers,
			...suburbsHighlightLayers,
			...streetsLayers,
			suburbsSelectedOutlineLayer,
		],
	};
}

/** The drawing order of layer ids, topmost last (handy in tests). */
export const layerOrder = [
	"background",
	...suburbsBaseLayers.map((layer) => layer.id),
	...waterLayers.map((layer) => layer.id),
	...parksLayers.map((layer) => layer.id),
	...suburbsHighlightLayers.map((layer) => layer.id),
	...streetsLayers.map((layer) => layer.id),
	suburbsSelectedOutlineLayer.id,
];
