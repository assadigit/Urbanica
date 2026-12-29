/**
 * Cross-lane fly-to events (orchestrator/CONTRACTS.md §6). Agent C's council
 * index and key-centres list ask the map to move by dispatching
 * `urbanica:fly-to-lga` ({ lgaId }) or `urbanica:fly-to-centre` ({ centreId })
 * on window; this module resolves the id against the loaded data into a
 * camera and moves the map. Neither event touches the selection store.
 *
 * The cameras are pure functions of the data and the current view (tested
 * without a map): an LGA is fitted into the interface-free area like a
 * selected suburb; a centre is centred in that area at z13.
 */
import type { FeatureCollection } from "geojson";
import { CENTRE_FLY_ZOOM, toCentrePoints } from "../layers/centres";
import { boundsOf, fitBoundsCamera, type Camera, type Corners } from "./bounds";
import { selectionPadding, type CameraView } from "./selection";

export const FLY_TO_LGA_EVENT = "urbanica:fly-to-lga";
export const FLY_TO_CENTRE_EVENT = "urbanica:fly-to-centre";

/** An LGA is shown whole, never magnified past this. */
export const LGA_FLY_MAX_ZOOM = 12.5;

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
 * resolved camera; unknown ids and malformed details are ignored. When a
 * camera resolved, `onResolved` hears which target it was — this is what
 * makes a council pick highlight that council (spec §4; the id has already
 * been resolved against the loaded data, so an unknown id never reaches it).
 * Returns the unsubscribe function.
 */
export function bindFlyToEvents({
	lgas,
	strategicCentres,
	view,
	phone,
	move,
	target,
	onResolved,
}: {
	lgas: FeatureCollection | null;
	strategicCentres: FeatureCollection | null;
	view: () => CameraView;
	phone: () => boolean;
	move: (camera: Camera) => void;
	target: Pick<EventTarget, "addEventListener" | "removeEventListener">;
	/** called after `move` with the target that resolved (never for an unknown id) */
	onResolved?: (target: FlyToTarget) => void;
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
		if (camera) {
			move(camera);
			onResolved?.(target_);
		}
	};
	target.addEventListener(FLY_TO_LGA_EVENT, onFlyTo);
	target.addEventListener(FLY_TO_CENTRE_EVENT, onFlyTo);
	return () => {
		target.removeEventListener(FLY_TO_LGA_EVENT, onFlyTo);
		target.removeEventListener(FLY_TO_CENTRE_EVENT, onFlyTo);
	};
}
