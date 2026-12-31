/**
 * Cross-lane fly-to events (orchestrator/CONTRACTS.md §6). Agent C's council
 * index and key-centres list ask the map to move by dispatching
 * `urbanica:fly-to-lga` ({ lgaId }) or `urbanica:fly-to-centre` ({ centreId })
 * on window; this module resolves the id against the loaded data into a
 * camera and moves the map. Neither event touches the selection store.
 * The search box dispatches the third, `urbanica:fly-to-place`
 * ({ lng, lat } — src/features/searchIndex.ts flyToPlace); SearchFocus
 * (src/map/SearchFocus.tsx) resolves it directly, no id lookup needed.
 *
 * The cameras are pure functions of the data and the current view (tested
 * without a map): an LGA is fitted into the interface-free area like a
 * selected suburb; a centre is centred in that area at z13; a search
 * result is centred in that area at z16.
 */
import type { FeatureCollection } from "geojson";
import { CENTRE_FLY_ZOOM, toCentrePoints } from "../layers/centres";
import { boundsOf, fitBoundsCamera, type Camera, type Corners } from "./bounds";
import { selectionPadding, type CameraView } from "./selection";

export const FLY_TO_LGA_EVENT = "urbanica:fly-to-lga";
export const FLY_TO_CENTRE_EVENT = "urbanica:fly-to-centre";
export const FLY_TO_PLACE_EVENT = "urbanica:fly-to-place";
/** The search box's landmark pick ({ id, lng, lat } — src/features/landmarks.ts
 * flyToLandmark); the landmark card (src/layers/landmarks/Card.tsx) resolves it. */
export const FLY_TO_LANDMARK_EVENT = "urbanica:fly-to-landmark";

/** An LGA is shown whole, never magnified past this. */
export const LGA_FLY_MAX_ZOOM = 12.5;

/**
 * A search result is shown at street level: the MapCanvas maxZoom is 16
 * and the detail labels start at 15.5, so the camera never goes beyond
 * 16 (the search focus must land where the streets are named).
 */
export const PLACE_FLY_ZOOM = 16;

export type FlyToTarget =
	| { type: "lga"; lgaId: string }
	| { type: "centre"; centreId: string };

/** The feature carrying an lgaId, by `LgaProps.lgaId`. */
export function lgaCorners(
	lgas: FeatureCollection | null,
	lgaId: string,
): Corners | null {
	if (!lgas) return null;
	const feature = lgas.features.find(
		(candidate) => candidate.properties?.lgaId === lgaId,
	);
	if (!feature) return null;
	return boundsOf({ type: "FeatureCollection", features: [feature] });
}

/** The point carrying a centreId, by `StrategicCentreProps.centreId`. */
export function centrePoint(
	centres: FeatureCollection | null,
	centreId: string,
): [number, number] | null {
	const point = toCentrePoints(centres).find((c) => c.id === centreId);
	return point ? [point.lng, point.lat] : null;
}

/** Camera showing one whole council in the interface-free area. */
export function flyToLgaCamera(
	lgas: FeatureCollection | null,
	lgaId: string,
	view: CameraView,
	phone: boolean,
): Camera | null {
	const corners = lgaCorners(lgas, lgaId);
	if (!corners) return null; // unknown id: nothing to move to
	return fitBoundsCamera(
		corners,
		view,
		selectionPadding(phone),
		LGA_FLY_MAX_ZOOM,
	);
}

/** Camera centred on one strategic centre at the contract zoom. */
export function flyToCentreCamera(
	centres: FeatureCollection | null,
	centreId: string,
	view: CameraView,
	phone: boolean,
): Camera | null {
	const point = centrePoint(centres, centreId);
	if (!point) return null;
	const [lng, lat] = point;
	const e = 1e-6; // a box around the point: the fit clamps to the target zoom
	return fitBoundsCamera(
		[
			[lng - e, lat - e],
			[lng + e, lat + e],
		],
		view,
		selectionPadding(phone),
		CENTRE_FLY_ZOOM,
	);
}

/**
 * Camera centring a search result (the `urbanica:fly-to-place` event,
 * dispatched by the search box) in the interface-free area at the street
 * zoom — the same flyToCentreCamera trick: a 1e-6-degree box around the
 * point, so the fit clamps to PLACE_FLY_ZOOM and the point lands in the
 * free area (left of the desktop panel / above the phone sheet).
 */
export function placeCamera(
	point: { lng: number; lat: number },
	view: CameraView,
	phone: boolean,
): Camera {
	const e = 1e-6; // a box around the point: the fit clamps to the target zoom
	return fitBoundsCamera(
		[
			[point.lng - e, point.lat - e],
			[point.lng + e, point.lat + e],
		],
		view,
		selectionPadding(phone),
		PLACE_FLY_ZOOM,
	);
}

/**
 * A landmark picked from search is shown at street zoom, a step back
 * from PLACE_FLY_ZOOM: the illustration and its tap card need room
 * around the point, and the detail street names already read at 15.5.
 */
export const LANDMARK_FLY_ZOOM = 15.5;

/** Camera centring a landmark in the interface-free area at LANDMARK_FLY_ZOOM
 * (the same box trick as placeCamera, with the landmark zoom). */
export function landmarkCamera(
	point: { lng: number; lat: number },
	view: CameraView,
	phone: boolean,
): Camera {
	const e = 1e-6; // a box around the point: the fit clamps to the target zoom
	return fitBoundsCamera(
		[
			[point.lng - e, point.lat - e],
			[point.lng + e, point.lat + e],
		],
		view,
		selectionPadding(phone),
		LANDMARK_FLY_ZOOM,
	);
}

/** Reads a dispatched event into a target, or null when its detail is unusable. */
export function flyToTarget(event: Event): FlyToTarget | null {
	const detail = (event as CustomEvent<{ lgaId?: unknown; centreId?: unknown }>)
		.detail;
	if (typeof detail !== "object" || detail === null) return null;
	if (event.type === FLY_TO_LGA_EVENT && typeof detail.lgaId === "string")
		return { type: "lga", lgaId: detail.lgaId };
	if (
		event.type === FLY_TO_CENTRE_EVENT &&
		typeof detail.centreId === "string"
	)
		return { type: "centre", centreId: detail.centreId };
	return null;
}

/** Camera for a target against the loaded data, or null when it is unknown. */
export function flyToCamera(
	target: FlyToTarget,
	data: { lgas: FeatureCollection | null; strategicCentres: FeatureCollection | null },
	view: CameraView,
	phone: boolean,
): Camera | null {
	return target.type === "lga"
		? flyToLgaCamera(data.lgas, target.lgaId, view, phone)
		: flyToCentreCamera(data.strategicCentres, target.centreId, view, phone);
}

/**
 * Subscribes to both events on `target` (window) and calls `move` with the
 * resolved camera; unknown ids and malformed details are ignored. Returns
 * the unsubscribe function.
 */
export function bindFlyToEvents({
	lgas,
	strategicCentres,
	view,
	phone,
	move,
	target,
}: {
	lgas: FeatureCollection | null;
	strategicCentres: FeatureCollection | null;
	view: () => CameraView;
	phone: () => boolean;
	move: (camera: Camera) => void;
	target: Pick<EventTarget, "addEventListener" | "removeEventListener">;
}): () => void {
	const onFlyTo = (event: Event): void => {
		const target_ = flyToTarget(event);
		if (!target_) return;
		const camera = flyToCamera(
			target_,
			{ lgas, strategicCentres },
			view(),
			phone(),
		);
		if (camera) move(camera);
	};
	target.addEventListener(FLY_TO_LGA_EVENT, onFlyTo);
	target.addEventListener(FLY_TO_CENTRE_EVENT, onFlyTo);
	return () => {
		target.removeEventListener(FLY_TO_LGA_EVENT, onFlyTo);
		target.removeEventListener(FLY_TO_CENTRE_EVENT, onFlyTo);
	};
}
