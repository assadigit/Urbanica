/**
 * Overlay group wiring (orchestrator/CONTRACTS-DETAIL.md §9): every detail
 * layer belongs to exactly one legend group; Agent C's rows write the
 * `overlays` flags (src/core/store.ts, committed in Session 0) and
 * buildStyle bakes each flag into its layers' `layout.visibility`.
 *
 * Mechanism note: the contract names `setLayoutProperty`, but the map's
 * style is REBUILT on every data phase through react-map-gl's diffed
 * setStyle — an imperative visibility change made between rebuilds is
 * computed against the last stylesheet and silently reverted by the next
 * diff. Baking the flag into buildStyle keeps one source of truth: the
 * toggles, the lazy loading and the rebuilt style all read the same
 * store. The user-visible behaviour is the contract's (a group's layers
 * all disappear when its row is unticked).
 */
import type { Overlays, OverlayId } from "../core/store";

/**
 * Every layer of each group (contract §9). The Session 2 layers (road
 * names, labels, taxi, landmarks, shopping) are listed already so Agent
 * C's control and Agent E's gate can rely on the full map the moment the
 * layers land.
 */
export const OVERLAY_LAYERS: Record<OverlayId, readonly string[]> = {
	streets: [
		"detail-highway-casing",
		"detail-highway",
		"detail-major-casing",
		"detail-major",
		"detail-minor-casing",
		"detail-minor",
		"detail-lane",
		"detail-path",
		"detail-road-name-major",
		"detail-road-name-minor",
	],
	transit: [
		"detail-rail",
		"detail-tram-track",
		"transit-tram-line",
		"transit-train-casing",
		"transit-train-line",
		// REQUEST (docs/progress/B-MAP-LAYERS.md): the dashed V/Line twin
		"transit-train-line-vline",
		"detail-stop-tram",
		"detail-stop-tram-label",
		"detail-stop-station",
		"transit-station-label",
	],
	bus: ["transit-bus-line", "detail-stop-bus"],
	shopping: ["detail-shopping-dot", "detail-shopping-label"],
	landmarks: ["detail-landmark-dot", "detail-landmark-label"],
	parks: ["detail-park"],
	taxi: ["detail-taxi"],
};

/** The layer ids hidden by the current flags (empty: everything draws). */
export const hiddenLayerIds = (overlays: Overlays): Set<string> => {
	const hidden = new Set<string>();
	for (const id of Object.keys(OVERLAY_LAYERS) as OverlayId[]) {
		if (overlays[id]) continue;
		for (const layer of OVERLAY_LAYERS[id]) hidden.add(layer);
	}
	return hidden;
};
