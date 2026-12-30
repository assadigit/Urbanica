/**
 * Unit tests for the newcomer layers (Round 4 enrichment,
 * docs/ROUND-4-NEWCOMER-PLACES.md): the class derivation from
 * newcomer.json's kind, the owner-named shopping treatment's zoom
 * thresholds, and the two layer ids in their order — the shopping
 * pair's own gates, so the enrichment layer cannot drift from the
 * established set's conventions.
 */
import { describe, expect, it } from "vitest";
import type { NewcomerIndex } from "../../core/contracts";
import { theme } from "../../map/theme";
import {
	NEWCOMER_LOAD_ZOOM,
	NEWCOMER_ZOOMS,
	newcomerClass,
	newcomerDotLayer,
	newcomerLabelLayer,
	newcomerLayers,
	newcomerSourceId,
	toNewcomerCollection,
} from "./index";

/** A place of the published index's shape. */
const place = (overrides: Partial<NewcomerIndex["places"][number]> = {}) => ({
	category: "iranian grocer",
	chain: null,
	name: "My Market",
	kind: "iranian_grocer",
	lng: 145.113,
	lat: -37.772,
	suburb: "TEMPLESTOWE LOWER",
	pinned: true,
	...overrides,
});

const index = (places: NewcomerIndex["places"]): NewcomerIndex => ({
	generated: "2026-12-30T14:39:00.025Z",
	categories: [...new Set(places.map((p) => p.category))].sort(),
	places,
});

describe("newcomerClass (the layer's two kinds)", () => {
	it("iranian_grocer is iranian, government_service is government", () => {
		expect(newcomerClass(place({ kind: "iranian_grocer" }))).toBe("iranian");
		expect(newcomerClass(place({ kind: "government_service" }))).toBe("government");
	});

	it("both classes carry the owner-named shopping treatment (§2)", () => {
		// few and curated: the pins draw as early as the owner-named places,
		// and their names from 15.0 — the label zoom of markets and Costco
		expect(NEWCOMER_ZOOMS.iranian).toEqual({ dot: 14.6, label: 15 });
		expect(NEWCOMER_ZOOMS.government).toEqual({ dot: 14.6, label: 15 });
		expect(NEWCOMER_LOAD_ZOOM).toBe(14.6);
	});
});

describe("the collection", () => {
	it("carries class and kind per point, pinned places only", () => {
		const collection = toNewcomerCollection(
			index([
				place(),
				place({ kind: "government_service", category: "government service centre", name: "Centrelink Melbourne" }),
			]),
		);
		expect(collection.features).toHaveLength(2);
		const [iranian, government] = collection.features;
		expect(iranian.properties).toMatchObject({ class: "iranian", kind: "iranian_grocer", name: "My Market" });
		expect(government.properties).toMatchObject({ class: "government", kind: "government_service" });
		for (const feature of collection.features)
			expect(feature.geometry.type).toBe("Point");
	});
});

describe("the layers (the shopping pair's conventions)", () => {
	it("the two ids in order, both on the newcomer source", () => {
		expect(newcomerLayers.map((l) => l.id)).toEqual([
			"detail-newcomer-dot",
			"detail-newcomer-label",
		]);
		for (const layer of newcomerLayers)
			expect((layer as { source?: string }).source, layer.id).toBe(newcomerSourceId);
	});

	it("the dot layer paints saffron and navy with the white ring", () => {
		if (newcomerDotLayer.type !== "circle") throw new Error("not a circle");
		const colour = JSON.stringify(newcomerDotLayer.paint?.["circle-color"]);
		expect(colour).toContain(theme.detailNewcomerIranian);
		expect(colour).toContain(theme.detailNewcomerGovernment);
		// the owner-named treatment: 4 px dot with the 1 px white ring
		expect(newcomerDotLayer.paint?.["circle-radius"]).toBe(2);
		expect(newcomerDotLayer.paint?.["circle-stroke-width"]).toBe(1);
		expect(newcomerDotLayer.paint?.["circle-stroke-color"]).toBe("#ffffff");
	});

	it("the dot layer opens at 14.6, the label at 15.0", () => {
		expect(newcomerDotLayer.minzoom).toBe(14.6);
		expect(newcomerLabelLayer.minzoom).toBe(15);
		const dotFilter = JSON.stringify((newcomerDotLayer as { filter?: unknown }).filter);
		expect(dotFilter).toContain('14.6');
	});

	it("the label layer is a native symbol with the detail font stack", () => {
		if (newcomerLabelLayer.type !== "symbol") throw new Error("not a symbol");
		expect(newcomerLabelLayer.layout?.["text-size"]).toBe(11);
		expect(newcomerLabelLayer.layout?.["text-field"]).toEqual(["get", "name"]);
		expect(newcomerLabelLayer.paint?.["text-color"]).toBe(theme.detailNewcomerLabel);
	});
});
