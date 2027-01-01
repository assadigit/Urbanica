// 2-D geometry kernel of the data pipeline (A5, refactor/a5-pipeline-kernel).
//
// The one copy of the plane primitives the recon counted as 8 ray-casting,
// 9 bbox and 7 area copies across the builders (inventory §4): point-in-ring
// and point-in-polygons, coordinate-array and geometry bboxes, the planar
// ring area and ring centroid, and the {outer, holes} polygon view. The
// signatures follow the majority copies (build-detail-tiles/build-newcomer
// for `pointInRing(ring, lon, lat)`; lib/shared.mjs for
// `pointInPolygons(point, polygons)`; lib/geo.mjs for `polygonsOf`).
//
// One deliberate difference from lib/shared.mjs's `pointInPolygons`:
// THE KERNEL VERSION KNOWS HOLES. A point inside a hole of a polygon is NOT
// inside that polygon. `shared.pointInPolygons` (outer ring only — a point
// in a hole still matches) stays untouched in PR 1 along with its callers;
// each builder that migrates to the kernel either proves on its real data
// that no lookup point ever falls in a hole (then the switch is
// byte-identical) or keeps its current behaviour explicitly. Until then,
// nothing here is imported by a builder.
//
// Spherical helpers (shared.areaM2, geo.planarAreaM2, the walkability local
// projection) are NOT here: they answer different questions with different
// Earth models (inventory §4 lists three different radii in use) and stay
// with their owners; this module is the pure Euclidean plane.

/** Ray casting of [lon, lat] against one closed ring (boundary handling: none — GeoJSON points on an edge are degenerate data, not a case the builders treat specially today either). */
export function pointInRing(ring, lon, lat) {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		if (
			yi > lat !== yj > lat &&
			lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
		)
			inside = !inside;
	}
	return inside;
}

/**
 * Point in a list of GeoJSON Polygon/MultiPolygon geometries, hole-aware:
 * inside some outer ring and not inside any of that polygon's holes.
 * Same signature as lib/shared.mjs's `pointInPolygons`; different (correct)
 * hole behaviour — see the header note before migrating any caller.
 */
export function pointInPolygons(point, polygons) {
	const [lon, lat] = point;
	for (const g of polygons) {
		if (!g) continue;
		if (g.type === "Polygon") {
			if (inPolygon(g.coordinates, lon, lat)) return true;
		} else if (g.type === "MultiPolygon") {
			for (const p of g.coordinates) if (inPolygon(p, lon, lat)) return true;
		}
	}
	return false;
}

function inPolygon(rings, lon, lat) {
	if (!pointInRing(rings[0], lon, lat)) return false;
	for (let i = 1; i < rings.length; i++)
		if (pointInRing(rings[i], lon, lat)) return false;
	return true;
}

/** Bbox [xmin, ymin, xmax, ymax] of a raw coordinate array (any nesting depth). */
export function bboxOfCoords(coords) {
	const bbox = [Infinity, Infinity, -Infinity, -Infinity];
	const walk = (c) => {
		for (let i = 0; i < c.length; i++) {
			const p = c[i];
			if (typeof p[0] === "number") {
				if (p[0] < bbox[0]) bbox[0] = p[0];
				if (p[1] < bbox[1]) bbox[1] = p[1];
				if (p[0] > bbox[2]) bbox[2] = p[0];
				if (p[1] > bbox[3]) bbox[3] = p[1];
			} else walk(p);
		}
	};
	walk(coords);
	return bbox;
}

/** Bbox of a GeoJSON geometry (null geometry → [Inf, Inf, -Inf, -Inf], as lib/geo.mjs today). */
export function bboxOfGeometry(geometry) {
	return geometry
		? bboxOfCoords(geometry.coordinates)
		: [Infinity, Infinity, -Infinity, -Infinity];
}

/** Absolute planar (shoelace) area of one ring — the lib/arcgis.mjs `ringArea` copy. */
export function ringArea(ring) {
	let a = 0;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
		a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
	return Math.abs(a / 2);
}

/**
 * Planar centroid of one ring in coordinate space — the
 * lib/shared.mjs `centroidOfPolygon` math on a single ring, with its
 * degenerate-ring fallback (first vertex).
 */
export function centroidOfRing(ring) {
	let a = 0;
	let cx = 0;
	let cy = 0;
	for (let i = 0; i < ring.length - 1; i++) {
		const [x, y] = ring[i];
		const [x2, y2] = ring[i + 1];
		const f = x * y2 - x2 * y;
		a += f;
		cx += (x + x2) * f;
		cy += (y + y2) * f;
	}
	if (a === 0) return ring[0].slice();
	a *= 0.5;
	return [cx / (6 * a), cy / (6 * a)];
}

/** Polygons of a geometry as [{outer, holes}] in data order — lib/geo.mjs's `polygonsOf`. */
export function polygonsOf(geometry) {
	if (!geometry) return [];
	if (geometry.type === "Polygon")
		return [
			{ outer: geometry.coordinates[0], holes: geometry.coordinates.slice(1) },
		];
	if (geometry.type === "MultiPolygon")
		return geometry.coordinates.map((p) => ({
			outer: p[0],
			holes: p.slice(1),
		}));
	return [];
}
