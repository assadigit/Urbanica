// Web-Mercator tile addressing kernel (A5, refactor/a5-pipeline-kernel).
//
// The recon counted three tile-math copies (inventory §4): the exported set
// of build-detail-tiles.mjs (zoom-parameterised, extent fixed at 4096 — this
// module, moved verbatim), walkability's inline z-15 helpers, and
// build-search-index.mjs's `tileToLngLat(z, x, y, px, py, extent)`. The
// kernel keeps build-detail-tiles' exact signatures so the detail split
// migrates by re-export and its test surface is untouched; the search
// variant differs only in taking (px, py) and `extent` as separate
// arguments, and the walkability helpers are this set at z = 15.
export const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;

export const latToY = (lat, z) => {
	const r = (lat * Math.PI) / 180;
	return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};

export const tileOf = (lng, lat, z) => [
	Math.floor(lonToX(lng, z)),
	Math.floor(latToY(lat, z)),
];

/** Converts a point in tile units (default extent 4096) to [lng, lat]. */
export const tileToLngLat = (z, x, y, [px, py], extent = 4096) => {
	const n = 2 ** z;
	const unit = 1 / n;
	const lat =
		(Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + py / extent) * unit))) * 180) /
		Math.PI;
	return [(x + px / extent) * unit * 360 - 180, lat];
};
