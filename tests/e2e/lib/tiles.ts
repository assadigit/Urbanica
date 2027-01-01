/**
 * Web-mercator tile maths for the places the gates jump to — pure
 * functions, no page. Split from tests/e2e/helpers.ts (the A6 helpers
 * reorganisation, PR 1); helpers.ts stays the barrel every spec imports,
 * so no spec changes.
 */

export type Tile = { z: number; x: number; y: number };

/** The web-mercator tile holding a WGS84 coordinate at a zoom. */
export const tileOf = ([lng, lat]: [number, number], z: number): Tile => {
	const n = 2 ** z;
	const r = (lat * Math.PI) / 180;
	return {
		z,
		x: Math.min(n - 1, Math.max(0, Math.floor(((lng + 180) / 360) * n))),
		y: Math.min(
			n - 1,
			Math.max(
				0,
				Math.floor(
					((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n,
				),
			),
		),
	};
};

/** The centre of a web-mercator tile in WGS84 degrees. */
export const tileCentre = ({ z, x, y }: Tile): [number, number] => {
	const n = 2 ** z;
	const r = Math.PI - (2 * Math.PI * (y + 0.5)) / n;
	return [
		((x + 0.5) / n) * 360 - 180,
		(180 / Math.PI) * Math.atan(Math.sinh(r)),
	];
};

/** Whether a tile's footprint intersects a `[west, south, east, north]` bbox (touching edges count). */
export const tileIntersects = (
	{ z, x, y }: Tile,
	[west, south, east, north]: [number, number, number, number],
) => {
	const n = 2 ** z;
	const lng = (tx: number) => (tx / n) * 360 - 180;
	const lat = (ty: number) =>
		(180 / Math.PI) * Math.atan(Math.sinh(Math.PI - (2 * Math.PI * ty) / n));
	return (
		lng(x) <= east &&
		lng(x + 1) >= west &&
		lat(y + 1) <= north &&
		lat(y) >= south
	);
};

/** Ground resolution of a web-mercator view: metres per CSS px (512 px tiles) at a latitude and zoom. */
export const metresPerPixel = (lat: number, zoom: number) =>
	(156_543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
