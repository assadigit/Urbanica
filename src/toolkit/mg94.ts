/**
 * MGA94 (Map Grid of Australia 1994) forward projection for the coordinate
 * readout (docs/features/toolkit/SPEC.md §3.3). Transverse Mercator on the
 * GRS80 ellipsoid, Snyder's series — the same formulation the spec's §6
 * vectors were computed with (cross-checked to <0.01 m against an
 * independent implementation). GPS (WGS84) is treated as GDA94: the
 * difference is under ~1.5 m today and out of scope for a readout.
 *
 * Pure functions, degrees in, metres out. Readout accuracy ≤1 m across the
 * metropolitan extent (§6).
 */
import { groupThousands } from "../measure/format";

/** GRS80 semi-major axis, metres. */
const A = 6378137;
/** GRS80 inverse flattening. */
const INV_F = 298.257222101;
const F = 1 / INV_F;
/** First eccentricity squared. */
const E2 = F * (2 - F);
/** Second eccentricity squared. */
const EP2 = E2 / (1 - E2);
/** Central scale factor. */
const K0 = 0.9996;
/** False easting, metres. */
const FALSE_EASTING = 500000;
/** False northing, metres (southern hemisphere convention). */
const FALSE_NORTHING = 10000000;

const toRad = (deg: number): number => (deg * Math.PI) / 180;

/** The UTM/MGA zone a longitude falls in: floor((lng+180)/6)+1 (§3.3). */
export const mgaZone = (lng: number): number => Math.floor((lng + 180) / 6) + 1;

/** The zone's central meridian, degrees (zone 55 → 147°E). */
export const zoneCentralMeridian = (zone: number): number => zone * 6 - 183;

export type Mga94 = {
	zone: number;
	easting: number;
	northing: number;
};

/**
 * The MGA94 easting and northing of a WGS84/GDA94 point. Snyder's
 * transverse Mercator forward series (equations 8-9 … 8-15); the truncation
 * error is sub-millimetre anywhere inside a zone at Victoria's latitudes.
 */
export function toMga94(lng: number, lat: number): Mga94 {
	const zone = mgaZone(lng);
	const phi = toRad(lat);
	const sinPhi = Math.sin(phi);
	const cosPhi = Math.cos(phi);
	const tanPhi = Math.tan(phi);
	// radius of curvature in the prime vertical
	const N = A / Math.sqrt(1 - E2 * sinPhi * sinPhi);
	const T = tanPhi * tanPhi;
	const C = EP2 * cosPhi * cosPhi;
	const a = toRad(lng - zoneCentralMeridian(zone)) * cosPhi;
	// meridional arc length from the equator
	const e4 = E2 * E2;
	const e6 = e4 * E2;
	const M =
		A *
		((1 - E2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi -
			((3 * E2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi) +
			((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) -
			((35 * e6) / 3072) * Math.sin(6 * phi));
	const a2 = a * a;
	const a4 = a2 * a2;
	const a6 = a4 * a2;
	const easting =
		FALSE_EASTING +
		K0 *
			N *
			(a +
				((1 - T + C) * a2 * a) / 6 +
				((5 - 18 * T + T * T + 72 * C - 58 * EP2) * a4 * a) / 120);
	const northing =
		FALSE_NORTHING +
		K0 *
			(M +
				N *
					tanPhi *
					(a2 / 2 +
						((5 - T + 9 * C + 4 * C * C) * a4) / 24 +
						((61 - 58 * T + T * T + 600 * C - 330 * EP2) * a6) / 720));
	return { zone, easting, northing };
}

/**
 * The readout's MGA94 line: `55 E 323,150 N 5,811,450` — zone, grouped
 * easting and northing at metre precision (§3.3). Thousands grouping reuses
 * the measure format.ts pattern.
 */
export function formatMga94(
	coords: Mga94,
	group: (n: number) => string = groupThousands,
): string {
	return `${coords.zone} E ${group(coords.easting)} N ${group(coords.northing)}`;
}
