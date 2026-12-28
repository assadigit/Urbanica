import { describe, expect, it } from "vitest";
import {
	centroidOfRing,
	labelAnchor,
	pointInRing,
	visualCenter,
} from "./geometry";

const square: number[][] = [
	[0, 0],
	[10, 0],
	[10, 10],
	[0, 10],
	[0, 0],
];

describe("centroidOfRing", () => {
	it("returns the middle of a symmetric ring", () => {
		expect(centroidOfRing(square)).toEqual([5, 5]);
	});
});

describe("pointInRing", () => {
	it("knows inside from outside", () => {
		expect(pointInRing([5, 5], square)).toBe(true);
		expect(pointInRing([15, 5], square)).toBe(false);
	});
});

describe("visualCenter", () => {
	it("picks an interior point away from the boundary", () => {
		const center = visualCenter(square);
		expect(pointInRing(center, square)).toBe(true);
		// comfortably inside, not hugging an edge
		expect(center[0]).toBeGreaterThan(2);
		expect(center[0]).toBeLessThan(8);
	});

	it("falls back to the centroid for degenerate rings", () => {
		const line: number[][] = [
			[0, 0],
			[4, 4],
			[8, 8],
		];
		// no interior at all; should still return a usable anchor
		const center = visualCenter(line);
		expect(Number.isFinite(center[0])).toBe(true);
		expect(Number.isFinite(center[1])).toBe(true);
	});
});

describe("labelAnchor", () => {
	it("uses the largest ring of a MultiPolygon", () => {
		const feature = {
			type: "Feature",
			geometry: {
				type: "MultiPolygon",
				coordinates: [
					[
						[
							[0, 0],
							[1, 0],
							[1, 1],
							[0, 0],
						],
					], // tiny triangle-ish ring
					[
						[
							[10, 10],
							[20, 10],
							[20, 20],
							[10, 20],
							[10, 10],
						],
					], // big square
				],
			},
		} as Parameters<typeof labelAnchor>[0];
		const anchor = labelAnchor(feature);
		expect(anchor).not.toBeNull();
		expect(anchor?.[0]).toBeGreaterThan(10);
		expect(anchor?.[0]).toBeLessThan(20);
	});

	it("returns null for line geometries", () => {
		const feature = {
			type: "Feature",
			geometry: {
				type: "LineString",
				coordinates: [
					[0, 0],
					[1, 1],
				],
			},
		} as Parameters<typeof labelAnchor>[0];
		expect(labelAnchor(feature)).toBeNull();
	});

	it("uses only the outer ring of a Polygon (holes ignored), finite coords", () => {
		const feature = {
			type: "Feature",
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[0, 0],
						[10, 0],
						[10, 10],
						[0, 10],
						[0, 0],
					],
					[
						[4, 4],
						[6, 4],
						[6, 6],
						[4, 4],
					], // hole; anchor must still be a finite lng/lat pair
				],
			},
		} as Parameters<typeof labelAnchor>[0];
		const anchor = labelAnchor(feature);
		expect(anchor).not.toBeNull();
		expect(Number.isFinite(anchor?.[0])).toBe(true);
		expect(Number.isFinite(anchor?.[1])).toBe(true);
		expect(anchor?.[0]).toBeGreaterThan(0);
		expect(anchor?.[0]).toBeLessThan(10);
	});
});
