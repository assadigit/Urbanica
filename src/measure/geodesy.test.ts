import { describe, expect, it } from "vitest";
import {
	EARTH_RADIUS_M,
	circleOutline,
	compass16,
	destinationPoint,
	haversine,
	initialBearing,
	pathLength,
	ringPerimeter,
	ringSelfIntersects,
	segmentsIntersect,
	sphericalArea,
} from "./geodesy";

const square: [number, number][] = [
	[144.96, -37.82],
	[144.97, -37.82],
	[144.97, -37.81],
	[144.96, -37.81],
];

describe("EARTH_RADIUS_M", () => {
	it("is the radius from SPEC §4", () => {
		expect(EARTH_RADIUS_M).toBe(6371008.8);
	});
});

describe("haversine", () => {
	it("gives 111,195 m for one degree of latitude (±1)", () => {
		const d = haversine([145, -37], [145, -38]);
		expect(Math.abs(d - 111195)).toBeLessThanOrEqual(1);
	});

	it("gives 1,240.6 m for the SPEC §4 pair (±0.5)", () => {
		const d = haversine([144.9671, -37.8183], [144.9631, -37.8076]);
		expect(Math.abs(d - 1240.6)).toBeLessThanOrEqual(0.5);
	});

	it("is zero for the same point and symmetric", () => {
		expect(haversine([145, -37.8], [145, -37.8])).toBe(0);
		expect(haversine([145, -37.8], [145.1, -37.9])).toBe(
			haversine([145.1, -37.9], [145, -37.8]),
		);
	});
});

describe("pathLength", () => {
	it("is 0 for 0 or 1 points", () => {
		expect(pathLength([])).toBe(0);
		expect(pathLength([[145, -37]])).toBe(0);
	});

	it("sums consecutive segments of an open polyline", () => {
		const [a, b, c] = square;
		expect(pathLength([a, b, c])).toBeCloseTo(haversine(a, b) + haversine(b, c), 6);
	});

	it("does not add a closing segment", () => {
		expect(pathLength(square)).toBeCloseTo(
			haversine(square[0], square[1]) +
				haversine(square[1], square[2]) +
				haversine(square[2], square[3]),
			6,
		);
	});
});

describe("ringPerimeter", () => {
	it("is 0 for 0 or 1 points", () => {
		expect(ringPerimeter([])).toBe(0);
		expect(ringPerimeter([[145, -37]])).toBe(0);
	});

	it("is twice the segment for 2 points", () => {
		expect(ringPerimeter([[144.96, -37.82], [144.97, -37.82]])).toBeCloseTo(
			2 * haversine([144.96, -37.82], [144.97, -37.82]),
			6,
		);
	});

	it("is the path plus the closing segment last→first", () => {
		expect(ringPerimeter(square)).toBe(
			pathLength(square) + haversine(square[3], square[0]),
		);
	});
});

describe("sphericalArea", () => {
	it("is 0 for fewer than 3 points", () => {
		expect(sphericalArea([])).toBe(0);
		expect(sphericalArea([[144.96, -37.82], [144.97, -37.82]])).toBe(0);
	});

	it("gives 976,777 m² for the SPEC §4 square (±50)", () => {
		expect(Math.abs(sphericalArea(square) - 976777)).toBeLessThanOrEqual(50);
	});

	it("is independent of vertex order", () => {
		const expected = sphericalArea(square);
		// the same edges are summed in a different order, so compare closely
		const reversed = [...square].reverse();
		expect(Math.abs(sphericalArea(reversed) - expected)).toBeLessThan(1e-6);
		const rotated = [...square.slice(2), ...square.slice(0, 2)];
		expect(Math.abs(sphericalArea(rotated) - expected)).toBeLessThan(1e-6);
	});

	it("does not modify the caller's ring", () => {
		const ring = [...square.map((p) => [...p] as [number, number])];
		sphericalArea(ring);
		expect(ring).toEqual(square);
	});
});

describe("destinationPoint", () => {
	it("goes north for bearing 0 and east for bearing 90", () => {
		const origin: [number, number] = [145, -37.8];
		const north = destinationPoint(origin, 0, 1000);
		const east = destinationPoint(origin, 90, 1000);
		expect(north[1]).toBeGreaterThan(origin[1]);
		expect(Math.abs(north[0] - origin[0])).toBeLessThan(1e-9);
		expect(east[0]).toBeGreaterThan(origin[0]);
	});

	it("round-trips through haversine", () => {
		const origin: [number, number] = [145, -37.8];
		expect(haversine(origin, destinationPoint(origin, 123, 5000))).toBeCloseTo(
			5000,
			6,
		);
		expect(haversine(origin, destinationPoint(origin, 270, 250))).toBeCloseTo(
			250,
			6,
		);
	});
});

describe("circleOutline", () => {
	it("returns exactly 128 points, each 1000 m ±1 from the centre", () => {
		const centre: [number, number] = [145, 0];
		const outline = circleOutline(centre, 1000);
		expect(outline).toHaveLength(128);
		for (const p of outline) {
			expect(Math.abs(haversine(centre, p) - 1000)).toBeLessThanOrEqual(1);
		}
	});

	it("starts due north and reaches due east at point 32", () => {
		// On the equator the east point of a geodesic circle has exactly the
		// centre's latitude, so the strict 1e-9 checks are possible here.
		const centre: [number, number] = [145, 0];
		const outline = circleOutline(centre, 1000);
		expect(outline[0][1]).toBeGreaterThan(centre[1]);
		expect(Math.abs(outline[0][0] - centre[0])).toBeLessThan(1e-9);
		expect(outline[32][0]).toBeGreaterThan(centre[0]);
		expect(Math.abs(outline[32][1] - centre[1])).toBeLessThan(1e-9);
		// due south and due west at 64 and 96; the first point is not repeated
		expect(outline[64][1]).toBeLessThan(centre[1]);
		expect(outline[96][0]).toBeLessThan(centre[0]);
		expect(outline[127]).not.toEqual(outline[0]);
	});

	it("is also a true circle at Melbourne's latitude", () => {
		const centre: [number, number] = [144.96, -37.8];
		const outline = circleOutline(centre, 1000);
		expect(outline).toHaveLength(128);
		for (const p of outline) {
			expect(Math.abs(haversine(centre, p) - 1000)).toBeLessThanOrEqual(1);
		}
		expect(Math.abs(outline[0][0] - centre[0])).toBeLessThan(1e-9);
		expect(outline[32][0]).toBeGreaterThan(centre[0]);
		// off the equator the east point sits slightly equator-ward (~5.5e-7°)
		expect(Math.abs(outline[32][1] - centre[1])).toBeLessThan(1e-6);
	});

	it("honours a custom point count", () => {
		expect(circleOutline([145, 0], 500, 36)).toHaveLength(36);
	});
});

describe("segmentsIntersect", () => {
	it("is true for a proper crossing", () => {
		expect(segmentsIntersect([0, 0], [2, 2], [0, 2], [2, 0])).toBe(true);
	});

	it("is false for segments that only touch at a shared endpoint", () => {
		expect(segmentsIntersect([0, 0], [1, 0], [1, 0], [1, 1])).toBe(false);
		expect(segmentsIntersect([0, 0], [1, 0], [1, 1], [1, 0])).toBe(false);
	});

	it("is false for collinear segments that touch at one end or miss", () => {
		expect(segmentsIntersect([0, 0], [1, 0], [1, 0], [2, 0])).toBe(false);
		expect(segmentsIntersect([0, 0], [1, 0], [2, 0], [3, 0])).toBe(false);
	});

	it("is true for collinear overlap", () => {
		expect(segmentsIntersect([0, 0], [2, 0], [1, 0], [3, 0])).toBe(true);
		expect(segmentsIntersect([0, 0], [2, 0], [2, 0], [0, 0])).toBe(true);
	});

	it("is true when an endpoint of one lies inside the other", () => {
		expect(segmentsIntersect([0, 0], [2, 0], [1, 0], [1, 2])).toBe(true);
		expect(segmentsIntersect([1, 0], [1, 2], [0, 0], [2, 0])).toBe(true);
	});

	it("is false for parallel and distant segments", () => {
		expect(segmentsIntersect([0, 0], [2, 0], [0, 1], [2, 1])).toBe(false);
		expect(segmentsIntersect([0, 0], [1, 1], [5, 5], [6, 6])).toBe(false);
	});
});

describe("ringSelfIntersects", () => {
	it("is false for a square", () => {
		expect(ringSelfIntersects(square)).toBe(false);
	});

	it("is false for a triangle", () => {
		expect(
			ringSelfIntersects([
				[0, 0],
				[1, 0],
				[0, 1],
			]),
		).toBe(false);
	});

	it("is false for fewer than 4 points", () => {
		expect(ringSelfIntersects([])).toBe(false);
		expect(ringSelfIntersects([[0, 0]])).toBe(false);
		expect(
			ringSelfIntersects([
				[0, 0],
				[1, 0],
			]),
		).toBe(false);
	});

	it("is true for a bow-tie", () => {
		expect(
			ringSelfIntersects([
				[0, 0],
				[1, 1],
				[1, 0],
				[0, 1],
			]),
		).toBe(true);
	});

	it("is true when the last vertex lies on the first edge", () => {
		expect(
			ringSelfIntersects([
				[0, 0],
				[2, 0],
				[2, 2],
				[0, 2],
				[1, 0],
			]),
		).toBe(true);
	});

	it("is false for a convex pentagon", () => {
		expect(
			ringSelfIntersects([
				[0, 0],
				[2, -1],
				[3, 1],
				[1.5, 3],
				[-1, 1],
			]),
		).toBe(false);
	});
});

/* ---- the bearing pill (the toolkit round's SPEC §4.1 and §6 vectors) ---- */

describe("initialBearing", () => {
	it("reads 180° due south along a meridian", () => {
		expect(initialBearing([145, -37], [145, -38])).toBeCloseTo(180, 2);
	});

	it("reads 0° due north along a meridian", () => {
		expect(initialBearing([145, -38], [145, -37])).toBeCloseTo(0, 2);
	});

	it("reads the spec's CBD vector as 343.55°", () => {
		const got = initialBearing([144.9671, -37.8183], [144.9631, -37.8076]);
		expect(got).toBeCloseTo(343.55, 2);
	});

	it("is honest about great-circle vs rhumb along a parallel: 90.30°, not 90°", () => {
		// the vector that catches a rhumb-line implementation (§6)
		expect(initialBearing([145, -37], [146, -37])).toBeCloseTo(90.3, 2);
		expect(initialBearing([145, -37], [146, -37])).not.toBeCloseTo(90, 3);
	});

	it("normalises to 0–360", () => {
		// a westward line along a parallel: ~270°
		const west = initialBearing([146, -37], [145, -37]);
		expect(west).toBeGreaterThan(269);
		expect(west).toBeLessThan(272);
		// the antipode of north is exactly 0 after normalisation
		expect(initialBearing([145, -37], [145, -37.0001])).toBeCloseTo(180, 1);
		expect(initialBearing([145, -37.0001], [145, -37])).toBeCloseTo(0, 1);
	});
});

describe("compass16", () => {
	it("names the cardinal and intercardinal points (§6's display rows)", () => {
		expect(compass16(0)).toBe("N");
		expect(compass16(180)).toBe("S");
		expect(compass16(90)).toBe("E");
		expect(compass16(270)).toBe("W");
		expect(compass16(112)).toBe("ESE");
		expect(compass16(343.55)).toBe("NNW");
	});

	it("uses round(deg / 22.5) % 16, wrapping at north", () => {
		// 11.25° is the N/NNE boundary: round(0.5) rounds up
		expect(compass16(11.24)).toBe("N");
		expect(compass16(11.3)).toBe("NNE");
		// 360 wraps to N
		expect(compass16(359.9)).toBe("N");
		expect(compass16(-0.1)).toBe("N");
	});
});
