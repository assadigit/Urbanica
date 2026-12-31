/**
 * Sphere maths for the measuring tools (SPEC §4). Everything is computed on a
 * sphere of radius EARTH_RADIUS_M; the error against true ground distance is
 * about 0.5 % or less. All functions are pure and take [lng, lat] degrees.
 */
import type { LngLat } from "../map/geometry";

/** Mean Earth radius in metres. */
export const EARTH_RADIUS_M = 6371008.8;

const toRad = (deg: number): number => (deg * Math.PI) / 180;
const toDeg = (rad: number): number => (rad * 180) / Math.PI;

/** Great-circle distance between two points in metres (haversine). */
export function haversine(a: LngLat, b: LngLat): number {
	const lat1 = toRad(a[1]);
	const lat2 = toRad(b[1]);
	const sinLat = Math.sin(toRad(b[1] - a[1]) / 2);
	const sinLon = Math.sin(toRad(b[0] - a[0]) / 2);
	const h =
		sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
	// h can exceed 1 by a rounding step for antipodal points
	return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Total length in metres of an open polyline (sum of consecutive segments). */
export function pathLength(points: readonly LngLat[]): number {
	let total = 0;
	for (let i = 1; i < points.length; i++) {
		total += haversine(points[i - 1], points[i]);
	}
	return total;
}

/** Perimeter in metres of a closed ring: the path plus the segment last→first. */
export function ringPerimeter(points: readonly LngLat[]): number {
	if (points.length < 2) return 0;
	const last = points[points.length - 1];
	return pathLength(points) + haversine(last, points[0]);
}

/**
 * Area in m² of a closed ring, 0 for fewer than 3 points. SPEC §4:
 * abs(sum((lon2-lon1) * (2 + sin(lat1) + sin(lat2))) * R*R / 2), angles in
 * radians, summed over every edge including last→first. The ring the caller
 * owns is never modified.
 */
export function sphericalArea(ring: readonly LngLat[]): number {
	const n = ring.length;
	if (n < 3) return 0;
	let sum = 0;
	for (let i = 0; i < n; i++) {
		const [lon1, lat1] = ring[i];
		const [lon2, lat2] = ring[(i + 1) % n];
		const dLon = toRad(lon2 - lon1);
		sum += dLon * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
	}
	return Math.abs((sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

/**
 * The initial great-circle azimuth from `a` to `b`, degrees true
 * (0 = north, 90 = east), normalised to 0–360. The toolkit round's bearing
 * pills (docs/features/toolkit/SPEC.md §4.1): matches the haversine
 * distance family, so a line along a parallel reads the honest 90.30° at
 * −37°, not the rhumb 90°.
 */
export function initialBearing(a: LngLat, b: LngLat): number {
	const lat1 = toRad(a[1]);
	const lat2 = toRad(b[1]);
	const dLon = toRad(b[0] - a[0]);
	const y = Math.sin(dLon) * Math.cos(lat2);
	const x =
		Math.cos(lat1) * Math.sin(lat2) -
		Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
	return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** The 16-point compass abbreviations, index 0 = N (§4.1). */
const COMPASS_16 = [
	"N",
	"NNE",
	"NE",
	"ENE",
	"E",
	"ESE",
	"SE",
	"SSE",
	"S",
	"SSW",
	"SW",
	"WSW",
	"W",
	"WNW",
	"NW",
	"NNW",
] as const;

export type Compass16 = (typeof COMPASS_16)[number];

/** The 16-point compass abbreviation of a bearing: round(deg / 22.5) % 16 (§4.1). */
export function compass16(bearingDeg: number): Compass16 {
	const normalised = (((bearingDeg % 360) + 360) % 360) / 22.5;
	return COMPASS_16[Math.round(normalised) % 16];
}

/**
 * The point `distanceM` metres from `origin` along a bearing given in degrees
 * from true north (0 = north, 90 = east). Standard spherical direct formula.
 */
export function destinationPoint(
	origin: LngLat,
	bearingDeg: number,
	distanceM: number,
): LngLat {
	const angular = distanceM / EARTH_RADIUS_M;
	const bearing = toRad(bearingDeg);
	const lat1 = toRad(origin[1]);
	const sinLat2 =
		Math.sin(lat1) * Math.cos(angular) +
		Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing);
	const lat2 = Math.asin(Math.min(1, Math.max(-1, sinLat2)));
	const lon2 =
		toRad(origin[0]) +
		Math.atan2(
			Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
			Math.cos(angular) - Math.sin(lat1) * sinLat2,
		);
	// keep the longitude within [-180, 180]
	const lng = ((((toDeg(lon2) + 540) % 360) + 360) % 360) - 180;
	return [lng, toDeg(lat2)];
}

/**
 * `points` vertices of the circle of `radiusM` around `centre`, starting due
 * north and going clockwise (eastwards). The first point is not repeated at
 * the end.
 */
export function circleOutline(
	centre: LngLat,
	radiusM: number,
	points = 128,
): LngLat[] {
	const outline: LngLat[] = [];
	for (let i = 0; i < points; i++) {
		outline.push(destinationPoint(centre, (360 * i) / points, radiusM));
	}
	return outline;
}

/** Sign of the turn o→a→b: positive counter-clockwise, negative clockwise, 0 collinear. */
const orientation = (o: LngLat, a: LngLat, b: LngLat): number =>
	(a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Whether p lies within the bounding box of a→b (meaningful when a, b, p are collinear). */
const onSegment = (a: LngLat, b: LngLat, p: LngLat): boolean =>
	Math.min(a[0], b[0]) <= p[0] &&
	p[0] <= Math.max(a[0], b[0]) &&
	Math.min(a[1], b[1]) <= p[1] &&
	p[1] <= Math.max(a[1], b[1]);

const samePoint = (p: LngLat, q: LngLat): boolean =>
	p[0] === q[0] && p[1] === q[1];

/** Whether two collinear, non-degenerate segments overlap over more than a point. */
const overlapsAlongLine = (
	a1: LngLat,
	a2: LngLat,
	b1: LngLat,
	b2: LngLat,
): boolean => {
	const dx = a2[0] - a1[0];
	const dy = a2[1] - a1[1];
	const lengthSq = dx * dx + dy * dy;
	// where b's ends fall along a1→a2, as fractions of that segment
	const t1 = ((b1[0] - a1[0]) * dx + (b1[1] - a1[1]) * dy) / lengthSq;
	const t2 = ((b2[0] - a1[0]) * dx + (b2[1] - a1[1]) * dy) / lengthSq;
	const start = Math.max(0, Math.min(t1, t2));
	const end = Math.min(1, Math.max(t1, t2));
	return end - start > 0;
};

/**
 * Whether the segments a1→a2 and b1→b2 intersect in the lng/lat plane.
 * True for a proper crossing, for an endpoint of one segment lying inside the
 * other, and for collinear overlap. Segments that only touch at an endpoint
 * they share return false.
 */
export function segmentsIntersect(
	a1: LngLat,
	a2: LngLat,
	b1: LngLat,
	b2: LngLat,
): boolean {
	// which side of b1→b2 the ends of a lie on, and vice versa
	const d1 = orientation(b1, b2, a1);
	const d2 = orientation(b1, b2, a2);
	const d3 = orientation(a1, a2, b1);
	const d4 = orientation(a1, a2, b2);
	const aStraddles = (d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0);
	const bStraddles = (d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0);
	if (aStraddles && bStraddles) return true;

	// Not a proper crossing: check for touching without a sign change.
	const touches =
		(d1 === 0 && onSegment(b1, b2, a1)) ||
		(d2 === 0 && onSegment(b1, b2, a2)) ||
		(d3 === 0 && onSegment(a1, a2, b1)) ||
		(d4 === 0 && onSegment(a1, a2, b2));
	if (!touches) return false;

	const aIsPoint = samePoint(a1, a2);
	const bIsPoint = samePoint(b1, b2);
	const collinear =
		!aIsPoint &&
		!bIsPoint &&
		((d1 === 0 && d2 === 0) || (d3 === 0 && d4 === 0));
	if (collinear) return overlapsAlongLine(a1, a2, b1, b2);

	// Otherwise the segments meet at a single point. That only counts when the
	// point is an end of just one of them (the other runs through it); a point
	// both segments end at is a shared vertex, not a crossing.
	const sharesEndpoint =
		samePoint(a1, b1) ||
		samePoint(a1, b2) ||
		samePoint(a2, b1) ||
		samePoint(a2, b2);
	return !sharesEndpoint;
}

/**
 * Whether the closed ring formed by `points` (last→first edge included)
 * crosses itself: any two edges that do not share a vertex intersect.
 * Always false for fewer than 4 points.
 */
export function ringSelfIntersects(points: readonly LngLat[]): boolean {
	const n = points.length;
	if (n < 4) return false;
	for (let i = 0; i < n; i++) {
		for (let j = i + 2; j < n; j++) {
			// the last edge ends where the first edge starts
			if (i === 0 && j === n - 1) continue;
			if (
				segmentsIntersect(
					points[i],
					points[(i + 1) % n],
					points[j],
					points[(j + 1) % n],
				)
			) {
				return true;
			}
		}
	}
	return false;
}
