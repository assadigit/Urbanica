/**
 * Stations layer: CBD and Southbank railway stations only
 * (docs/SPEC.md: "Streets and stations only in the CBD and Southbank"),
 * from Agent B's public/data/stations.geojson — Points with a `name`.
 * Small dark dots with a white halo, fading in from zoom 14 together
 * with the street detail; names arrive later still (z 15.5, see
 * Labels.tsx) so the dots stay discoverable while the view stays calm.
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import { theme } from "../../map/theme";

export const stationsSourceId = "stations" as const;

/** dots appear together with the streets they sit on (see ../streets) */
export const stationsMinZoom = 14;
/** station names: the CBD stations sit 150–250 m apart — at lower zooms
 * their labels would sit on each other and on the suburb names */
export const stationLabelMinZoom = 15.5;

export const stationsSource = (
        data: FeatureCollection | null,
): SourceSpecification => ({
        type: "geojson",
        data: data ?? {
                type: "FeatureCollection",
                features: [],
        },
});

/**
 * Station dots. The radius interpolates with zoom like the street
 * widths; the white halo keeps them readable over street lines.
 */
export const stationsLayers: LayerSpecification[] = [
        {
                id: "stations-dot",
                type: "circle",
                source: stationsSourceId,
                minzoom: stationsMinZoom,
                paint: {
                        "circle-color": theme.stationDot,
                        "circle-stroke-color": theme.stationDotCasing,
                        "circle-stroke-width": [
                                "interpolate",
                                ["linear"],
                                ["zoom"],
                                stationsMinZoom,
                                1.5,
                                16,
                                2.5,
                        ] as unknown as number,
                        "circle-radius": [
                                "interpolate",
                                ["linear"],
                                ["zoom"],
                                stationsMinZoom,
                                2.5,
                                16,
                                4.5,
                        ] as unknown as number,
                },
        },
];

export type StationPoint = {
        id: string;
        name: string;
        lng: number;
        lat: number;
};

/** Flattens B's stations into overlay-ready points; skips oddities. */
export const toStationPoints = (
        stations: FeatureCollection | null,
): StationPoint[] => {
        if (!stations) return [];
        return stations.features.flatMap((feature, index) => {
                if (feature.geometry?.type !== "Point") return [];
                const [lng, lat] = feature.geometry.coordinates;
                if (typeof lng !== "number" || typeof lat !== "number")
                        return [];
                const name = feature.properties?.name;
                if (typeof name !== "string" || name === "") return [];
                return [
                        {
                                id: `station-${index}`,
                                name,
                                lng,
                                lat,
                        },
                ];
        });
};
