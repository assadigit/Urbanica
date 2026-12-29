/**
 * The overlay layer control's wiring (orchestrator/CONTRACTS-DETAIL.md §9).
 *
 * Agent C's legend rows write the `overlays` flags in src/core/store.ts;
 * Agent B (this file + ./OverlaySync.tsx) applies them: every group maps to
 * the MapLibre layer visibility of exactly the layers named in the §9
 * table. Two ids the table does not name are included because their layers
 * exist for the contract's own rules — `transit-train-vline` (V/Line is
 * dashed, so it is a second train layer) and `detail-shopping-logo` (the
 * brand logos §9 itself requires) — REQUEST to add both to §4's layer-id
 * list.
 */
import { OVERLAY_IDS, type OverlayId, type Overlays } from "../../core/store";

/** Group id → the layers the group switches (§9's table). */
export const OVERLAY_GROUPS: Record<OverlayId, readonly string[]> = {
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
		"transit-train-vline",
		"detail-stop-tram",
		"detail-stop-tram-label",
		"detail-stop-station",
		"transit-station-label",
	],
	bus: ["transit-bus-line", "detail-stop-bus"],
	shopping: ["detail-shopping-dot", "detail-shopping-logo", "detail-shopping-label"],
	landmarks: ["detail-landmark-dot", "detail-landmark-label"],
	parks: ["detail-park"],
	taxi: ["detail-taxi", "detail-taxi-label"],
};

/** Every layer id some group switches. */
export const OVERLAY_LAYER_IDS: readonly string[] = [
	...new Set(OVERLAY_IDS.flatMap((id) => OVERLAY_GROUPS[id])),
];

/**
 * The visibility a layer id carries under the given flags: the group's
 * value when the layer belongs to a group ("visible" or "none"), otherwise
 * "visible" (e.g. `detail-water`, which no group switches, or the base
 * map's own layers — they are never touched).
 */
export const overlayVisibilityOf = (
	layerId: string,
	overlays: Overlays,
): "visible" | "none" => {
	for (const id of OVERLAY_IDS) {
		if (OVERLAY_GROUPS[id].includes(layerId))
			return overlays[id] ? "visible" : "none";
	}
	return "visible";
};
