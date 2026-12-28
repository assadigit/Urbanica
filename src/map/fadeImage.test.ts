import { describe, expect, it } from "vitest";
import {
	boxBlur,
	fadeExtent,
	fadeGridShape,
	fadeOpacity,
	outerRingsOf,
} from "./fadeImage";
import { fixtureMetroBoundary, fixtureRegionalContext } from "./fixtures";

describe("the regional fade field (CONTRACTS §5.5)", () => {
	it("is transparent at and inside the perimeter and white far outside", () => {
		expect(fadeOpacity(1)).toBe(0);
		expect(fadeOpacity(0.5)).toBe(0);
		expect(fadeOpacity(0.3)).toBe(0);
		expect(fadeOpacity(0.2)).toBeGreaterThan(0);
		expect(fadeOpacity(0.05)).toBe(1);
		expect(fadeOpacity(0)).toBe(1);
	});

	it("blurs a hard edge into a monotonic ramp with no overshoot", () => {
		const width = 64;
		const height = 8;
		const mask = new Float32Array(width * height);
		for (let y = 0; y < height; y++)
			for (let x = 0; x < width / 2; x++) mask[y * width + x] = 1;
		const blurred = boxBlur(mask, width, height, 6);
		const row = Array.from({ length: width }, (_, x) => blurred[width + x]);
		for (let x = 1; x < width; x++) expect(row[x]).toBeLessThanOrEqual(row[x - 1] + 1e-6);
		expect(row[0]).toBe(1);
		expect(row[width - 1]).toBe(0);
		expect(row[width / 2 - 1]).toBeGreaterThan(0.45);
		expect(row[width / 2]).toBeLessThan(0.55);
	});

	it("covers the regional context, capped around the metro bbox", () => {
		const extent = fadeExtent(fixtureMetroBoundary, fixtureRegionalContext);
		expect(extent).not.toBeNull();
		const [west, , east, north] = extent as [number, number, number, number];
		expect(west).toBeLessThan(144.02);
		expect(east).toBeGreaterThan(145.56 + 0.4);
		expect(north).toBeGreaterThan(-37.34 + 0.4);
		const far = fadeExtent(fixtureMetroBoundary, {
			features: [
				{
					geometry: { type: "Polygon", coordinates: [[[-140, 0], [-139, 0], [-139, 1], [-140, 0]]] },
				},
			],
		});
		expect(far?.[0]).toBeGreaterThan(144.52 - 1.25 - 0.11);
	});

	it("shapes the grid by the longer space-corrected side", () => {
		// 1° lng at 37.5°S is narrower than 1° lat once cos(lat) is applied
		expect(fadeGridShape([0, -38, 1, -37])).toEqual({ width: 152, height: 192 });
		const wide = fadeGridShape([144, -38, 146, -37]);
		expect(wide.width).toBe(192);
		expect(wide.height).toBeLessThan(192);
	});

	it("reads the outer rings of polygon and multipolygon boundaries", () => {
		expect(outerRingsOf(fixtureMetroBoundary)).toHaveLength(1);
	});
});
