/**
 * Opening view helpers. The map opens on inner Melbourne: every suburb
 * polygon flagged `inner: true` (see src/core/contracts.ts SuburbProps)
 * frames the initial bounds.
 */
import type { FeatureCollection } from "geojson";
import type { LngLatBoundsLike } from "maplibre-gl";
import type { SuburbProps } from "../core/contracts";

/** Bounding box [[west, south], [east, north]] covering the given features. */
export function boundsOf(
	features: FeatureCollection,
	predicate: (properties: Record<string, unknown>) => boolean = () => true,
): LngLatBoundsLike | null {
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
