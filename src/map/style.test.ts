import { describe, expect, it } from "vitest";
import {
	fixtureCentralCity,
	fixtureCentralPrecincts,
	fixtureLgas,
	fixtureMetroBoundary,
	fixtureRegionalContext,
	fixtureStrategicCentres,
} from "./fixtures";
import { emptyHierarchy, type MapData, type StreetTiles } from "./data";
import { sampleStreets, sampleSuburbs, sampleWater } from "./sample";
import { regionalFadeSource } from "../layers/regional";
import { buildStyle, interactiveLayerIds, layerOrder } from "./style";
import { theme } from "./theme";

const full: MapData = {
	...emptyHierarchy(),
	lgas: fixtureLgas,
	metroBoundary: fixtureMetroBoundary,
	centralCity: fixtureCentralCity,
	strategicCentres: fixtureStrategicCentres,
	centralPrecincts: fixtureCentralPrecincts,
	suburbs: sampleSuburbs,
	regionalContext: fixtureRegionalContext,
	water: sampleWater,
	parks: { type: "FeatureCollection", features: [] },
	streets: sampleStreets,
	streetTiles: null,
	stations: { type: "FeatureCollection", features: [] },
	standIn: { suburbs: true, water: true, parks: true, streets: true, stations: true },
};

const ids = (data: MapData) => buildStyle(data).layers.map((l) => l.id);

describe("layer order (CONTRACTS §5.1)", () => {
	it("follows the contract bottom-up with every dataset present", () => {
		expect(ids(full)).toEqual(layerOrder()); // no canvas in node: no fade layer
		const order = layerOrder(null, { fade: true });
		const at = (id: string) => order.indexOf(id);
		expect(order[0]).toBe("background");
		expect(at("regional-context-outline")).toBeLessThan(at("regional-fade"));
		expect(at("regional-fade")).toBeLessThan(at("lgas-fill"));
		expect(at("lgas-outline")).toBeLessThan(at("suburbs-outline"));
		expect(at("suburbs-outline")).toBeLessThan(at("water-fill"));
		expect(at("parks-fill")).toBeLessThan(at("suburbs-hover"));
		expect(at("suburbs-selected")).toBeLessThan(at("central-precincts-fill"));
		expect(at("central-precincts-outline")).toBeLessThan(at("central-city-fill"));
		expect(at("central-city-outline")).toBeLessThan(at("streets-casing"));
		expect(at("streets-line")).toBeLessThan(at("metro-perimeter"));
		expect(at("metro-perimeter")).toBeLessThan(at("stations-dot"));
		expect(order.at(-1)).toBe("suburbs-selected-outline");
	});

	it("keeps the perimeter above the fade and the regional context", () => {
		// the fade needs a canvas, so its position is checked on the order model
		const names = layerOrder(null, { fade: true });
		expect(names.indexOf("regional-fade")).toBeGreaterThan(
			names.indexOf("regional-context-outline"),
		);
		expect(names.indexOf("metro-perimeter")).toBeGreaterThan(
			names.indexOf("regional-fade"),
		);
		expect(buildStyle(full).layers.map((l) => l.id)).not.toContain("regional-fade");
		expect(names.indexOf("metro-perimeter")).toBeGreaterThan(
			names.indexOf("regional-context-fill"),
		);
	});

	it("has the contract source ids and no glyphs or third-party tiles", () => {
		const sources = buildStyle(full).sources ?? {};
		for (const id of ["lgas", "metro-boundary", "regional-context", "central-city", "central-precincts", "suburbs"])
			expect(sources[id], id).toBeDefined();
		expect(sources["regional-fade"]).toBeUndefined(); // no canvas in node
		expect(regionalFadeSource(fixtureMetroBoundary, fixtureRegionalContext)).toBeNull();
		expect(buildStyle(full).glyphs).toBeUndefined();
	});

	it("only suburbs-fill is interactive", () => {
		expect(interactiveLayerIds).toEqual(["suburbs-fill"]);
	});
});

describe("fail-closed layers", () => {
	const base: MapData = {
		...emptyHierarchy(),
		suburbs: sampleSuburbs,
		regionalContext: null,
		water: null,
		parks: null,
		streets: null,
		streetTiles: null,
		stations: null,
		standIn: { suburbs: false, water: false, parks: false, streets: false, stations: false },
	};

	it("omits every geographic layer while the hierarchy is in flight", () => {
		const names = ids(base);
		const sources = Object.keys(buildStyle(base).sources ?? {}).sort();
		expect(sources).toEqual(["streets", "suburbs"]);
		for (const id of ["lgas-fill", "metro-perimeter", "regional-context-fill", "central-city-outline", "central-precincts-fill"])
			expect(names).not.toContain(id);
		expect(names.at(-1)).toBe("suburbs-selected-outline");
	});

	it.each([
		["lgas", "lgas-fill", "lgas"],
		["metroBoundary", "metro-perimeter", "metro-boundary"],
		["centralCity", "central-city-outline", "central-city"],
		["centralPrecincts", "central-precincts-outline", "central-precincts"],
	] as const)("adds only %s when just that dataset arrives", (key, layerId, sourceId) => {
		const style = buildStyle({ ...base, [key]: full[key] });
		expect(style.layers.map((l) => l.id)).toContain(layerId);
		expect(style.sources?.[sourceId]).toBeDefined();
		for (const other of ["lgas-fill", "metro-perimeter", "central-city-outline", "central-precincts-outline"])
			if (other !== layerId) expect(style.layers.map((l) => l.id)).not.toContain(other);
	});

	it("uses the theme tokens for the new paint", () => {
		const style = buildStyle(full);
		const paint = (id: string, prop: string) => {
			const layer = style.layers.find((l) => l.id === id);
			return layer?.paint?.[prop as never];
		};
		expect(paint("metro-perimeter", "line-color")).toBe(theme.perimeter);
		expect(paint("lgas-outline", "line-color")).toBe(theme.lgaOutline);
		expect(paint("regional-context-fill", "fill-color")).toBe(theme.regionalLand);
		expect(paint("central-city-outline", "line-color")).toBe(theme.centralCity);
		expect(paint("central-city-fill", "fill-color")).toBe(theme.centralCityFill);
		expect(paint("background", "background-color")).toBe(theme.canvas);
		expect(paint("suburbs-fill", "fill-color")).toBe(theme.land);
	});
});

describe("existing detail layers", () => {
	it("hides street detail until zoom 14 and station dots from 14", () => {
		const style = buildStyle(full);
		expect(style.layers.find((l) => l.id === "streets-line")?.minzoom).toBe(14);
		expect(style.layers.find((l) => l.id === "stations-dot")?.minzoom).toBe(14);
	});

	it("swaps the street source for a bounded vector source in tile mode", () => {
		const tiles: StreetTiles = {
			template: "/data/streets/{z}/{x}/{y}.pbf",
			sourceLayer: "streets",
			bounds: [144.9405, -37.8358, 144.9758, -37.8015],
			minzoom: 13,
			maxzoom: 16,
		};
		const style = buildStyle({ ...full, streets: null, streetTiles: tiles });
		expect(style.sources?.streets?.type).toBe("vector");
		expect(style.layers.map((l) => l.id)).toEqual(layerOrder("streets"));
	});
});

describe("the overview renders before the localities stream in", () => {
	it("omits every suburbs layer (and source) while suburbs is null", () => {
		const style = buildStyle({ ...full, suburbs: null });
		const names = style.layers.map((l) => l.id);
		expect(names).not.toContain("suburbs-fill");
		expect(names).not.toContain("suburbs-selected-outline");
		expect(style.sources?.suburbs).toBeUndefined();
		for (const id of ["lgas-fill", "metro-perimeter", "regional-context-fill"]) expect(names).toContain(id);
		expect(names.at(-1)).toBe("stations-dot");
	});
});
