// Locality lookup kernel (A5, refactor/a5-pipeline-kernel).
//
// The suburb join duplicated verbatim between build-detail-tiles.mjs
// (l. 204–237) and build-newcomer.mjs (l. 32–64) — verified byte-identical
// by diff in the recon — extracted as the one copy. `localityIndex` is the
// mapping half of `loadSuburbs` (the file read stays in the caller, who owns
// which config path and which serialisation it came from); `suburbOf` is
// verbatim, including the bbox prefilter (the perf that makes 546 polygons
// × 60k lookups cheap). Ring containment comes from the geo2d kernel
// (`pointInRing`, the same ray-casting loop the copies carried inline).
// The builders keep their own copies until their split PRs migrate them.
import { pointInRing } from "./geo2d.mjs";

/**
 * Index of a suburbs.geojson FeatureCollection for `suburbOf`: one entry per
 * feature with its outer rings and bbox — { name, rings, minLon, minLat,
 * maxLon, maxLat }.
 */
export function localityIndex(fc) {
	return fc.features.map((f) => {
		const g = f.geometry;
		const rings =
			g.type === "Polygon"
				? [g.coordinates[0]]
				: g.coordinates.map((p) => p[0]);
		const name = f.properties.localityName ?? f.properties.name;
		let minLon = Number.POSITIVE_INFINITY;
		let minLat = Number.POSITIVE_INFINITY;
		let maxLon = Number.NEGATIVE_INFINITY;
		let maxLat = Number.NEGATIVE_INFINITY;
		for (const ring of rings)
			for (const [x, y] of ring) {
				if (x < minLon) minLon = x;
				if (x > maxLon) maxLon = x;
				if (y < minLat) minLat = y;
				if (y > maxLat) maxLat = y;
			}
		return { name, rings, minLon, minLat, maxLon, maxLat };
	});
}

/** The first locality whose polygon contains the point, or null. */
export function suburbOf(suburbs, lon, lat) {
	for (const p of suburbs) {
		if (lon < p.minLon || lon > p.maxLon || lat < p.minLat || lat > p.maxLat)
			continue;
		for (const ring of p.rings) if (pointInRing(ring, lon, lat)) return p.name;
	}
	return null;
}
