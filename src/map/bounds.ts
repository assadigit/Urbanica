/**
 * Opening view helpers. The map opens on the full metropolitan overview
 * (orchestrator/CONTRACTS.md §5.4): the derived metro boundary fitted into
 * the padded viewport. Until the boundary arrives the suburb outlines' bbox
 * stands in for it (the localities are clipped to the 31 councils, so their
 * extent tracks the perimeter), and the camera is refined the moment the
 * real geometry lands. The same web-mercator model (512 px per world at
 * zoom 0) drives the selection camera in selection.ts.
 */
import type { FeatureCollection } from "geojson";
import type { LngLatBoundsLike } from "maplibre-gl";
import type { SuburbProps } from "../core/contracts";

/** Two corners: [west, south] and [east, north]. */
export type Corners = [[number, number], [number, number]];

/** How much of each canvas edge the interface keeps to itself. */
export type Padding = {
	top: number;
	right: number;
	bottom: number;
	left: number;
};

/** A camera: centre plus zoom (react-map-gl wants longitude/latitude; callers convert). */
export type Camera = { center: [number, number]; zoom: number };

/**
 * The map's global zoom floor (MapCanvas minZoom): the phone overview needs
 * it, and it is the conservative floor while the data loads. Once the
 * metropolitan fit is known, MinZoomSync raises the floor to `metroMinZoom`
 * (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §3.1).
 */
export const MIN_ZOOM = 7;
/**
 * The map's zoom ceiling (MapCanvas maxZoom): close inspection of the
 * street grid. The street tiles end at z16 and are overzoomed beyond that;
 * the camera must not promise detail the tiles lack, so 19 rather than 20.
 */
export const MAX_ZOOM = 19;
/**
 * How far below the metropolitan overview fit the visitor may zoom out
 * (spec §3.1: "a small, deliberate amount"): half a zoom level, so the
 * perimeter never shrinks to a speck in an empty canvas.
 */
export const ZOOM_OUT_SLACK = 0.5;

/**
 * The dynamic zoom floor for a given metropolitan fit zoom: the fit minus
 * the slack, never below the global safety floor MIN_ZOOM and always at
 * least one level under the ceiling. Pure, so the floor can be unit-tested
 * for every viewport; MinZoomSync applies it to the live map.
 */
export function metroMinZoom(fitZoom: number): number {
	if (!Number.isFinite(fitZoom)) return MIN_ZOOM;
	return Math.min(Math.max(fitZoom - ZOOM_OUT_SLACK, MIN_ZOOM), MAX_ZOOM - 1);
}
/**
 * The overview never opens tighter than this. The real fit lands around
 * z8.3 desktop / z7.2 phone; the cap only binds for a tiny (stand-in)
 * extent, which must not be magnified to street level.
 */
export const OPENING_MAX_ZOOM = 9.5;

/**
 * Room the opening camera leaves for the interface (CONTRACTS §5.4): on
 * desktop the floating panel plus a margin, the header and a bottom margin;
 * on a phone the header area and the bottom sheet, plus a little side
 * breathing room so the perimeter never touches the screen edges. The phone
 * breakpoint matches Agent D's sheet (768 px), as everywhere in src/map.
 */
export function openingPadding(phone: boolean): Padding {
	return phone
		? { top: 110, right: 12, bottom: 120, left: 12 }
		: { top: 70, right: 96, bottom: 32, left: 380 };
}

/** Bounding box covering the given features. */
export function boundsOf(
	features: FeatureCollection,
	predicate: (properties: Record<string, unknown>) => boolean = () => true,
): Corners | null {
	let west: number | null = null;
	let south: number | null = null;
	let east: number | null = null;
	let north: number | null = null;
	for (const feature of features.features) {
		if (feature.properties && !predicate(feature.properties)) continue;
		const rings: number[][][] = [];
		if (feature.geometry?.type === "Polygon")
			rings.push(...(feature.geometry.coordinates as number[][][]));
		if (feature.geometry?.type === "MultiPolygon") {
			for (const polygon of feature.geometry.coordinates as number[][][][])
				rings.push(...polygon);
		}
		for (const ring of rings) {
			for (const [lng, lat] of ring) {
				if (west === null || lng < west) west = lng;
				if (east === null || lng > east) east = lng;
				if (south === null || lat < south) south = lat;
				if (north === null || lat > north) north = lat;
			}
		}
	}
	if (west === null || south === null || east === null || north === null)
		return null;
	return [
		[west, south],
		[east, north],
	];
}

/**
 * Bounds of the inner suburbs. When no feature is flagged inner (or ids are
 * missing), the full extent is used so the result is still sensible.
 */
export function openingBounds(
	suburbs: FeatureCollection,
): LngLatBoundsLike | null {
	const inner = boundsOf(
		suburbs,
		(properties) => (properties as Partial<SuburbProps>).inner === true,
	);
	return inner ?? boundsOf(suburbs);
}

/** Web-mercator y fraction (0 = north pole, 1 = south pole) for a latitude. */
export const mercatorY = (lat: number): number => {
	const clamped = Math.max(-85.05, Math.min(85.05, lat));
	const rad = (clamped * Math.PI) / 180;
	return (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2;
};

/** Latitude for a web-mercator y fraction — the inverse of mercatorY. */
export const unmercatorY = (y: number): number => {
	const clamped = Math.max(0, Math.min(1, y));
	const rad = Math.atan(Math.sinh(Math.PI * (1 - 2 * clamped)));
	return (rad * 180) / Math.PI;
};

/**
 * The inner-Melbourne camera the map opened on before the metropolitan
 * overview (spec §8.1): the inner bbox fitted into the viewport, never
 * below `floorZoom`. Kept for the inner-set helpers and their tests; the
 * opening view itself uses metroOpeningCamera below.
 */
export function openingCamera(
	suburbs: FeatureCollection,
	viewport: { width: number; height: number },
	floorZoom: number,
): { center: [number, number]; zoom: number } | null {
	const bounds =
		boundsOf(
			suburbs,
			(properties) => (properties as Partial<SuburbProps>).inner === true,
		) ?? boundsOf(suburbs);
	if (!bounds) return null;
	const [[west, south], [east, north]] = bounds;
	const lngSpan = east - west;
	const latSpan = Math.abs(mercatorY(north) - mercatorY(south));
	// world px per zoom level is 512; fit both dimensions
	const zoomForWidth = Math.log2((viewport.width * 360) / (512 * lngSpan));
	const zoomForHeight = Math.log2(viewport.height / (512 * latSpan));
	const fit = Math.min(zoomForWidth, zoomForHeight);
	return {
		center: [(west + east) / 2, (south + north) / 2],
		zoom: Math.min(Math.max(fit, floorZoom), 16),
	};
}

const worldSize = (zoom: number): number => 512 * 2 ** zoom;

/**
 * The camera that fits a geographic box into the free area of a canvas —
 * the canvas minus the interface padding — centring the box in that free
 * area (not in the canvas). The zoom never exceeds `maxZoom` and never drops
 * below `minZoom`; with a clamped zoom the fit is tight in one dimension and
 * slack in the other. Screen x depends only on longitude and screen y only
 * on latitude (both monotonic in web mercator), so the box corners give the
 * extremes exactly.
 */
export function fitBoundsCamera(
	corners: Corners,
	viewport: { width: number; height: number },
	padding: Padding,
	maxZoom: number,
	minZoom = MIN_ZOOM,
): Camera {
	const [[west, south], [east, north]] = corners;
	const lngSpan = Math.max(east - west, 1e-12);
	const latSpan = Math.max(
		Math.abs(mercatorY(north) - mercatorY(south)),
		1e-12,
	);
	const freeWidth = Math.max(
		viewport.width - padding.left - padding.right,
		1,
	);
	const freeHeight = Math.max(
		viewport.height - padding.top - padding.bottom,
		1,
	);
	const zoomForWidth = Math.log2((freeWidth * 360) / (512 * lngSpan));
	const zoomForHeight = Math.log2(freeHeight / (512 * latSpan));
	const zoom = Math.min(
		Math.max(Math.min(zoomForWidth, zoomForHeight), minZoom),
		maxZoom,
	);
	const size = worldSize(zoom);
	const mercCentreY = (mercatorY(north) + mercatorY(south)) / 2;
	const freeCentreX = (padding.left + viewport.width - padding.right) / 2;
	const freeCentreY = (padding.top + viewport.height - padding.bottom) / 2;
	return {
		center: [
			(west + east) / 2 - ((freeCentreX - viewport.width / 2) * 360) / size,
			unmercatorY(mercCentreY - (freeCentreY - viewport.height / 2) / size),
		],
		zoom,
	};
}

/**
 * The metropolitan overview camera: `metro` (the derived boundary) when it
 * has arrived, else the suburb outlines' extent as the stand-in; fitted
 * into the padded viewport, capped at OPENING_MAX_ZOOM. Null without any
 * geometry.
 */
export function metroOpeningCamera(
	metro: FeatureCollection | null,
	suburbs: FeatureCollection,
	viewport: { width: number; height: number },
	phone: boolean,
): Camera | null {
	const bounds = (metro ? boundsOf(metro) : null) ?? boundsOf(suburbs);
	if (!bounds) return null;
	return fitBoundsCamera(
		bounds,
		viewport,
		openingPadding(phone),
		OPENING_MAX_ZOOM,
	);
}

/**
 * True when two cameras describe the same view to within a viewer's
 * tolerance — used to skip an invisible refine of the opening camera.
 */
export function sameCamera(
	a: Camera,
	b: Camera,
	zoomTolerance = 0.03,
	degreesTolerance = 0.005,
): boolean {
	return (
		Math.abs(a.zoom - b.zoom) < zoomTolerance &&
		Math.abs(a.center[0] - b.center[0]) < degreesTolerance &&
		Math.abs(a.center[1] - b.center[1]) < degreesTolerance
	);
}
