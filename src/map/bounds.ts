/**
 * Opening view helpers. The map opens on inner Melbourne: every suburb
 * polygon flagged `inner: true` (see src/core/contracts.ts SuburbProps)
 * frames the initial bounds.
 */
import type { FeatureCollection } from "geojson";
import type { LngLatBoundsLike } from "maplibre-gl";
import type { SuburbProps } from "../core/contracts";

/** Two corners: [west, south] and [east, north]. */
export type Corners = [[number, number], [number, number]];

/** Bounding box covering the given features. */
export function boundsOf(
        features: FeatureCollection,
        predicate: (properties: Record<string, unknown>) => boolean = () => true,
): Corners | null {
        let west: number | null = null;
        let south: number | null = null;
        let east: number | null = null;
        let north: number | null = null;
        for (const feature of features.features) {
                if (feature.properties && !predicate(feature.properties)) continue;
                const rings: number[][][] = [];
                if (feature.geometry?.type === "Polygon")
                        rings.push(...(feature.geometry.coordinates as number[][][]));
                if (feature.geometry?.type === "MultiPolygon") {
                        for (const polygon of feature.geometry.coordinates as number[][][][])
                                rings.push(...polygon);
                }
                for (const ring of rings) {
                        for (const [lng, lat] of ring) {
                                if (west === null || lng < west) west = lng;
                                if (east === null || lng > east) east = lng;
                                if (south === null || lat < south) south = lat;
                                if (north === null || lat > north) north = lat;
                        }
                }
        }
        if (west === null || south === null || east === null || north === null)
                return null;
        return [
                [west, south],
                [east, north],
        ];
}

/**
 * Bounds of the inner suburbs for the opening view. When no feature is
 * flagged inner (or ids are missing), the full extent is used so the map
 * still opens somewhere sensible.
 */
export function openingBounds(
        suburbs: FeatureCollection,
): LngLatBoundsLike | null {
        const inner = boundsOf(
                suburbs,
                (properties) => (properties as Partial<SuburbProps>).inner === true,
        );
        return inner ?? boundsOf(suburbs);
}

/** Web-mercator y fraction (0 = north pole, 1 = south pole) for a latitude. */
export const mercatorY = (lat: number): number => {
        const clamped = Math.max(-85.05, Math.min(85.05, lat));
        const rad = (clamped * Math.PI) / 180;
        return (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2;
};

/** Latitude for a web-mercator y fraction — the inverse of mercatorY. */
export const unmercatorY = (y: number): number => {
        const clamped = Math.max(0, Math.min(1, y));
        const rad = Math.atan(Math.sinh(Math.PI * (1 - 2 * clamped)));
        return (rad * 180) / Math.PI;
};

/**
 * The opening camera: the natural zoom fits the inner bbox into the
 * effective viewport, but is not allowed below `floorZoom` — fitting all
 * 35 inner suburbs on a desktop otherwise opens at ~z11.4 with the whole
 * metropolitan area in frame and outer labels crowding the inner ones.
 * The floor keeps the opening an inner-Melbourne view; panning and
 * zooming out still reveal the whole metro (minZoom 8 on the Map).
 *
 * Returns a center + zoom for initialViewState instead of fitBounds.
 */
export function openingCamera(
        suburbs: FeatureCollection,
        viewport: { width: number; height: number },
        floorZoom: number,
): { center: [number, number]; zoom: number } | null {
        const bounds =
                boundsOf(
                        suburbs,
                        (properties) => (properties as Partial<SuburbProps>).inner === true,
                ) ?? boundsOf(suburbs);
        if (!bounds) return null;
        const [[west, south], [east, north]] = bounds;
        const lngSpan = east - west;
        const latSpan = Math.abs(mercatorY(north) - mercatorY(south));
        // world px per zoom level is 512; fit both dimensions
        const zoomForWidth = Math.log2((viewport.width * 360) / (512 * lngSpan));
        const zoomForHeight = Math.log2(viewport.height / (512 * latSpan));
        const fit = Math.min(zoomForWidth, zoomForHeight);
        return {
                center: [(west + east) / 2, (south + north) / 2],
                zoom: Math.min(Math.max(fit, floorZoom), 16),
        };
}
