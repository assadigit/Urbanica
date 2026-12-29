/**
 * Station names as a DOM overlay. The station DOTS now come from the
 * detail tiles' pois layer (`detail-stop-station`, src/layers/detail —
 * the old `stations-dot` layer and the `stations` GeoJSON source are
 * gone); this module keeps the flattening the DOM overlay needs until
 * the native station labels of Session 2 replace it.
 */
import type { FeatureCollection } from "geojson";

/** station names: the CBD stations sit 150–250 m apart — at lower zooms
 * their labels would sit on each other and on the suburb names */
export const stationLabelMinZoom = 15.5;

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
