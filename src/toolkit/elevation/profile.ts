/**
 * The profile sampler and stats (§4.4): walk the drawn line at
 * min(30 m, length/200) intervals — the position interpolated linearly
 * along the path by great-circle distance, the elevation bilinear between
 * tile pixels — and derive distance, min, max, ascent and descent.
 *
 * Pure maths over fetched tile grids; the fetch orchestration
 * (`buildProfile`) lives here too, on top of tiles.ts.
 */
import type { LngLat } from "../../map/geometry";
import { haversine, pathLength } from "../../measure/geodesy";
import {
	MAX_TILES,
	fetchTiles,
	profileZoom,
	tileKey,
	tilesForLine,
	type TileGrid,
} from "./tiles";

export type ProfileSample = {
	/** cumulative ground distance along the line, metres */
	distance: number;
	/** elevation, metres (negative is bathymetry, shown as-is) */
	elevation: number;
};

export type ProfileStats = {
	distance: number;
	min: number;
	max: number;
	ascent: number;
	descent: number;
};

export type ProfileResult =
	| { kind: "ready"; samples: ProfileSample[]; stats: ProfileStats }
	| { kind: "tooLong" }
	| { kind: "unavailable" };

/** The sample step: min(30 m, length/200) (§4.4). */
export const sampleStep = (lengthM: number): number =>
	lengthM > 0 ? Math.min(30, lengthM / 200) : 30;

/** The tile grid covering a lng/lat, from the fetched set (null when absent). */
const gridAt = (
	lng: number,
	lat: number,
	z: number,
	tiles: Map<string, TileGrid>,
): { grid: TileGrid; px: number; py: number } | null => {
	const n = 2 ** z;
	const worldX = ((lng + 180) / 360) * n * 256;
	const latRad = (lat * Math.PI) / 180;
	const worldY =
		((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
		n *
		256;
	const x = Math.floor(worldX / 256);
	const y = Math.floor(worldY / 256);
	const grid = tiles.get(tileKey({ z, x, y }));
	if (!grid) return null;
	return { grid, px: worldX - x * 256, py: worldY - y * 256 };
};

/**
 * The elevation at a lng/lat: bilinear between tile pixels, clamped at the
 * tile's edges (a neighbouring tile would refine the border row; the
 * step is 30 m, far above one pixel's ~20 m at z13 — the seam is under a
 * metre). Null when no fetched tile covers the point.
 */
export function elevationAt(
	lng: number,
	lat: number,
	z: number,
	tiles: Map<string, TileGrid>,
): number | null {
	const at = gridAt(lng, lat, z, tiles);
	if (!at) return null;
	const { grid, px, py } = at;
	const size = 256;
	const x0 = clampIndex(Math.floor(px), size);
	const y0 = clampIndex(Math.floor(py), size);
	const x1 = clampIndex(x0 + 1, size);
	const y1 = clampIndex(y0 + 1, size);
	const fx = px - Math.floor(px);
	const fy = py - Math.floor(py);
	const e00 = grid.elevations[y0 * size + x0];
	const e10 = grid.elevations[y0 * size + x1];
	const e01 = grid.elevations[y1 * size + x0];
	const e11 = grid.elevations[y1 * size + x1];
	const top = e00 + (e10 - e00) * fx;
	const bottom = e01 + (e11 - e01) * fx;
	return top + (bottom - top) * fy;
}

const clampIndex = (n: number, size: number): number =>
	Math.min(size - 1, Math.max(0, n));

/** The position `d` metres along the path, interpolated linearly. */
export function pointAtDistance(
	points: readonly LngLat[],
	cumulative: readonly number[],
	d: number,
): LngLat {
	const total = cumulative[cumulative.length - 1];
	if (d <= 0) return points[0];
	if (d >= total) return points[points.length - 1];
	let i = 1;
	while (cumulative[i] < d) i++;
	const d0 = cumulative[i - 1];
	const d1 = cumulative[i];
	const t = (d - d0) / (d1 - d0);
	const a = points[i - 1];
	const b = points[i];
	return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * Sample the line every `stepM` metres (the last point included). A sample
 * whose position no fetched tile covers is dropped — the caller treats an
 * empty result as unavailable.
 */
export function sampleProfile(
	points: readonly LngLat[],
	tiles: Map<string, TileGrid>,
	stepM: number,
): ProfileSample[] {
	if (points.length < 2 || !(stepM > 0)) return [];
	const z = [...tiles.keys()][0]?.split("/")[0];
	const zoom = z ? Number.parseInt(z, 10) : 13;
	const cumulative: number[] = [0];
	for (let i = 1; i < points.length; i++) {
		cumulative.push(cumulative[i - 1] + haversine(points[i - 1], points[i]));
	}
	const total = cumulative[cumulative.length - 1];
	const samples: ProfileSample[] = [];
	for (let d = 0; d < total; d += stepM) {
		const at = pointAtDistance(points, cumulative, d);
		const elevation = elevationAt(at[0], at[1], zoom, tiles);
		if (elevation == null) continue;
		samples.push({ distance: d, elevation });
	}
	// the line's end, always
	const end = points[points.length - 1];
	const endElevation = elevationAt(end[0], end[1], zoom, tiles);
	if (endElevation != null && samples[samples.length - 1]?.distance !== total) {
		samples.push({ distance: total, elevation: endElevation });
	}
	return samples;
}

/** Distance, min, max, ascent, descent (§4.4). */
export function profileStats(samples: readonly ProfileSample[]): ProfileStats {
	if (samples.length === 0) {
		return { distance: 0, min: 0, max: 0, ascent: 0, descent: 0 };
	}
	let min = Number.POSITIVE_INFINITY;
	let max = Number.NEGATIVE_INFINITY;
	let ascent = 0;
	let descent = 0;
	let previous = samples[0].elevation;
	for (const sample of samples) {
		min = Math.min(min, sample.elevation);
		max = Math.max(max, sample.elevation);
		const delta = sample.elevation - previous;
		if (delta > 0) ascent += delta;
		else descent -= delta;
		previous = sample.elevation;
	}
	return {
		distance: samples[samples.length - 1].distance,
		min,
		max,
		ascent,
		descent,
	};
}

/**
 * The full fetch-and-sample pipeline for a finished line (§4.4): choose
 * the zoom from the length, refuse lines needing more than MAX_TILES
 * tiles, fetch (session-cached), sample, and derive the stats. Any tile
 * failure or an empty sample set is "unavailable" — never a partial
 * profile.
 */
export async function buildProfile(
	points: readonly LngLat[],
): Promise<ProfileResult> {
	const length = pathLength(points);
	const zoom = profileZoom(length);
	const coords = tilesForLine(points, zoom);
	if (coords.length > MAX_TILES) return { kind: "tooLong" };
	try {
		const tiles = await fetchTiles(coords);
		const samples = sampleProfile(points, tiles, sampleStep(length));
		if (samples.length === 0) return { kind: "unavailable" };
		return { kind: "ready", samples, stats: profileStats(samples) };
	} catch {
		return { kind: "unavailable" };
	}
}
