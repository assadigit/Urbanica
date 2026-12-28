/**
 * Streets layer: CBD and Southbank street detail only (docs/SPEC.md),
 * fading in from zoom 14 so the opening overview stays calm. White
 * casings over a soft gray centre line give the classic readable street
 * look.
 *
 * Two source shapes are supported: Agent B's vector tiles
 * (public/data/streets/{z}/{x}/{y}.pbf + metadata.json — see
 * src/map/data.ts `StreetTiles`) and a plain GeoJSON collection (the
 * sample stand-in). `bounds` stays on the tile source so no tile is ever
 * requested outside the CBD box (the SPA fallback answers unknown paths
 * with 200 HTML, which is not a tile).
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import type { StreetTiles } from "../../map/data";
import { theme } from "../../map/theme";

export const streetsSourceId = "streets" as const;
/**
 * Streets fade in from zoom 14: the opening view (inner Melbourne fits at
 * ~13.3 with real data) stays the calm overview of the concept art, and
 * street detail arrives once the user zooms towards the CBD. B's tiles
 * start at zoom 13, so tiles are already in place when the layer appears.
 */
export const streetsMinZoom = 14;

export const streetsSource = (streets: {
        streetTiles: StreetTiles | null;
        streets: FeatureCollection | null;
}): SourceSpecification =>
        streets.streetTiles
                ? {
                                type: "vector",
                                tiles: [streets.streetTiles.template],
                                // never fetch outside the CBD box (see header note)
                                bounds: streets.streetTiles.bounds,
                                minzoom: streets.streetTiles.minzoom,
                                maxzoom: streets.streetTiles.maxzoom,
                        }
                : {
                                type: "geojson",
                                data: streets.streets ?? {
                                        type: "FeatureCollection",
                                        features: [],
                                },
                        };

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
/**
 * Street line layers. `sourceLayer` is set only for tile sources — a
 * "source-layer" on a GeoJSON source would make the style invalid.
 */
export const streetsLayers = (sourceLayer: string | null): LayerSpecification[] => {
        const sourceLayerProps =
                sourceLayer === null ? {} : { "source-layer": sourceLayer };
        return [
                {
                        id: "streets-casing",
                        type: "line",
                        source: streetsSourceId,
                        ...sourceLayerProps,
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
                        ...sourceLayerProps,
                        minzoom: streetsMinZoom,
                        layout: { "line-cap": "round", "line-join": "round" },
                        paint: {
                                "line-color": theme.street,
                                "line-width": lineWidth as unknown as number,
                        },
                },
        ];
};
