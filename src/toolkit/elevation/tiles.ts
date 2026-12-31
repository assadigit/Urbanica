/**
 * The terrarium DEM client (§4.4): fetch, decode and cache the elevation
 * tiles a profile line needs.
 *
 * Source, verified live on 30 December 2026 (see PROGRESS.md):
 * https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png —
 * public, keyless, `Access-Control-Allow-Origin: *` on GET (HEAD does not
 * return CORS headers — never re-test with HEAD). 256×256 PNGs; elevation
 * = R·256 + G + B/256 − 32768 metres per pixel. Water is bathymetry —
 * negative values in the bay are correct and shown as-is.
 *
 * Tiles are kept in a session Map (memory only, §2): a redraw of the same
 * area never refetches.
 */
import type { LngLat } from "../../map/geometry";

export const TERRARIUM_ENDPOINT =
	"https://s3.amazonaws.com/elevation-tiles-prod/terrarium";

/** z13 for lines under 20 km, z12 above (§4.4). */
export function profileZoom(lengthM: number): 12 | 13 {
	return lengthM < 20_000 ? 13 : 12;
}

/** At most this many tiles per profile; more is refused (§4.4). */
export const MAX_TILES = 24;

export type TileCoord = { z: number; x: number; y: number };

/** A decoded tile: a 256×256 grid of elevations, metres. */
export type TileGrid = TileCoord & {
	elevations: Float32Array;
};

const clamp = (n: number, min: number, max: number): number =>
	Math.min(max, Math.max(min, n));

/** The tile a lng/lat falls in at zoom `z` (Web Mercator, clamped). */
export function tileOf(
	lng: number,
	lat: number,
	z: number,
): { x: number; y: number } {
	const n = 2 ** z;
	const x = Math.floor(((lng + 180) / 360) * n);
	const latRad = (lat * Math.PI) / 180;
	const y = Math.floor(
		((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
	);
	return { x: clamp(x, 0, n - 1), y: clamp(y, 0, n - 1) };
}

/**
 * The tiles intersecting the line's bounding box, deduplicated and in a
 * stable order (row-major) — the tile set a profile needs.
 */
export function tilesForLine(
	points: readonly LngLat[],
	z: number,
): TileCoord[] {
	if (points.length === 0) return [];
	let minLng = Number.POSITIVE_INFINITY;
	let maxLng = Number.NEGATIVE_INFINITY;
	let minLat = Number.POSITIVE_INFINITY;
	let maxLat = Number.NEGATIVE_INFINITY;
	for (const [lng, lat] of points) {
		minLng = Math.min(minLng, lng);
		maxLng = Math.max(maxLng, lng);
		minLat = Math.min(minLat, lat);
		maxLat = Math.max(maxLat, lat);
	}
	const a = tileOf(minLng, maxLat, z); // the bbox's north-west
	const b = tileOf(maxLng, minLat, z); // …and its south-east
	const tiles: TileCoord[] = [];
	for (let y = a.y; y <= b.y; y++) {
		for (let x = a.x; x <= b.x; x++) {
			tiles.push({ z, x, y });
		}
	}
	return tiles;
}

const tileKey = (tile: TileCoord): string => `${tile.z}/${tile.x}/${tile.y}`;

/**
 * Terrarium decode (§4.4): elevation = R·256 + G + B/256 − 32768 metres.
 * Takes the RGBA bytes of one tile row-major (256×256) and returns the
 * elevation grid. Pure — the test vectors live beside this file.
 */
export function decodeTerrarium(
	rgba: Uint8ClampedArray | Uint8Array,
	size = 256,
): Float32Array {
	const elevations = new Float32Array(size * size);
	for (let i = 0; i < size * size; i++) {
		const r = rgba[i * 4];
		const g = rgba[i * 4 + 1];
		const b = rgba[i * 4 + 2];
		elevations[i] = r * 256 + g + b / 256 - 32768;
	}
	return elevations;
}

/** The session cache — memory only, one grid per tile (§2, §4.4). */
export const tileCache = new Map<string, TileGrid>();

const TILE_PNG_SIZE = 256;

/**
 * Fetch and decode one tile, through the cache. Browser-only (fetch +
 * createImageBitmap + canvas 2D); the decode maths itself is pure and
 * unit-tested, and the endpoint behaviour is covered by the e2e gate.
 */
export async function fetchTile(
	coord: TileCoord,
	cache: Map<string, TileGrid> = tileCache,
): Promise<TileGrid> {
	const key = tileKey(coord);
	const cached = cache.get(key);
	if (cached) return cached;
	const response = await fetch(
		`${TERRARIUM_ENDPOINT}/${coord.z}/${coord.x}/${coord.y}.png`,
		{ mode: "cors" },
	);
	if (!response.ok) throw new Error(`tile ${key}: HTTP ${response.status}`);
	const blob = await response.blob();
	const bitmap = await createImageBitmap(blob);
	const canvas = document.createElement("canvas");
	canvas.width = TILE_PNG_SIZE;
	canvas.height = TILE_PNG_SIZE;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("canvas 2d unavailable");
	ctx.drawImage(bitmap, 0, 0);
	const image = ctx.getImageData(0, 0, TILE_PNG_SIZE, TILE_PNG_SIZE);
	const grid: TileGrid = { ...coord, elevations: decodeTerrarium(image.data) };
	cache.set(key, grid);
	return grid;
}

/** Fetch every tile (already-cached ones resolve from memory). */
export async function fetchTiles(
	coords: readonly TileCoord[],
	cache: Map<string, TileGrid> = tileCache,
): Promise<Map<string, TileGrid>> {
	const grids = new Map<string, TileGrid>();
	for (const coord of coords) {
		const grid = await fetchTile(coord, cache);
		grids.set(tileKey(grid), grid);
	}
	return grids;
}

export { tileKey };
