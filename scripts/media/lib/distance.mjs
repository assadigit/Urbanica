/**
 * Geometry helpers for the media lane (Agent F, scripts/media): the centroid
 * of a suburb polygon, the haversine distance and the 8-point compass
 * direction from the CBD. Pure functions, no network, no dependencies.
 *
 * Coordinates are GeoJSON WGS84 [longitude, latitude] pairs.
 */

/** Mean Earth radius used for every distance (km). */
export const EARTH_RADIUS_KM = 6371;

/** Mirrors the `COMPASS` enum in src/media/schema.ts; build-facts.test.mjs asserts the two are equal. */
export const COMPASS = Object.freeze([
	"north",
	"north-east",
	"east",
	"south-east",
	"south",
	"south-west",
	"west",
	"north-west",
]);

const RAD = Math.PI / 180;

/** Polygon parts of a GeoJSON Polygon or MultiPolygon as [{ outer, holes }] (rings in data order). */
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

/** Signed shoelace area and the centroid of a closed ring on a plane (orientation independent). */
function ringMoment(ring) {
	let a = 0;
	let cx = 0;
	let cy = 0;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [x, y] = ring[i];
		const [xj, yj] = ring[j];
		const cross = x * yj - xj * y;
		a += cross;
		cx += (x + xj) * cross;
		cy += (y + yj) * cross;
	}
	const area = a / 2;
	if (area === 0) return { area: 0, cx: ring[0][0], cy: ring[0][1] };
	return { area, cx: cx / (6 * area), cy: cy / (6 * area) };
}

function boundsOf(parts) {
	let xmin = Infinity;
	let ymin = Infinity;
	let xmax = -Infinity;
	let ymax = -Infinity;
	for (const { outer } of parts) {
		for (const [x, y] of outer) {
			if (x < xmin) xmin = x;
			if (x > xmax) xmax = x;
			if (y < ymin) ymin = y;
			if (y > ymax) ymax = y;
		}
	}
	return [xmin, ymin, xmax, ymax];
}

/**
 * Area-weighted centroid of a Polygon or MultiPolygon (holes subtracted),
 * computed on a local equirectangular projection around the bounding-box
 * centre: longitudes are scaled by cos(mean latitude) so the result does not
 * depend on the longitude-degree compression at Melbourne's latitude.
 * Returns [longitude, latitude], or null for an empty or zero-area geometry.
 */
export function centroid(geometry) {
	const parts = polygonsOf(geometry);
	if (!parts.length) return null;
	const [xmin, ymin, xmax, ymax] = boundsOf(parts);
	const lon0 = (xmin + xmax) / 2;
	const lat0 = (ymin + ymax) / 2;
	const k = Math.cos(lat0 * RAD);
	let total = 0;
	let sx = 0;
	let sy = 0;
	for (const { outer, holes } of parts) {
		const project = ([lon, lat]) => [(lon - lon0) * k, lat];
		for (const [ring, sign] of [[outer, 1], ...holes.map((h) => [h, -1])]) {
			const { area, cx, cy } = ringMoment(ring.map(project));
			const weight = Math.abs(area);
			total += sign * weight;
			sx += sign * weight * cx;
			sy += sign * weight * cy;
		}
	}
	if (total <= 0) return null;
	return [lon0 + sx / (total * k), sy / total];
}

/** Great-circle distance between two [lon, lat] points (haversine), in km. */
export function haversineKm(a, b, radius = EARTH_RADIUS_KM) {
	const dLat = (b[1] - a[1]) * RAD;
	const dLon = (b[0] - a[0]) * RAD;
	const h =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
	return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from `from` to `to` in degrees, 0–360 clockwise from true north (0 for the same point: callers test the distance, not the bearing). */
export function bearingDegrees(from, to) {
	const lat1 = from[1] * RAD;
	const lat2 = to[1] * RAD;
	const dLon = (to[0] - from[0]) * RAD;
	const y = Math.sin(dLon) * Math.cos(lat2);
	const x =
		Math.cos(lat1) * Math.sin(lat2) -
		Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
	return (Math.atan2(y, x) / RAD + 360) % 360;
}

/**
 * 8-point compass label for a bearing in degrees. The sectors are 45° wide
 * and centred on north, north-east, …; a bearing exactly on a boundary
 * (22.5°, 67.5°, …) belongs to the clockwise neighbour of that boundary.
 */
export function compassDirection(bearing) {
	const turns = Math.round((((bearing % 360) + 360) % 360) / 45) % 8;
	return COMPASS[turns];
}

/**
 * Straight-line distance (km, rounded to the nearest integer) and compass
 * direction between the centroids of two polygon geometries. `direction` is
 * omitted when the two centroids coincide (a suburb compared with itself).
 * Returns null when either centroid cannot be computed.
 */
export function distanceAndDirection(from, to) {
	const a = centroid(from);
	const b = centroid(to);
	if (!a || !b) return null;
	const km = haversineKm(a, b);
	const out = { distanceKm: Math.round(km) };
	if (km > 0) out.direction = compassDirection(bearingDegrees(a, b));
	return out;
}
