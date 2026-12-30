import { describe, expect, it } from "vitest";
import { formatMga94, mgaZone, toMga94, zoneCentralMeridian } from "./mg94";

/**
 * SPEC §6's MGA94 zone 55 vectors, cross-checked to <0.01 m against an
 * independent implementation when the spec was written. The readout needs
 * ≤1 m across the metropolitan extent, so the assertions are tight.
 */
describe("toMga94 (spec §6 vectors)", () => {
	const cases = [
		{
			name: "CBD",
			lng: 144.9671,
			lat: -37.8183,
			easting: 321068,
			northing: 5812398,
		},
		{
			name: "east",
			lng: 145.2,
			lat: -37.85,
			easting: 341637,
			northing: 5809301,
		},
		{
			name: "west",
			lng: 144.65,
			lat: -37.9,
			easting: 293382,
			northing: 5802676,
		},
	] as const;

	for (const c of cases) {
		it(`converts ${c.name} (${c.lng}, ${c.lat}) to E ${c.easting} N ${c.northing}`, () => {
			const got = toMga94(c.lng, c.lat);
			expect(got.zone).toBe(55);
			expect(Math.abs(got.easting - c.easting)).toBeLessThanOrEqual(1);
			expect(Math.abs(got.northing - c.northing)).toBeLessThanOrEqual(1);
		});
	}

	it("is exact to the spec's rounded vectors (sub-metre, not just ≤1 m)", () => {
		// the spec's numbers are whole-metre roundings: the raw error must be < 0.5 m
		const cbd = toMga94(144.9671, -37.8183);
		expect(Math.abs(cbd.easting - 321068)).toBeLessThan(0.5);
		expect(Math.abs(cbd.northing - 5812398)).toBeLessThan(0.5);
	});

	it("puts the central meridian's easting at exactly 500 000 (§6)", () => {
		const onCm = toMga94(147, -37.8);
		expect(onCm.zone).toBe(55);
		expect(onCm.easting).toBe(500000);
	});

	it("computes the zone from the longitude, not by hard-coding 55 (§3.3)", () => {
		expect(mgaZone(147)).toBe(55);
		expect(mgaZone(144.9671)).toBe(55);
		expect(mgaZone(144)).toBe(55); // zone 55 spans [144°E, 150°E)
		expect(mgaZone(149.999)).toBe(55);
		expect(mgaZone(150)).toBe(56); // the eastern boundary belongs to zone 56
		expect(mgaZone(143.9)).toBe(54);
		expect(zoneCentralMeridian(55)).toBe(147);
		expect(zoneCentralMeridian(56)).toBe(153);
	});

	it("moves ~1 m per microdegree of longitude at the CBD (readout resolution)", () => {
		const base = toMga94(144.9671, -37.8183);
		const nudge = toMga94(144.96711, -37.8183);
		expect(nudge.easting - base.easting).toBeGreaterThan(0.7);
		expect(nudge.easting - base.easting).toBeLessThan(1.3);
	});
});

describe("formatMga94", () => {
	it("formats zone, grouped easting and northing at metre precision (§3.3)", () => {
		expect(formatMga94({ zone: 55, easting: 323150, northing: 5811450 })).toBe(
			"55 E 323,150 N 5,811,450",
		);
	});

	it("groups the CBD vector the spec shows", () => {
		const cbd = toMga94(144.9671, -37.8183);
		expect(formatMga94(cbd)).toMatch(/^55 E 321,0\d\d N 5,812,39\d$/);
	});
});
