import { describe, expect, it } from "vitest";
import type { LngLat } from "../map/geometry";
import {
	destinationPoint,
	haversine,
	pathLength,
	sphericalArea,
} from "../measure/geodesy";
import { CAP_SEGMENTS, corridorRing } from "./corridor";

/** The CBD anchor the spec's vectors are quoted at. */
const CBD: LngLat = [144.9671, -37.8183];

describe("corridorRing (§4.2, §6)", () => {
	it("gives an empty ring for fewer than two points or a non-positive width", () => {
		expect(corridorRing([], 100)).toEqual([]);
		expect(corridorRing([CBD], 100)).toEqual([]);
		expect(corridorRing([CBD, [144.97, -37.82]], 0)).toEqual([]);
		expect(corridorRing([CBD, [144.97, -37.82]], -5)).toEqual([]);
	});

	it("builds one closed ring: 16-segment caps (32 together) plus the sides", () => {
		const east = destinationPoint(CBD, 90, 1000);
		const ring = corridorRing([CBD, east], 100);
		// caps: 2 × 16 points; the right side's two offsets; the left side
		// closes through the path's Z (its final point is dropped)
		expect(ring).toHaveLength(2 * CAP_SEGMENTS + 3);
		// the ring starts at the first vertex's left offset and ends at the
		// last vertex's left offset: the Z edge runs the left side home.
		// (Left of a due-east segment is due north — absolute bearing 0.)
		const firstLeft = destinationPoint(CBD, 0, 100);
		expect(haversine(ring[0], firstLeft)).toBeLessThan(1);
		const lastLeft = destinationPoint(east, 0, 100);
		expect(haversine(ring[ring.length - 1], lastLeft)).toBeLessThan(1);
	});

	it("lands the §6 closed form: 1 km + 100 m → 231 416 m² planar, 228 000–234 000 spherical", () => {
		const east = destinationPoint(CBD, 90, 1000);
		const ring = corridorRing([CBD, east], 100);
		// sanity: the centerline really is ~1 km east
		expect(pathLength([CBD, east])).toBeGreaterThan(999);
		expect(pathLength([CBD, east])).toBeLessThan(1001);
		const area = sphericalArea(ring);
		// the planar truth: 200 000 strip + π·100² caps = 231 416 m²;
		// the inscribed 16-segment caps shave ~0.6 %, the sphere adds ~0.1 %
		expect(area).toBeGreaterThanOrEqual(228_000);
		expect(area).toBeLessThanOrEqual(234_000);
		// and it is close to the closed form, not merely inside the band
		expect(Math.abs(area - 231_416) / 231_416).toBeLessThan(0.01);
	});

	it("offsets every point at ±90° to the segment, width metres out (§4.2)", () => {
		const east = destinationPoint(CBD, 90, 1000);
		const ring = corridorRing([CBD, east], 100);
		// with a due-east segment, +90 is due south and −90 due north.
		// startCap[0] is the left (north) of CBD; the first right-side point
		// sits due south of it — both exactly 100 m away
		const north = ring[0];
		expect(Math.abs(haversine(CBD, north) - 100)).toBeLessThan(0.5);
		const south = ring[CAP_SEGMENTS];
		expect(Math.abs(haversine(CBD, south) - 100)).toBeLessThan(0.5);
		const bearingToSouth = (p: LngLat, q: LngLat) =>
			Math.atan2(
				Math.sin(((q[0] - p[0]) * Math.PI) / 180) *
					Math.cos((q[1] * Math.PI) / 180),
				Math.cos((p[1] * Math.PI) / 180) * Math.sin((q[1] * Math.PI) / 180) -
					Math.sin((p[1] * Math.PI) / 180) *
						Math.cos((q[1] * Math.PI) / 180) *
						Math.cos(((q[0] - p[0]) * Math.PI) / 180),
			);
		// due south of CBD ≈ 180° true
		const toSouth = (bearingToSouth(CBD, south) * 180) / Math.PI;
		expect(Math.abs(((toSouth + 360) % 360) - 180)).toBeLessThan(0.5);
	});

	it("scales with the width: 250 m around the same kilometre", () => {
		const east = destinationPoint(CBD, 90, 1000);
		const area250 = sphericalArea(corridorRing([CBD, east], 250));
		// 1 000 × 500 + π·250² = 696 350 m² planar
		expect(Math.abs(area250 - 696_350) / 696_350).toBeLessThan(0.012);
	});

	it("handles a bend: the two-segment corridor stays a single closed ring", () => {
		const a = CBD;
		const b = destinationPoint(a, 90, 800);
		const c = destinationPoint(b, 180, 600);
		const ring = corridorRing([a, b, c], 100);
		expect(ring.length).toBeGreaterThan(2 * CAP_SEGMENTS);
		// the ring opens at the first vertex's left offset and its final
		// point is the FIRST segment's end-left offset (the second vertex);
		// the Z then runs the rest of the left chain home
		expect(haversine(ring[0], destinationPoint(a, 0, 100))).toBeLessThan(1);
		expect(
			haversine(ring[ring.length - 1], destinationPoint(b, 0, 100)),
		).toBeLessThan(1);
		// planar: two strips (800×200 + 600×200 = 280 000) + caps 62 832,
		// minus the two bevel cuts at the corner ≈ 330 000
		const area = sphericalArea(ring);
		expect(area).toBeGreaterThan(290_000);
		expect(area).toBeLessThan(345_000);
	});
});
