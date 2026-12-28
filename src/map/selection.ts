/**
 * Moving the map to the selected suburb (docs/PLAN.md § 4.2, the SPEC's
 * "see where it sits"). The move-or-not decision and the target camera
 * are pure functions of the outline corners and the current camera, so
 * they are unit-tested here without a map; the same web-mercator model
 * as bounds.ts (512 px per world at zoom 0) drives both.
 *
 * FlyToSelection runs these against the live map; MapView runs them
 * against the opening camera when the selection predates the canvas
 * (a deep link, a return from a full page).
 */
import type { FeatureCollection } from "geojson";
import { boundsOf, mercatorY, unmercatorY, type Corners } from "./bounds";

/** How much of each canvas edge the interface keeps to itself. */
export type Padding = {
	top: number;
	right: number;
	bottom: number;
	left: number;
};

/** A camera plus the canvas it renders into, in CSS pixels. */
export type CameraView = {
	center: [number, number];
	zoom: number;
	width: number;
	height: number;
};

/** A camera to move to. */
export type Camera = { center: [number, number]; zoom: number };

/** Small suburbs are not magnified to street level (PLAN 4.2). */
export const SELECTION_MAX_ZOOM = 15;

/**
 * Room the camera leaves for the interface around a selected suburb
 * (PLAN 4.2): on desktop the floating panel plus the header, on a phone
 * the header area plus the bottom sheet. The phone breakpoint matches
 * Agent D's sheet (768 px), as in MapView.
 */
export function selectionPadding(phone: boolean): Padding {
	return phone
		? { top: 110, right: 0, bottom: 120, left: 0 }
		: { top: 70, right: 0, bottom: 0, left: 380 };
}

const worldSize = (zoom: number): number => 512 * 2 ** zoom;

/** x of a longitude on the canvas of `view`, in CSS pixels. */
const screenX = (lng: number, view: CameraView): number =>
	((lng + 180) / 360) * worldSize(view.zoom) -
	((view.center[0] + 180) / 360) * worldSize(view.zoom) +
	view.width / 2;

/** y of a latitude on the same canvas, in CSS pixels. */
const screenY = (lat: number, view: CameraView): number =>
	mercatorY(lat) * worldSize(view.zoom) -
	mercatorY(view.center[1]) * worldSize(view.zoom) +
	view.height / 2;

/**
 * The outline's on-screen rectangle. Projecting the bounding box is
 * exact, not an approximation: screen x depends only on longitude and
 * screen y only on latitude, and both are monotonic, so the corners give
 * the extremes the polygon ever reaches.
 */
export function selectionRect(
	corners: Corners,
	view: CameraView,
): { x1: number; y1: number; x2: number; y2: number } {
	const [[west, south], [east, north]] = corners;
	return {
		x1: screenX(west, view),
		x2: screenX(east, view),
		y1: screenY(north, view),
		y2: screenY(south, view),
	};
}

/**
 * The decision: true when the whole outline already sits inside the free
 * area — the canvas minus the interface padding — give or take `slack`
 * pixels, so a suburb that is effectively fully in view is never nudged
 * for the sake of a rounding error.
 */
export function selectionInView(
	corners: Corners,
	view: CameraView,
	padding: Padding,
	slack = 2,
): boolean {
	const rect = selectionRect(corners, view);
	return (
		rect.x1 >= padding.left - slack &&
		rect.y1 >= padding.top - slack &&
		rect.x2 <= view.width - padding.right + slack &&
		rect.y2 <= view.height - padding.bottom + slack
	);
}

/**
 * The camera that fits the whole outline into the free area, or null when
 * the outline is already fully in view (the caller then does not move).
 * The zoom never exceeds `maxZoom` but may zoom out to fit a large
 * suburb; the map's own minZoom still applies at runtime.
 */
export function selectionCamera(
	corners: Corners,
	view: CameraView,
	padding: Padding,
	maxZoom = SELECTION_MAX_ZOOM,
): Camera | null {
	if (selectionInView(corners, view, padding)) return null;
	const [[west, south], [east, north]] = corners;
	const lngSpan = Math.max(east - west, 1e-12);
	const latSpan = Math.max(
		Math.abs(mercatorY(north) - mercatorY(south)),
		1e-12,
	);
	const freeWidth = Math.max(view.width - padding.left - padding.right, 1);
	const freeHeight = Math.max(view.height - padding.top - padding.bottom, 1);
	// fit both dimensions of the outline into the free area
	const zoomForWidth = Math.log2((freeWidth * 360) / (512 * lngSpan));
	const zoomForHeight = Math.log2(freeHeight / (512 * latSpan));
	const zoom = Math.min(zoomForWidth, zoomForHeight, maxZoom);
	// centre the outline in the free area; the zoom may be clamped, so the
	// fit is tight in one dimension and slack in the other
	const size = worldSize(zoom);
	const mercCentreY = (mercatorY(north) + mercatorY(south)) / 2;
	const freeCentreX = (padding.left + view.width - padding.right) / 2;
	const freeCentreY = (padding.top + view.height - padding.bottom) / 2;
	return {
		center: [
			(west + east) / 2 - ((freeCentreX - view.width / 2) * 360) / size,
			unmercatorY(mercCentreY - (freeCentreY - view.height / 2) / size),
		],
		zoom,
	};
}

/** Corners of one suburb by id, or null when it is not in the collection. */
export function suburbCorners(
	suburbs: FeatureCollection,
	suburbId: string,
): Corners | null {
	const feature = suburbs.features.find(
		(candidate) => candidate.properties?.suburbId === suburbId,
	);
	if (!feature) return null;
	return boundsOf({ type: "FeatureCollection", features: [feature] });
}
