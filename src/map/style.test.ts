import type { FeatureCollection } from "geojson";
import type { LayerSpecification } from "maplibre-gl";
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
import { FIXTURE_NOTE } from "./fixtures";
import {
	sampleParks,
	sampleStreets,
	sampleSuburbs,
	sampleWater,
} from "./sample";
import { regionalFadeSource } from "../layers/regional";
import { waterFillGeometryTypes } from "../layers/water";
import type { GeoJSONSourceSpecification } from "maplibre-gl";
import { buildStyle, interactiveLayerIds, layerOrder } from "./style";
import { opacity, theme } from "./theme";

/** A synthetic station point (CONTRACTS §8: the note marks it as not geographic data). */
const fixtureStations: FeatureCollection = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: { name: "Fixture Station", note: FIXTURE_NOTE },
			geometry: { type: "Point", coordinates: [144.95, -37.81] },
		},
	],
};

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
	parks: sampleParks,
	streets: sampleStreets,
	streetTiles: null,
	stations: fixtureStations,
	standIn: {
		suburbs: true,
		water: true,
		parks: true,
		streets: true,
		stations: true,
	},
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
		expect(at("central-precincts-outline")).toBeLessThan(
			at("central-city-fill"),
		);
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
		expect(buildStyle(full).layers.map((l) => l.id)).not.toContain(
			"regional-fade",
		);
		expect(names.indexOf("metro-perimeter")).toBeGreaterThan(
			names.indexOf("regional-context-fill"),
		);
	});

	it("has the contract source ids and no glyphs or third-party tiles", () => {
		const sources = buildStyle(full).sources ?? {};
		for (const id of [
			"lgas",
			"metro-boundary",
			"regional-context",
			"central-city",
			"central-precincts",
			"suburbs",
		])
			expect(sources[id], id).toBeDefined();
		expect(sources["regional-fade"]).toBeUndefined(); // no canvas in node
		expect(
			regionalFadeSource(fixtureMetroBoundary, fixtureRegionalContext),
		).toBeNull();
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
		standIn: {
			suburbs: false,
			water: false,
			parks: false,
			streets: false,
			stations: false,
		},
	};

	it("omits every geographic layer while the hierarchy is in flight", () => {
		const names = ids(base);
		const sources = Object.keys(buildStyle(base).sources ?? {}).sort();
		expect(sources).toEqual(["streets", "suburbs"]);
		for (const id of [
			"lgas-fill",
			"metro-perimeter",
			"regional-context-fill",
			"central-city-outline",
			"central-precincts-fill",
		])
			expect(names).not.toContain(id);
		expect(names.at(-1)).toBe("suburbs-selected-outline");
	});

	it.each([
		["lgas", "lgas-fill", "lgas"],
		["metroBoundary", "metro-perimeter", "metro-boundary"],
		["centralCity", "central-city-outline", "central-city"],
		["centralPrecincts", "central-precincts-outline", "central-precincts"],
	] as const)(
		"adds only %s when just that dataset arrives",
		(key, layerId, sourceId) => {
			const style = buildStyle({ ...base, [key]: full[key] });
			expect(style.layers.map((l) => l.id)).toContain(layerId);
			expect(style.sources?.[sourceId]).toBeDefined();
			for (const other of [
				"lgas-fill",
				"metro-perimeter",
				"central-city-outline",
				"central-precincts-outline",
			])
				if (other !== layerId)
					expect(style.layers.map((l) => l.id)).not.toContain(other);
		},
	);

	it("uses the theme tokens for the new paint", () => {
		const style = buildStyle(full);
		const paint = (id: string, prop: string) => {
			const layer = style.layers.find((l) => l.id === id);
			return layer?.paint?.[prop as never];
		};
		expect(paint("metro-perimeter", "line-color")).toBe(theme.perimeter);
		expect(paint("lgas-outline", "line-color")).toBe(theme.lgaOutline);
		expect(paint("regional-context-fill", "fill-color")).toBe(
			theme.regionalLand,
		);
		expect(paint("central-city-outline", "line-color")).toBe(theme.centralCity);
		expect(paint("central-city-fill", "fill-color")).toBe(
			theme.centralCityFill,
		);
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
		for (const id of ["lgas-fill", "metro-perimeter", "regional-context-fill"])
			expect(names).toContain(id);
		expect(names.at(-1)).toBe("stations-dot");
	});
});

/**
 * Round-2 regression (orchestrator/VISUAL-FIDELITY-ROUND.md §1): PR #37
 * added the water and parks LAYERS to buildStyle() but never registered
 * their SOURCES, so MapLibre rejected the diffed style ("layers[8]: source
 * "water" not found") and the whole update aborted — the bays, every park,
 * the regional context and the station dots stopped rendering. Every layer
 * must reference a source of its own style, whatever subset has arrived.
 */
describe("every layer references a registered source (regression: PR #37)", () => {
	const layerIds = (data: MapData) => buildStyle(data).layers.map((l) => l.id);
	/** layers whose `source` is not in the style's sources */
	const sourceOf = (layer: LayerSpecification): string | undefined =>
		"source" in layer ? layer.source : undefined;
	const orphanLayers = (data: MapData) => {
		const style = buildStyle(data);
		const sources = new Set(Object.keys(style.sources ?? {}));
		return style.layers
			.filter(
				(layer) =>
					layer.type !== "background" && !sources.has(sourceOf(layer) ?? ""),
			)
			.map((layer) => `${layer.id} → ${sourceOf(layer)}`);
	};

	it("registers a source for every layer of the full style (water, parks, regional, stations present)", () => {
		expect(full.water).not.toBeNull();
		expect(full.parks?.features.length).toBeGreaterThan(0);
		expect(full.regionalContext?.features.length).toBeGreaterThan(0);
		expect(full.stations?.features.length).toBeGreaterThan(0);
		expect(orphanLayers(full)).toEqual([]);
		const sources = Object.keys(buildStyle(full).sources ?? {}).sort();
		expect(sources).toEqual(
			[
				"central-city",
				"central-precincts",
				"lgas",
				"metro-boundary",
				"parks",
				"regional-context",
				"stations",
				"streets",
				"suburbs",
				"water",
			].sort(),
		);
	});

	it("paints water, parks, the regional context and stations when their data is present", () => {
		for (const id of [
			"water-fill",
			"water-line",
			"parks-fill",
			"regional-context-fill",
			"regional-context-outline",
			"stations-dot",
		])
			expect(layerIds(full), id).toContain(id);
		const style = buildStyle(full);
		expect(style.sources?.water?.type).toBe("geojson");
		expect(style.sources?.parks?.type).toBe("geojson");
		expect(style.sources?.stations?.type).toBe("geojson");
		const layer = (id: string) => {
			const found = style.layers.find((l) => l.id === id);
			if (!found) throw new Error(`layer ${id} missing`);
			return found;
		};
		expect(sourceOf(layer("water-fill"))).toBe("water");
		expect(sourceOf(layer("parks-fill"))).toBe("parks");
	});

	it.each([
		["water", ["water-fill", "water-line"], "water"],
		["parks", ["parks-fill"], "parks"],
		["stations", ["stations-dot"], "stations"],
		[
			"regionalContext",
			["regional-context-fill", "regional-context-outline"],
			"regional-context",
		],
	] as const)(
		"adds %s together with its source when just that dataset arrives",
		(key, layers, sourceId) => {
			const data: MapData = {
				...emptyHierarchy(),
				suburbs: null,
				regionalContext: null,
				water: null,
				parks: null,
				streets: null,
				streetTiles: null,
				stations: null,
				standIn: {
					suburbs: false,
					water: false,
					parks: false,
					streets: false,
					stations: false,
				},
				[key]: full[key],
			};
			expect(orphanLayers(data)).toEqual([]);
			const style = buildStyle(data);
			expect(style.sources?.[sourceId]).toBeDefined();
			for (const id of layers)
				expect(
					style.layers.map((l) => l.id),
					id,
				).toContain(id);
		},
	);

	it("omits the water and parks layers AND sources together while the scenery is in flight", () => {
		const style = buildStyle({ ...full, water: null, parks: null });
		expect(style.layers.map((l) => l.id)).not.toContain("water-fill");
		expect(style.layers.map((l) => l.id)).not.toContain("parks-fill");
		expect(style.sources?.water).toBeUndefined();
		expect(style.sources?.parks).toBeUndefined();
		expect(orphanLayers({ ...full, water: null, parks: null })).toEqual([]);
	});

	it("never leaves an orphan layer for any combination of the scenery datasets", () => {
		const keys = [
			"water",
			"parks",
			"stations",
			"regionalContext",
			"suburbs",
			"lgas",
			"metroBoundary",
			"centralCity",
			"centralPrecincts",
		] as const;
		for (let mask = 0; mask < 1 << keys.length; mask++) {
			const data: MapData = { ...full, streets: null, streetTiles: null };
			keys.forEach((key, bit) => {
				if (!(mask & (1 << bit))) data[key] = null;
			});
			expect(
				orphanLayers(data),
				`datasets present: ${keys.filter((_, bit) => mask & (1 << bit)).join(", ") || "none"}`,
			).toEqual([]);
		}
	});

	it("fills MultiPolygon water too — Port Phillip Bay ships as a MultiPolygon", () => {
		const fill = buildStyle(full).layers.find((l) => l.id === "water-fill");
		const filter = (fill && "filter" in fill
			? fill.filter
			: undefined) as unknown as [string, unknown, string[], boolean, boolean];
		expect(filter[0]).toBe("match");
		expect(filter[2]).toEqual([...waterFillGeometryTypes]);
		expect(filter[2]).toContain("MultiPolygon");
		expect(filter[2]).toContain("Polygon");
		expect(filter[3]).toBe(true);
		expect(filter[4]).toBe(false);
	});
});

describe("selected council highlight (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §4)", () => {
	it("promotes lgaId to the feature id so feature-state can address a council", () => {
		expect(
			(buildStyle(full).sources.lgas as GeoJSONSourceSpecification).promoteId,
		).toBe("lgaId");
	});

	it("places the wash above the scenery and the outline above the streets, under the perimeter", () => {
		const ids = buildStyle(full).layers.map((layer) => layer.id);
		const wash = ids.indexOf("lgas-selected-fill");
		const outline = ids.indexOf("lgas-selected-outline");
		expect(wash).toBeGreaterThan(ids.indexOf("parks-fill"));
		expect(wash).toBeLessThan(ids.indexOf("suburbs-hover"));
		expect(outline).toBeGreaterThan(ids.indexOf("streets-line"));
		expect(outline).toBeLessThan(ids.indexOf("metro-perimeter"));
		// both belong to the councils source and are never interactive
		for (const id of ["lgas-selected-fill", "lgas-selected-outline"]) {
			const layer = buildStyle(full).layers.find((candidate) => candidate.id === id);
			expect((layer as { source?: string }).source).toBe("lgas");
			expect(interactiveLayerIds).not.toContain(id);
		}
	});

	it("is invisible unless the feature state says selected, with the spec's wash and stroke", () => {
		const layers = buildStyle(full).layers;
		const wash = layers.find((layer) => layer.id === "lgas-selected-fill");
		const outline = layers.find((layer) => layer.id === "lgas-selected-outline");
		const washPaint = wash?.paint as Record<string, unknown>;
		const outlinePaint = outline?.paint as Record<string, unknown>;
		expect(washPaint["fill-color"]).toBe(theme.accent);
		expect(JSON.stringify(washPaint["fill-opacity"])).toContain('"feature-state","selected"');
		// the wash opacity when selected is inside the spec's 0.16–0.24 band
		const washOpacity = (washPaint["fill-opacity"] as unknown[])[2];
		expect(washOpacity).toBeGreaterThanOrEqual(0.16);
		expect(washOpacity).toBeLessThanOrEqual(0.24);
		expect(washOpacity).toBe(opacity.councilSelected);
		expect(outlinePaint["line-color"]).toBe(theme.accent);
		// the stroke is 3–4 px across the council fly-to band (zoom 9–12.5)
		const width = outlinePaint["line-width"] as (string | unknown[] | number)[];
		const flat = width.slice(3) as number[];
		const stops = Array.from({ length: flat.length / 2 }, (_, i) => [
			flat[2 * i],
			flat[2 * i + 1],
		] as [number, number]);
		for (const [zoom, pixels] of stops) {
			if (zoom >= 9 && zoom <= 12.5) {
				expect(pixels).toBeGreaterThanOrEqual(3);
				expect(pixels).toBeLessThanOrEqual(4);
			}
		}
		expect(JSON.stringify(outlinePaint["line-opacity"])).toContain('"feature-state","selected"');
	});

	it("omits the highlight layers together with the councils", () => {
		const style = buildStyle({ ...full, lgas: null });
		const ids = style.layers.map((layer) => layer.id);
		expect(ids).not.toContain("lgas-fill");
		expect(ids).not.toContain("lgas-selected-fill");
		expect(ids).not.toContain("lgas-selected-outline");
	});
});
