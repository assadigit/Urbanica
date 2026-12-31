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
 * Every layer of each group (contract §9). Road names, stop and landmark
 * labels, taxi ranks and shopping belong to the groups below since
 * Session 2 of the round (the contract's §4/§9 ids, plus the two blessed
 * additions noted inline).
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
	parks: ["detail-park", "detail-beach"],
	/* The Round 4 REQUEST-1 port (owner ruling, 31 December 2026): the
	 * everyday services (a lazy GeoJSON index, one dot-and-label pair) and
	 * the free facilities (nameless dots straight off the tile pois layer) */
	services: ["detail-services-dot", "detail-services-label"],
	facilities: [
		"detail-bbq-dot",
		"detail-outdoor-gym-dot",
		"detail-bicycle-repair-dot",
		"detail-picnic-site-dot",
	],
	// REQUEST (docs/progress/B-MAP-LAYERS.md): `detail-taxi-label` is the
	// label twin of the §4 list's `detail-taxi` (a circle layer cannot
	// carry text) — the same stand-in pattern as `transit-train-line-vline`
	taxi: ["detail-taxi", "detail-taxi-label"],
	/* The boundary-toggle feature (src/layers/boundaries): two groups that
	 * default OFF, so they arrive hidden and a legend switch draws them —
	 * the inverse of the detail groups above, through the same flag. */
	melbourneCity: [
		"melbourne-boundary-fill",
		"melbourne-boundary-casing",
		"melbourne-boundary-outline",
	],
	greaterMelbourne: ["metro-emphasis-fill", "metro-emphasis-outline"],
};

/**
 * The layer ids hidden by the current flags (empty: everything draws).
 *
 * `bus` is a SUB-TOGGLE of public transport (contract §9): its layers draw
 * only while BOTH flags are on, so a parent group that is off hides them
 * whatever the stored bus flag says (REQUEST C-5). The stored flag itself
 * survives untouched — the control shows the bus row disabled with
 * `data-parent-off`, and switching the parent back on restores the stored
 * choice. Pure in the flags: it never reads or writes the store.
 */
export const hiddenLayerIds = (overlays: Overlays): Set<string> => {
	const hidden = new Set<string>();
	for (const id of Object.keys(OVERLAY_LAYERS) as OverlayId[]) {
		const on =
			id === "bus" ? overlays.bus && overlays.transit : overlays[id];
		if (on) continue;
		for (const layer of OVERLAY_LAYERS[id]) hidden.add(layer);
	}
	return hidden;
};
