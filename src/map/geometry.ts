/**
 * Geometry helpers for DOM overlays. Pure functions, no MapLibre involved.
 * Coordinates are [lng, lat] pairs throughout.
 */

export type Ring = number[][];
export type LngLat = [number, number];

const ringArea = (ring: Ring): number => {
	let sum = 0;
	for (let i = 0; i < ring.length - 1; i++) {
		const [x1, y1] = ring[i];
		const [x2, y2] = ring[i + 1];
		sum += x1 * y2 - x2 * y1;
	}
	return Math.abs(sum) / 2;
};

export const centroidOfRing = (ring: Ring): LngLat => {
	let x = 0;
	let y = 0;
	let area = 0;
	for (let i = 0; i < ring.length - 1; i++) {
		const [x1, y1] = ring[i];
		const [x2, y2] = ring[i + 1];
		const cross = x1 * y2 - x2 * y1;
		x += (x1 + x2) * cross;
		y += (y1 + y2) * cross;
		area += cross;
	}
	if (area === 0) return [ring[0][0], ring[0][1]];
	return [x / (3 * area), y / (3 * area)];
};

/** Ray-casting point-in-ring test; ring is closed or open, points are [lng, lat]. */
export const pointInRing = (point: LngLat, ring: Ring): boolean => {
	const [x, y] = point;
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
			inside = !inside;
	}
	return inside;
};

const distanceToSegment = (point: LngLat, a: LngLat, b: LngLat): number => {
	const [px, py] = point;
	const [ax, ay] = a;
	const [bx, by] = b;
	const dx = bx - ax;
	const dy = by - ay;
	const lengthSq = dx * dx + dy * dy;
	const t =
		lengthSq === 0
			? 0
			: Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
	const cx = ax + t * dx;
	const cy = ay + t * dy;
	return Math.hypot(px - cx, py - cy);
};

const distanceToRing = (point: LngLat, ring: Ring): number => {
	let min = Number.POSITIVE_INFINITY;
	for (let i = 0; i < ring.length - 1; i++) {
		const d = distanceToSegment(
			point,
			ring[i] as LngLat,
			ring[i + 1] as LngLat,
		);
		if (d < min) min = d;
	}
	return min;
};

/**
 * A "pole of inaccessibility" approximation: the interior point farthest
 * from the boundary, found by a coarse grid search. Falls back to the
 * centroid when the shape is too thin for the grid resolution. Used for
 * suburb name anchors so labels stay inside awkward coastal shapes.
 */
export const visualCenter = (ring: Ring, grid = 12): LngLat => {
	let minX = Number.POSITIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;
	for (const [x, y] of ring) {
		if (x < minX) minX = x;
		if (y < minY) minY = y;
		if (x > maxX) maxX = x;
		if (y > maxY) maxY = y;
	}
	let best: LngLat | null = null;
	let bestDistance = -1;
	for (let i = 0; i <= grid; i++) {
		for (let j = 0; j <= grid; j++) {
			const candidate: LngLat = [
				minX + ((maxX - minX) * i) / grid,
				minY + ((maxY - minY) * j) / grid,
			];
			if (!pointInRing(candidate, ring)) continue;
			const distance = distanceToRing(candidate, ring);
			if (distance > bestDistance) {
				bestDistance = distance;
				best = candidate;
			}
		}
	}
	return best ?? centroidOfRing(ring);
};

/** All polygon rings (outer rings only) of a Polygon or MultiPolygon feature. */
export const outerRings = (geometry: {
	type: string;
	coordinates?: unknown;
}): Ring[] => {
	if (geometry.type === "Polygon") {
		const rings = geometry.coordinates as Ring[];
		return rings.length > 0 ? [rings[0]] : [];
	}
	if (geometry.type === "MultiPolygon") {
		const polygons = geometry.coordinates as Ring[][];
		return polygons.map((polygon) => polygon[0]).filter(Boolean);
	}
	return [];
};

/** The outer ring with the largest area — where a label belongs. */
export const mainRing = (geometry: {
	type: string;
	coordinates?: unknown;
}): Ring | null => {
	const rings = outerRings(geometry);
	if (rings.length === 0) return null;
	return rings.reduce((best, ring) =>
		ringArea(ring) > ringArea(best) ? ring : best,
	);
};

/** Label anchor for a suburb feature, or null for non-polygon geometries. */
export const labelAnchor = (feature: {
	type: string;
	geometry: { type: string; coordinates?: unknown };
}): LngLat | null => {
	const ring = mainRing(feature.geometry);
	return ring ? visualCenter(ring) : null;
};
