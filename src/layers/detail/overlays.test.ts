/**
 * The overlay layer control's wiring (orchestrator/CONTRACTS-DETAIL.md §9):
 * every group maps to exactly the contract's layers, every listed layer
 * belongs to exactly one group, and nothing the groups do not name is ever
 * switched (the water fill is scenery, not an overlay).
 */
import { describe, expect, it } from "vitest";
import { defaultOverlays } from "../../core/store";
import {
	OVERLAY_GROUPS,
	OVERLAY_LAYER_IDS,
	overlayVisibilityOf,
} from "./overlays";

describe("the §9 table", () => {
	it("streets & roads switches the road stack and its names", () => {
		expect(OVERLAY_GROUPS.streets).toEqual([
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
		]);
	});
	it("public transport switches rails, lines, stops and names", () => {
		expect(OVERLAY_GROUPS.transit).toEqual([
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
		]);
	});
	it("bus routes are the sub-toggle of public transport", () => {
		expect(OVERLAY_GROUPS.bus).toEqual(["transit-bus-line", "detail-stop-bus"]);
	});
	it("shopping, landmarks, parks and taxi each switch their layers", () => {
		expect(OVERLAY_GROUPS.shopping).toEqual([
			"detail-shopping-dot",
			"detail-shopping-logo",
			"detail-shopping-label",
		]);
		expect(OVERLAY_GROUPS.landmarks).toEqual([
			"detail-landmark-dot",
			"detail-landmark-label",
		]);
		expect(OVERLAY_GROUPS.parks).toEqual(["detail-park"]);
		expect(OVERLAY_GROUPS.taxi).toEqual(["detail-taxi", "detail-taxi-label"]);
	});
	it("every listed layer belongs to exactly one group", () => {
		const all = Object.values(OVERLAY_GROUPS).flat();
		expect(new Set(all).size).toBe(all.length);
		expect(all).toEqual([...OVERLAY_LAYER_IDS]);
	});
});

describe("visibility under the flags", () => {
	it("an off group's layers hide, an on group's show", () => {
		const overlays = { ...defaultOverlays(), shopping: false };
		expect(overlayVisibilityOf("detail-shopping-dot", overlays)).toBe("none");
		expect(overlayVisibilityOf("detail-shopping-label", overlays)).toBe("none");
		expect(overlayVisibilityOf("detail-highway", overlays)).toBe("visible");
	});
	it("a layer no group names is never switched", () => {
		const overlays = defaultOverlays();
		expect(overlayVisibilityOf("detail-water", overlays)).toBe("visible");
		expect(overlayVisibilityOf("suburbs-fill", overlays)).toBe("visible");
	});
});
