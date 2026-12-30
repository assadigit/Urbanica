import { describe, expect, it } from "vitest";
import type { LngLat } from "../../map/geometry";
import { destinationPoint, haversine } from "../../measure/geodesy";
import { tileKey, type TileGrid } from "./tiles";
import {
	elevationAt,
	pointAtDistance,
	profileStats,
	sampleProfile,
	sampleStep,
} from "./profile";

/** A tile grid with a synthetic ramp: elevation = base + slope·(pxX + pxY). */
const rampTile = (
	z: number,
	x: number,
	y: number,
	base: number,
	slope: number,
): TileGrid => {
	const elevations = new Float32Array(256 * 256);
	for (let py = 0; py < 256; py++) {
		for (let px = 0; px < 256; px++) {
			elevations[py * 256 + px] = base + slope * (px + py);
		}
	}
	return { z, x, y, elevations };
};

const tilesOf = (grids: TileGrid[]): Map<string, TileGrid> =>
	new Map(grids.map((grid) => [tileKey(grid), grid]));

describe("sampleStep (§4.4)", () => {
	it("is min(30 m, length/200)", () => {
		expect(sampleStep(100_000)).toBe(30);
		expect(sampleStep(2_000)).toBe(10);
		expect(sampleStep(1_000)).toBe(5);
	});
});

describe("elevationAt", () => {
	it("reads the pixel value at the tile centre exactly", () => {
		const grid = rampTile(13, 7394, 5026, 100, 1);
		const tiles = tilesOf([grid]);
		// the exact centre of the tile maps to pixel (128, 128) → 100 + 256
		const centre = pixelToLngLat(13, 7394, 5026, 128.0, 128.0);
		expect(elevationAt(centre[0], centre[1], 13, tiles)).toBeCloseTo(356, 3);
	});

	it("interpolates bilinearly between pixels", () => {
		const grid = rampTile(13, 7394, 5026, 100, 1);
		const tiles = tilesOf([grid]);
		const half = pixelToLngLat(13, 7394, 5026, 128.5, 128.0);
		// between pixel 128 (356) and 129 (357) → 356.5
		expect(elevationAt(half[0], half[1], 13, tiles)).toBeCloseTo(356.5, 2);
	});

	it("returns null where no tile covers", () => {
		const grid = rampTile(13, 7394, 5026, 100, 1);
		const tiles = tilesOf([grid]);
		expect(elevationAt(0, 0, 13, tiles)).toBeNull();
	});
});

describe("pointAtDistance", () => {
	const line: LngLat[] = [
		[144.9, -37.8],
		destinationPoint([144.9, -37.8], 90, 1000),
	];

	it("returns the ends at 0 and the total, interpolates between", () => {
		const cum = [0, haversine(line[0], line[1])];
		expect(pointAtDistance(line, cum, 0)).toEqual(line[0]);
		expect(pointAtDistance(line, cum, cum[1])).toEqual(line[1]);
		const middle = pointAtDistance(line, cum, cum[1] / 2);
		expect(middle[0]).toBeCloseTo((line[0][0] + line[1][0]) / 2, 5);
		expect(middle[1]).toBeCloseTo(line[0][1], 5);
	});

	it("clamps beyond the ends", () => {
		const cum = [0, 1000];
		expect(pointAtDistance(line, cum, -5)).toEqual(line[0]);
		expect(pointAtDistance(line, cum, 5000)).toEqual(line[1]);
	});
});

describe("sampleProfile", () => {
	it("walks the line at the step and includes the end", () => {
		const CBD: LngLat = [144.9671, -37.8183];
		const east = destinationPoint(CBD, 90, 100);
		const grid = rampTile(13, 7394, 5026, 50, 0);
		const tiles = tilesOf([grid]);
		const samples = sampleProfile([CBD, east], tiles, 30);
		// 100 m at 30 m steps: 0, 30, 60, 90, + the end (100)
		expect(samples.length).toBeGreaterThanOrEqual(4);
		expect(samples[0].distance).toBe(0);
		expect(samples[samples.length - 1].distance).toBeCloseTo(100, 3);
		// a flat tile: every sample is 50 m
		for (const sample of samples) expect(sample.elevation).toBe(50);
	});

	it("drops samples no tile covers (never a partial profile)", () => {
		const CBD: LngLat = [144.9671, -37.8183];
		const east = destinationPoint(CBD, 90, 100);
		// a tile from the other side of the world
		const tiles = tilesOf([rampTile(13, 0, 0, 50, 0)]);
		expect(sampleProfile([CBD, east], tiles, 30)).toEqual([]);
	});

	it("needs two points", () => {
		expect(sampleProfile([[144.9, -37.8]], new Map(), 30)).toEqual([]);
		expect(sampleProfile([], new Map(), 30)).toEqual([]);
	});
});

describe("profileStats (§4.4)", () => {
	it("derives distance, min, max, ascent and descent", () => {
		const stats = profileStats([
			{ distance: 0, elevation: 10 },
			{ distance: 30, elevation: 20 },
			{ distance: 60, elevation: 15 },
			{ distance: 90, elevation: 30 },
		]);
		expect(stats).toEqual({
			distance: 90,
			min: 10,
			max: 30,
			ascent: 25, // +10, +15
			descent: 5, // −5
		});
	});

	it("flat and empty profiles stay honest", () => {
		expect(profileStats([{ distance: 0, elevation: 7 }])).toEqual({
			distance: 0,
			min: 7,
			max: 7,
			ascent: 0,
			descent: 0,
		});
		expect(profileStats([])).toEqual({
			distance: 0,
			min: 0,
			max: 0,
			ascent: 0,
			descent: 0,
		});
	});

	it("keeps bathymetry negative", () => {
		const stats = profileStats([
			{ distance: 0, elevation: 5 },
			{ distance: 100, elevation: -12 },
		]);
		expect(stats.min).toBe(-12);
		expect(stats.descent).toBe(17);
	});
});

/* ---- helpers ----------------------------------------------------------- */

/** The lng/lat of a fractional pixel position inside a tile (inverse Web Mercator). */
function pixelToLngLat(
	z: number,
	tileX: number,
	tileY: number,
	px: number,
	py: number,
): LngLat {
	const n = 2 ** z;
	const worldX = tileX + px / 256;
	const worldY = tileY + py / 256;
	const lng = (worldX / n) * 360 - 180;
	const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * worldY) / n)));
	return [lng, (latRad * 180) / Math.PI];
}
