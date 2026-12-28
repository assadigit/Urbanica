/**
 * The white fade over the regional context (CONTRACTS §5.5, spec §9.2).
 *
 * A rendering treatment only: the regional polygons are never touched. At
 * runtime an alpha field is derived from the metro-boundary geometry — 0
 * (transparent) inside and at the perimeter, ramping to 1 (pure white) with
 * distance outside it — and handed to MapLibre as a georeferenced image
 * source drawn directly above `regional-context-*` and below `lgas-fill`.
 * Active land is painted over it, so nothing inside the perimeter is ever
 * whitened, and `metro-perimeter` draws above everything.
 *
 * The field is computed on a small grid (about two hundred texels across),
 * which is all a soft ramp needs: the GPU's linear filtering interpolates it
 * smoothly. The maths is pure array code so it is unit-tested without a
 * canvas; `fadeImage()` is the only browser-only glue.
 */

type Ring = number[][];

/** [west, south, east, north] */
export type Extent = [number, number, number, number];

/** Longer side of the alpha grid, in texels. */
export const FADE_GRID_SIZE = 192;
/** How far outside the perimeter the fade reaches pure white, as a fraction of the longer side. */
export const FADE_RAMP = 0.16;
/** Padding around the covered geometry, degrees. */
const EXTENT_PADDING = 0.1;
/** The fade never needs to span more than this beyond the metro bbox, degrees. */
const EXTENT_REACH = 1.25;
/** Blurred inside-ness at or above which the fade is fully transparent / fully opaque. */
// The fade stays fully transparent until the blurred boundary has dropped to
// this — roughly 10–15 km outside the perimeter at the overview — so the
// adjoining regional land and edges read faintly next to the metro before
// dissolving to white with distance (spec §9.2).
const TRANSPARENT_AT = 0.3;
const OPAQUE_AT = 0.05;

const bbox = (
	features: { geometry?: { type: string; coordinates?: unknown } }[],
): Extent | null => {
	let west = Number.POSITIVE_INFINITY;
	let south = Number.POSITIVE_INFINITY;
	let east = Number.NEGATIVE_INFINITY;
	let north = Number.NEGATIVE_INFINITY;
	const visit = (value: unknown) => {
		if (!Array.isArray(value)) return;
		if (typeof value[0] === "number" && typeof value[1] === "number") {
			const [lng, lat] = value as [number, number];
			if (lng < west) west = lng;
			if (lat < south) south = lat;
			if (lng > east) east = lng;
			if (lat > north) north = lat;
			return;
		}
		for (const child of value) visit(child);
	};
	for (const feature of features) visit(feature.geometry?.coordinates);
	if (!(west <= east && south <= north)) return null;
	return [west, south, east, north];
};

/** The outer rings of a Polygon or MultiPolygon feature collection. */
export const outerRingsOf = (
	collection: { features: { geometry?: { type: string; coordinates?: unknown } }[] },
): Ring[] =>
	collection.features.flatMap((feature) => {
		const { type, coordinates } = feature.geometry ?? {};
		if (type === "Polygon") return [(coordinates as Ring[])[0]];
		if (type === "MultiPolygon")
			return (coordinates as Ring[][]).map((polygon) => polygon[0]);
		return [];
	});

/**
 * The extent the fade image must cover: the metro boundary and every
 * regional feature around it (so no regional polygon escapes the fade),
 * padded, and capped so the texel density stays reasonable when a far-away
 * regional council is huge.
 */
export function fadeExtent(
	metro: { features: { geometry?: { type: string; coordinates?: unknown } }[] },
	regional: { features: { geometry?: { type: string; coordinates?: unknown } }[] } | null,
): Extent | null {
	const metroBox = bbox(metro.features);
	if (!metroBox) return null;
	const reach: Extent = [
		metroBox[0] - EXTENT_REACH,
		metroBox[1] - EXTENT_REACH,
		metroBox[2] + EXTENT_REACH,
		metroBox[3] + EXTENT_REACH,
	];
	const regionalBox = regional ? bbox(regional.features) : null;
	const box: Extent = regionalBox
		? [
				Math.max(reach[0], Math.min(metroBox[0], regionalBox[0])),
				Math.max(reach[1], Math.min(metroBox[1], regionalBox[1])),
				Math.min(reach[2], Math.max(metroBox[2], regionalBox[2])),
				Math.min(reach[3], Math.max(metroBox[3], regionalBox[3])),
			]
		: metroBox;
	return [
		box[0] - EXTENT_PADDING,
		box[1] - EXTENT_PADDING,
		box[2] + EXTENT_PADDING,
		box[3] + EXTENT_PADDING,
	];
};

/** Grid dimensions for an extent: the longer (space-corrected) side gets FADE_GRID_SIZE texels. */
export function fadeGridShape(
	extent: Extent,
	size = FADE_GRID_SIZE,
): { width: number; height: number } {
	const cosLat = Math.cos(((extent[1] + extent[3]) / 2) * (Math.PI / 180));
	const lngSpan = (extent[2] - extent[0]) * cosLat;
	const latSpan = extent[3] - extent[1];
	if (lngSpan >= latSpan) {
		return {
			width: size,
			height: Math.max(24, Math.round((size * latSpan) / lngSpan)),
		};
	}
	return {
		width: Math.max(24, Math.round((size * lngSpan) / latSpan)),
		height: size,
	};
}

/** The alpha channel of a rasterised metro mask (1 inside, 0 outside), row-major. */
export type Mask = Float32Array;

/** Separable box blur, applied `passes` times (three passes ≈ a gaussian). */
export function boxBlur(
	mask: Mask,
	width: number,
	height: number,
	radius: number,
	passes = 3,
): Mask {
	let source = mask;
	for (let pass = 0; pass < passes; pass++) {
		// horizontal
		const horizontal = new Float32Array(source.length);
		for (let y = 0; y < height; y++) {
			let sum = 0;
			const row = y * width;
			for (let x = -radius; x <= radius; x++)
				sum += source[row + clamp(x, 0, width - 1)];
			for (let x = 0; x < width; x++) {
				horizontal[row + x] = sum / (2 * radius + 1);
				sum -= source[row + clamp(x - radius, 0, width - 1)];
				sum += source[row + clamp(x + radius + 1, 0, width - 1)];
			}
		}
		// vertical
		const vertical = new Float32Array(source.length);
		for (let x = 0; x < width; x++) {
			let sum = 0;
			for (let y = -radius; y <= radius; y++)
				sum += horizontal[clamp(y, 0, height - 1) * width + x];
			for (let y = 0; y < height; y++) {
				vertical[y * width + x] = sum / (2 * radius + 1);
				sum -= horizontal[clamp(y - radius, 0, height - 1) * width + x];
				sum += horizontal[clamp(y + radius + 1, 0, height - 1) * width + x];
			}
		}
		source = vertical;
	}
	return source;
}

const clamp = (value: number, low: number, high: number): number =>
	Math.min(high, Math.max(low, value));

/**
 * Turns the blurred inside-ness into white opacity: 0 at and inside the
 * perimeter, 1 once the geometry is far enough away, smoothstep between.
 */
export function fadeOpacity(blurred: number): number {
	const t = clamp(
		(TRANSPARENT_AT - blurred) / (TRANSPARENT_AT - OPAQUE_AT),
		0,
		1,
	);
	return t * t * (3 - 2 * t);
}

/** RGBA pixels (white, premultiplied by nothing — straight alpha) for the fade image. */
export function fadePixels(
	blurred: Mask,
): Uint8ClampedArray<ArrayBuffer> {
	const pixels = new Uint8ClampedArray(blurred.length * 4);
	for (let i = 0; i < blurred.length; i++) {
		pixels[i * 4] = 255;
		pixels[i * 4 + 1] = 255;
		pixels[i * 4 + 2] = 255;
		pixels[i * 4 + 3] = Math.round(255 * fadeOpacity(blurred[i]));
	}
	return pixels;
}

export type FadeImage = {
	/** a PNG data URL of the alpha field (white with varying opacity) */
	url: string;
	/** MapLibre image corners: topLeft, topRight, bottomRight, bottomLeft */
	coordinates: [
		[number, number],
		[number, number],
		[number, number],
		[number, number],
	];
};

/** Rasterises the rings into a mask (1 inside) on a canvas of the given shape. */
function rasterise(
	rings: Ring[],
	extent: Extent,
	width: number,
	height: number,
): Mask | null {
	if (typeof document === "undefined") return null;
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) return null;
	const [west, south, east, north] = extent;
	const scaleX = width / (east - west);
	const scaleY = height / (north - south);
	context.fillStyle = "#ffffff";
	for (const ring of rings) {
		if (ring.length < 4) continue;
		context.beginPath();
		ring.forEach(([lng, lat], i) => {
			const x = (lng - west) * scaleX;
			const y = (north - lat) * scaleY;
			if (i === 0) context.moveTo(x, y);
			else context.lineTo(x, y);
		});
		context.closePath();
		// holes (if a metro ring ever carries one) stay unfaded-outside
		context.fill("evenodd");
	}
	const data = context.getImageData(0, 0, width, height).data;
	const mask = new Float32Array(width * height);
	for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] / 255;
	return mask;
}

/**
 * The georeferenced fade image for a metro boundary, or null without a
 * canvas (tests, SSR) or usable geometry. Memoised per geometry by the
 * caller (the style is rebuilt on every render).
 */
export function fadeImage(
	metro: { features: { geometry?: { type: string; coordinates?: unknown } }[] },
	regional: { features: { geometry?: { type: string; coordinates?: unknown } }[] } | null,
): FadeImage | null {
	const rings = outerRingsOf(metro).filter((ring) => ring.length >= 4);
	if (rings.length === 0) return null;
	const extent = fadeExtent(metro, regional);
	if (!extent) return null;
	const { width, height } = fadeGridShape(extent);
	const mask = rasterise(rings, extent, width, height);
	if (!mask) return null;
	const longer = Math.max(width, height);
	const radius = Math.max(1, Math.round((longer * FADE_RAMP) / 2));
	const pixels = fadePixels(boxBlur(mask, width, height, radius));
	if (typeof document === "undefined") return null;
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d");
	if (!context) return null;
	context.putImageData(new ImageData(pixels, width, height), 0, 0);
	const [west, south, east, north] = extent;
	return {
		url: canvas.toDataURL("image/png"),
		coordinates: [
			[west, north],
			[east, north],
			[east, south],
			[west, south],
		],
	};
}

/** Memoises the fade per geometry pair so rebuilding the style is free. */
const fadeCache = new WeakMap<
	object,
	{ regional: object | null; image: FadeImage | null }
>();

export function fadeImageMemo(
	metro: { features: { geometry?: { type: string; coordinates?: unknown } }[] },
	regional: { features: { geometry?: { type: string; coordinates?: unknown } }[] } | null,
): FadeImage | null {
	const cached = fadeCache.get(metro);
	if (cached && cached.regional === regional) return cached.image;
	const image = fadeImage(metro, regional);
	fadeCache.set(metro, { regional, image });
	return image;
}
