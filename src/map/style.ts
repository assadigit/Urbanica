/**
 * Assembles the full MapLibre style from the layer modules in src/layers.
 * There is no glyph server and no third-party source — geometry is GeoJSON
 * plus B's self-hosted street tiles, per docs/SPEC.md ("No third-party
 * map tiles"). Layer order bottom-up:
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

/** The street source layer name when tiles are in play, else null. */
const streetSourceLayer = (data: Pick<MapData, "streetTiles">) =>
        data.streetTiles?.sourceLayer ?? null;

export function buildStyle(data: MapData): StyleSpecification {
        const streetLayers = streetsLayers(streetSourceLayer(data));
        return {
                version: 8,
                sources: {
                        [suburbsSourceId]: suburbsSource(data.suburbs),
                        [waterSourceId]: waterSource(data.water),
                        [parksSourceId]: parksSource(data.parks),
                        [streetsSourceId]: streetsSource(data),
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
                        ...streetLayers,
                        suburbsSelectedOutlineLayer,
                ],
        };
}

/**
 * The drawing order of layer ids, topmost last (handy in tests). Pass the
 * source layer name when street tiles are in play.
 */
export const layerOrder = (sourceLayer: string | null = null): string[] => [
        "background",
        ...suburbsBaseLayers.map((layer) => layer.id),
        ...waterLayers.map((layer) => layer.id),
        ...parksLayers.map((layer) => layer.id),
        ...suburbsHighlightLayers.map((layer) => layer.id),
        ...streetsLayers(sourceLayer).map((layer) => layer.id),
        suburbsSelectedOutlineLayer.id,
];
