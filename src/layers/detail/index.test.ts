import { describe, expect, it } from "vitest";
import { detailPointLayers, SHOPPING_NEWCOMER_DOT_MIN_ZOOM } from "./index";

/** A detail set as detail.json describes it (the shape the layer builders read). */
const tiles = {
	template: "urbanica-tiles://detail/{z}/{x}/{y}.pbf",
	bounds: [144.53, -38.35, 145.55, -37.3] as [number, number, number, number],
	minzoom: 14,
	maxzoom: 15,
	layers: ["water", "parks", "waterway", "roads", "rail", "stops", "landmarks", "shopping"],
};

/**
 * The shopping layers' zoom thresholds (CONTRACTS-DETAIL §6): pins from 15,
 * the Round 4 high-count kinds as named dots from 15.5, the original dot
 * kinds from 16. The browser gates cannot prove a below-minzoom absence —
 * MapLibre's queryRenderedFeatures does not filter by a layer's minzoom —
 * so the contract's zoom rows are checked here, on the built layer specs.
 */
describe("shopping layer zoom thresholds (CONTRACTS-DETAIL §6)", () => {
	const byId = new Map(detailPointLayers(tiles).map((layer) => [layer.id, layer]));

	it("draws the shopping pins from zoom 15", () => {
		expect(byId.get("detail-shopping-pin")?.minzoom).toBe(15);
		expect(byId.get("detail-shopping-pin-core")?.minzoom).toBe(15);
	});

	it("draws the Round 4 high-count kinds as dots from zoom 15.5, never as pins", () => {
		expect(SHOPPING_NEWCOMER_DOT_MIN_ZOOM).toBe(15.5);
		expect(byId.get("detail-cheap-eats-dot")?.minzoom).toBe(15.5);
		expect(byId.get("detail-budget-supermarket-dot")?.minzoom).toBe(15.5);
		expect([...byId.keys()]).not.toContain("detail-cheap-eats-pin");
	});

	it("keeps the original dot kinds at their zooms: fruit and vegetables and supermarkets from 16", () => {
		expect(byId.get("detail-fruit-veg-dot")?.minzoom).toBe(16);
		expect(byId.get("detail-supermarket-dot")?.minzoom).toBe(16);
	});

	it("keeps stations from zoom 14", () => {
		expect(byId.get("detail-station-dot")?.minzoom).toBe(14);
	});
});
