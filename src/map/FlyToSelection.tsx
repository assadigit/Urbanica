/**
 * Moves the map to a selected suburb that is not fully in view
 * (docs/PLAN.md § 4.2) — the SPEC's "see where it sits". Watches
 * selectedId from the store the way FeatureStateSync does; the
 * move-or-not decision and the target camera are pure functions in
 * selection.ts (unit-tested there), fed here with the live camera.
 *
 * Never moves on hover (hover never enters this component), never on
 * clearing (the effect skips a null selection), never for a suburb
 * that is already fully in view — clicking Carlton at the opening view
 * leaves the camera untouched — and never twice for one selection: the
 * effect fires on selection changes, plus once at mount for a suburb
 * that was selected before the outlines arrived (a deep link such as
 * /suburbs/pakenham, or returning from a full page; MapView opens the
 * camera on that suburb directly, so this is a no-op there). With
 * prefers-reduced-motion the map moves at once instead of animating.
 */
import type { FeatureCollection } from "geojson";
import { useEffect, useMemo } from "react";
import { useMap } from "react-map-gl/maplibre";
import { useSelection } from "../core/store";
import { selectionCamera, selectionPadding, suburbCorners } from "./selection";

/** Phone breakpoint matching Agent D's bottom sheet, as in MapView. */
const phoneWidth = (): boolean =>
	typeof window !== "undefined" &&
	window.matchMedia("(max-width: 768px)").matches;

export default function FlyToSelection({
	suburbs,
}: {
	suburbs: FeatureCollection;
}) {
	const { current: map } = useMap();
	const selectedId = useSelection((s) => s.selectedId);
	const reducedMotion = useMemo(
		() =>
			typeof window !== "undefined" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches,
		[],
	);

	useEffect(() => {
		if (!map || !selectedId) return;
		const corners = suburbCorners(suburbs, selectedId);
		if (!corners) return; // unknown id: nothing to move to
		const center = map.getCenter();
		const canvas = map.getCanvas();
		const camera = selectionCamera(corners, {
			center: [center.lng, center.lat],
			zoom: map.getZoom(),
			width: canvas.clientWidth,
			height: canvas.clientHeight,
		}, selectionPadding(phoneWidth()));
		if (!camera) return; // already fully in view — never move
		if (reducedMotion) map.jumpTo(camera);
		else map.flyTo(camera);
	}, [map, selectedId, suburbs, reducedMotion]);

	return null;
}
