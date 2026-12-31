import { describe, expect, it } from "vitest";
import { destinationPoint } from "../../measure/geodesy";
import {
	MAX_TILES,
	decodeTerrarium,
	profileZoom,
	tileOf,
	tilesForLine,
} from "./tiles";

/** One tile's RGBA bytes at a constant elevation. */
const flatTile = (elevation: number, size = 256): Uint8ClampedArray => {
	// invert the decode: R·256 + G + B/256 − 32768 = elevation
	let metres = elevation + 32768;
	const r = Math.floor(metres / 256);
	metres -= r * 256;
	const g = Math.floor(metres);
	const b = Math.round((metres - g) * 256);
	const data = new Uint8ClampedArray(size * size * 4);
	for (let i = 0; i < size * size; i++) {
		data[i * 4] = r;
		data[i * 4 + 1] = g;
		data[i * 4 + 2] = b;
		data[i * 4 + 3] = 255;
	}
	return data;
};

describe("decodeTerrarium (§6's vectors)", () => {
	it("decodes (0,0,0) to −32768 m", () => {
		const data = new Uint8ClampedArray(4);
		data.set([0, 0, 0, 255]);
		expect(decodeTerrarium(data, 1)[0]).toBe(-32768);
	});

	it("decodes (255,255,255) to +32768 m (the B/256 term shaves 4 mm)", () => {
		const data = new Uint8ClampedArray(4);
		data.set([255, 255, 255, 255]);
		expect(decodeTerrarium(data, 1)[0]).toBeCloseTo(32768, 0);
		expect(decodeTerrarium(data, 1)[0]).toBeLessThanOrEqual(32768);
	});

	it("decodes (128,14,0) to 14.0 m", () => {
		const data = new Uint8ClampedArray(4);
		data.set([128, 14, 0, 255]);
		expect(decodeTerrarium(data, 1)[0]).toBeCloseTo(14, 6);
	});

	it("decodes the spec's ~14 m CBD tile centre and ~45 m to the north-west", () => {
		// a grid the sampler can read: 14 m everywhere except the NW corner at 45 m
		const size = 4;
		const data = flatTile(14, size);
		// the first pixel is the NW corner: (45+32768) = 128·256 + 42.0…
		let metres = 45 + 32768;
		const r = Math.floor(metres / 256);
		metres -= r * 256;
		data[0] = r;
		data[1] = Math.floor(metres);
		data[2] = Math.round((metres - Math.floor(metres)) * 256);
		const grid = decodeTerrarium(data, size);
		expect(grid[0]).toBeCloseTo(45, 1);
		expect(grid[1]).toBeCloseTo(14, 1);
		expect(grid[size * size - 1]).toBeCloseTo(14, 1);
	});

	it("bathymetry stays negative (§4.4: the bay is shown as-is)", () => {
		const data = new Uint8ClampedArray(4);
		// −10 m: −10 + 32768 = 32758 = 127·256 + 246.0
		data.set([127, 246, 0, 255]);
		expect(decodeTerrarium(data, 1)[0]).toBeCloseTo(-10, 1);
	});
});

describe("profileZoom (§4.4)", () => {
	it("z13 under 20 km, z12 at and above", () => {
		expect(profileZoom(19_999)).toBe(13);
		expect(profileZoom(20_000)).toBe(12);
		expect(profileZoom(150_000)).toBe(12);
	});
});

describe("tileOf / tilesForLine (§4.4)", () => {
	it("puts the CBD in the spec's verified tiles: 12/3697/2513 and 13/7394/5026", () => {
		const CBD = { lng: 144.9671, lat: -37.8183 };
		expect(tileOf(CBD.lng, CBD.lat, 12)).toEqual({ x: 3697, y: 2513 });
		expect(tileOf(CBD.lng, CBD.lat, 13)).toEqual({ x: 7394, y: 5026 });
	});

	it("gathers the tiles of a line's bbox, deduplicated and row-major", () => {
		// a 3 km east line at z13 spans a few tiles
		const CBD: [number, number] = [144.9671, -37.8183];
		const east = destinationPoint(CBD, 90, 3000);
		const tiles = tilesForLine([CBD, east], 13);
		expect(tiles.length).toBeGreaterThan(1);
		expect(tiles.length).toBeLessThanOrEqual(MAX_TILES);
		const keys = new Set(tiles.map((t) => `${t.z}/${t.x}/${t.y}`));
		expect(keys.size).toBe(tiles.length);
		// row-major: y non-decreasing
		for (let i = 1; i < tiles.length; i++) {
			expect(tiles[i].y).toBeGreaterThanOrEqual(tiles[i - 1].y);
		}
	});

	it("a long line is refused past the 24-tile cap", () => {
		// a 100 km × 100 km diagonal at z12 spans ≈ 13 × 8 tiles from its bbox
		const CBD: [number, number] = [144.9671, -37.8183];
		const east = destinationPoint(CBD, 90, 100_000);
		const north = destinationPoint(east, 0, 100_000);
		expect(tilesForLine([CBD, east, north], 12).length).toBeGreaterThan(
			MAX_TILES,
		);
	});

	it("an empty line needs no tiles", () => {
		expect(tilesForLine([], 13)).toEqual([]);
	});
});
