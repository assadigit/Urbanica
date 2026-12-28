import type { FeatureCollection } from "geojson";
import { describe, expect, it } from "vitest";
import { suburbsSourceId } from "../layers/suburbs";
import { loadMapData, type MapData } from "./data";
import { sampleStreets, sampleSuburbs, sampleWater } from "./sample";
import { buildStyle, layerOrder } from "./style";
import { theme } from "./theme";

const data: MapData = {
	suburbs: sampleSuburbs,
	water: sampleWater,
	parks: {
		type: "FeatureCollection",
		features: [],
	} satisfies FeatureCollection,
	streets: sampleStreets,
	standIn: { suburbs: true, water: true, parks: true, streets: true },
};

describe("buildStyle", () => {
	const style = buildStyle(data);

	it("has the four GeoJSON sources and no tiles or glyphs", () => {
		expect(Object.keys(style.sources ?? {}).sort()).toEqual([
			"parks",
			"streets",
			"suburbs",
			"water",
		]);
		for (const source of Object.values(style.sources ?? {})) {
			expect(source.type).toBe("geojson");
		}
		expect(style.glyphs).toBeUndefined();
	});

	it("promotes suburbId so feature-state can key on it", () => {
		const source = style.sources?.[suburbsSourceId];
		expect(source).toBeDefined();
		expect(source?.type === "geojson" && source.promoteId).toBe("suburbId");
	});

	it("keeps the drawing order: land, water, parks, tints, streets, blue outline", () => {
		expect(layerOrder.indexOf("suburbs-outline")).toBeLessThan(
			layerOrder.indexOf("water-fill"),
		);
		expect(layerOrder.indexOf("parks-fill")).toBeLessThan(
			layerOrder.indexOf("suburbs-hover"),
		);
		expect(layerOrder.indexOf("suburbs-selected")).toBeLessThan(
			layerOrder.indexOf("streets-casing"),
		);
		expect(layerOrder.at(-1)).toBe("suburbs-selected-outline");
		expect(style.layers.map((layer) => layer.id)).toEqual(layerOrder);
	});

	it("hides street detail until zoom 12", () => {
		const street = style.layers.find((layer) => layer.id === "streets-line");
		expect(street?.minzoom).toBe(12);
	});

	it("uses the spec accent for the selection outline", () => {
		const outline = style.layers.find(
			(layer) => layer.id === "suburbs-selected-outline",
		);
		expect(
			outline?.type === "line" && outline.paint && "line-color" in outline.paint
				? outline.paint["line-color"]
				: undefined,
		).toBe(theme.accent);
	});
});

describe("style loads with the async loader too", () => {
	it("builds from loadMapData output", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = (async () =>
			new Response("not found", { status: 404 })) as typeof fetch;
		try {
			const loaded = await loadMapData();
			const style = buildStyle(loaded);
			expect(style.layers.length).toBeGreaterThan(5);
		} finally {
			globalThis.fetch = original;
		}
	});
});
