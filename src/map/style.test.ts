import type { FeatureCollection } from "geojson";
import { describe, expect, it } from "vitest";
import { fixtureCentralCity, fixtureCentralPrecincts, fixtureLgas, fixtureMetroBoundary, fixtureRegionalContext, fixtureStrategicCentres } from "./fixtures";
import { DETAIL_TILE_LAYERS, emptyHierarchy, emptyTransit, type MapData } from "./data";
import { evalZoomInterp } from "./expressions";
import { sampleParks, sampleSuburbs, sampleWater } from "./sample";
import { buildStyle, interactiveLayerIds } from "./style";
import { theme } from "./theme";

/** Synthetic, not geographic (CONTRACTS §8): one line per mode. */
const lines = (mode: "train" | "tram" | "bus", operator: string): FeatureCollection => ({
	type: "FeatureCollection",
	features: [{ type: "Feature", properties: { id: `${mode}-x`, name: "X", mode, operator, routes: [] }, geometry: { type: "MultiLineString", coordinates: [[[144.9, -37.8], [144.95, -37.82]]] } }],
});
const fullTransit = { train: lines("train", "metro"), tram: lines("tram", "ptv"), bus: lines("bus", "ptv") };
const tiles = { template: "urbanica-tiles://detail/{z}/{x}/{y}.pbf", bounds: [144.77, -37.86, 145.05, -37.73] as [number, number, number, number], minzoom: 14, maxzoom: 15, layers: [...DETAIL_TILE_LAYERS] };

const full: MapData = {
	...emptyHierarchy(),
	lgas: fixtureLgas, metroBoundary: fixtureMetroBoundary, centralCity: fixtureCentralCity, strategicCentres: fixtureStrategicCentres, centralPrecincts: fixtureCentralPrecincts,
	suburbs: sampleSuburbs, regionalContext: fixtureRegionalContext, water: sampleWater, parks: sampleParks,
	detailTiles: tiles, transit: fullTransit,
	standIn: { suburbs: true, water: true, parks: true },
};
const base: MapData = { ...full, ...emptyHierarchy(), suburbs: null, regionalContext: null, water: null, parks: null, detailTiles: null, transit: emptyTransit(), standIn: { suburbs: false, water: false, parks: false } };

const ids = (data: MapData, busRoutes = true) => buildStyle(data, { busRoutes }).layers.map((l) => l.id);
const at = (order: string[], id: string) => {
	const index = order.indexOf(id);
	if (index === -1) throw new Error(`no layer ${id}`);
	return index;
};
const layer = (data: MapData, id: string) => {
	const found = buildStyle(data, { busRoutes: true }).layers.find((l) => l.id === id);
	if (!found) throw new Error(`layer ${id} missing`);
	return found;
};

describe("layer order (CONTRACTS §5.1 with CONTRACTS-DETAIL's insertions)", () => {
	it("keeps the existing order and inserts the detail and transit groups", () => {
		const order = ids(full);
		expect(order[0]).toBe("background");
		expect(at(order, "regional-context-outline")).toBeLessThan(at(order, "lgas-fill"));
		expect(at(order, "lgas-outline")).toBeLessThan(at(order, "suburbs-outline"));
		expect(at(order, "suburbs-outline")).toBeLessThan(at(order, "water-fill"));
		expect(at(order, "water-fill")).toBeLessThan(at(order, "detail-water-fill"));
		expect(at(order, "detail-water-fill")).toBeLessThan(at(order, "parks-fill"));
		expect(at(order, "parks-fill")).toBeLessThan(at(order, "detail-parks-fill"));
		expect(at(order, "detail-parks-fill")).toBeLessThan(at(order, "suburbs-hover"));
		expect(at(order, "central-city-outline")).toBeLessThan(at(order, "detail-street-casing"));
		expect(at(order, "detail-freeway-fill")).toBeLessThan(at(order, "detail-railway-line"));
		expect(at(order, "detail-tram-line")).toBeLessThan(at(order, "transit-train-metro"));
		expect(at(order, "transit-bus-line")).toBeLessThan(at(order, "metro-perimeter"));
		expect(at(order, "metro-perimeter")).toBeLessThan(at(order, "detail-station-dot"));
		expect(at(order, "detail-supermarket-dot")).toBeLessThan(at(order, "suburbs-selected-outline"));
		expect(order.at(-1)).toBe("suburbs-selected-outline");
	});
	it("only suburbs-fill is interactive", () => {
		expect(interactiveLayerIds).toEqual(["suburbs-fill"]);
	});
	it("has no glyphs and the detail source is the contract's shape", () => {
		const style = buildStyle(full);
		expect(style.glyphs).toBeUndefined();
		expect(style.sources?.detail).toEqual({ type: "vector", tiles: ["urbanica-tiles://detail/{z}/{x}/{y}.pbf"], minzoom: 14, maxzoom: 15, bounds: tiles.bounds });
	});
});

describe("every layer references a registered source (regression: PR #37)", () => {
	const orphanLayers = (data: MapData, busRoutes: boolean) => {
		const style = buildStyle(data, { busRoutes });
		const sources = new Set(Object.keys(style.sources ?? {}));
		return style.layers.filter((l) => l.type !== "background" && !sources.has((l as { source?: string }).source ?? "")).map((l) => l.id);
	};
	it("for the full style, with and without buses", () => {
		expect(orphanLayers(full, true)).toEqual([]);
		expect(orphanLayers(full, false)).toEqual([]);
	});
	it("for every combination of the datasets", () => {
		const keys = ["water", "parks", "suburbs", "lgas", "metroBoundary", "centralCity", "centralPrecincts", "detailTiles"] as const;
		for (let mask = 0; mask < 1 << keys.length; mask++) {
			const data: MapData = { ...full };
			keys.forEach((key, bit) => { if (!(mask & (1 << bit))) data[key] = null; });
			for (const busRoutes of [true, false]) expect(orphanLayers(data, busRoutes), `mask ${mask} bus ${busRoutes}`).toEqual([]);
		}
	});
	it("adds each detail group together with the source when the tiles arrive", () => {
		const style = buildStyle({ ...base, detailTiles: tiles });
		expect(style.sources?.detail).toBeDefined();
		for (const id of ["detail-water-fill", "detail-street-fill", "detail-railway-line", "detail-station-dot", "detail-shopping-pin"]) expect(style.layers.map((l) => l.id)).toContain(id);
		expect(Object.keys(style.sources ?? {})).toEqual(["detail"]);
	});
	it("omits the detail source and layers together while detail.json is missing", () => {
		const style = buildStyle(base);
		expect(style.sources?.detail).toBeUndefined();
		expect(style.layers.some((l) => l.id.startsWith("detail-"))).toBe(false);
	});
});

describe("bus routes (CONTRACTS-DETAIL §8)", () => {
	it("draw bus layers and source only while the switch is on", () => {
		expect(ids(full, true)).toContain("transit-bus-line");
		expect(buildStyle(full, { busRoutes: true }).sources?.["transit-bus"]).toBeDefined();
		expect(ids(full, false)).not.toContain("transit-bus-line");
		expect(buildStyle(full, { busRoutes: false }).sources?.["transit-bus"]).toBeUndefined();
		expect(buildStyle(full).layers.map((l) => l.id)).not.toContain("transit-bus-line");
		expect(ids(full, false)).toEqual(expect.arrayContaining(["transit-train-metro", "transit-train-vline", "transit-tram-line"]));
	});
	it("draw nothing for a mode whose file has not loaded", () => {
		const style = buildStyle({ ...base, transit: { train: fullTransit.train, tram: null, bus: fullTransit.bus } }, { busRoutes: true });
		expect(style.layers.map((l) => l.id)).toEqual(["background", "transit-train-metro", "transit-train-vline", "transit-bus-line"]);
		expect(Object.keys(style.sources ?? {})).toEqual(["transit-train", "transit-bus"]);
	});
});

describe("thresholds equal the contract's (CONTRACTS-DETAIL §6)", () => {
	it.each([
		["detail-water-fill", 14], ["detail-parks-fill", 14], ["detail-waterway-line", 14],
		["detail-freeway-fill", 14], ["detail-arterial-fill", 14], ["detail-street-fill", 14], ["detail-lane-fill", 14], ["detail-footpath-line", 15],
		["detail-railway-line", 14], ["detail-tram-line", 14],
		["detail-station-dot", 14], ["detail-tram-stop-dot", 15], ["detail-bus-stop-dot", 15], ["detail-taxi-rank-dot", 16],
		["detail-landmark-dot", 14],
		["detail-shopping-pin", 15], ["detail-fruit-veg-dot", 16], ["detail-supermarket-dot", 16],
		["transit-train-metro", 11], ["transit-train-vline", 11], ["transit-tram-line", 12.5], ["transit-bus-line", 14.5],
	])("%s draws from zoom %s", (id, minzoom) => {
		expect(layer(full, id).minzoom).toBe(minzoom);
	});
	it("reads each layer from its own tile layer", () => {
		expect((layer(full, "detail-station-dot") as { "source-layer"?: string })["source-layer"]).toBe("stops");
		expect((layer(full, "detail-shopping-pin") as { "source-layer"?: string })["source-layer"]).toBe("shopping");
		expect((layer(full, "detail-landmark-dot") as { "source-layer"?: string })["source-layer"]).toBe("landmarks");
	});
	it("omits a layer whose tile layer the set does not carry", () => {
		const names = ids({ ...full, detailTiles: { ...tiles, layers: ["roads"] } });
		expect(names).toContain("detail-street-fill");
		expect(names).not.toContain("detail-station-dot");
		expect(names).not.toContain("detail-water-fill");
	});
});

describe("the road hierarchy at zoom 15 (§7.2 gate)", () => {
	const width = (id: string, zoom: number) => {
		const paint = layer(full, id).paint as Record<string, unknown>;
		return evalZoomInterp(paint["line-width"] as never, zoom);
	};
	it("a freeway is wider than a street and a street wider than a lane, casings included", () => {
		for (const zoom of [14, 15, 15.5, 16]) {
			expect(width("detail-freeway-fill", zoom)).toBeGreaterThan(width("detail-street-fill", zoom));
			expect(width("detail-street-fill", zoom)).toBeGreaterThan(width("detail-lane-fill", zoom));
			expect(width("detail-freeway-casing", zoom)).toBeGreaterThan(width("detail-street-casing", zoom));
		}
	});
	it("uses the §7.2 widths at 14 and 15.5", () => {
		expect([width("detail-freeway-fill", 14), width("detail-freeway-fill", 15.5)]).toEqual([3.5, 8]);
		expect([width("detail-arterial-fill", 14), width("detail-arterial-fill", 15.5)]).toEqual([2.5, 6]);
		expect([width("detail-street-fill", 14), width("detail-street-fill", 15.5)]).toEqual([1, 4.5]);
		expect([width("detail-lane-fill", 14), width("detail-lane-fill", 15.5)]).toEqual([0.5, 1.8]);
		expect(width("detail-footpath-line", 15.5)).toBeCloseTo(1.2, 9);
	});
	it("paints with the §7.1 tokens and dashes what the contract dashes", () => {
		const paint = (id: string) => layer(full, id).paint as Record<string, unknown>;
		expect(paint("detail-freeway-fill")["line-color"]).toBe(theme.freeway);
		expect(paint("detail-arterial-casing")["line-color"]).toBe(theme.arterialCasing);
		expect(paint("detail-railway-line")["line-color"]).toBe(theme.railway);
		expect(paint("detail-footpath-line")["line-dasharray"]).toBeDefined();
		expect(paint("transit-train-vline")["line-dasharray"]).toBeDefined();
		expect(paint("transit-train-metro")["line-dasharray"]).toBeUndefined();
		// §7: the §7.1 opacity times a fade that is 1 up to 13.5 and 0 at 15
		const opacity = (id: string, zoom: number) => evalZoomInterp(paint(id)["line-opacity"] as never, zoom);
		expect(opacity("transit-train-metro", 12)).toBe(0.38);
		expect(opacity("transit-train-metro", 13.5)).toBe(0.38);
		expect(opacity("transit-tram-line", 12)).toBe(0.45);
		// bus lines do not fade (contract correction, 27e0b22): 0.45 throughout
		expect(opacity("transit-bus-line", 12)).toBe(0.45);
		expect(opacity("transit-bus-line", 14.75)).toBe(0.45);
		expect(opacity("transit-bus-line", 16)).toBe(0.45);
		expect(opacity("transit-train-metro", 15)).toBe(0);
		expect(opacity("transit-tram-line", 14.25)).toBeCloseTo(0.225, 9);
	});
});
