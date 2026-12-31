import type { Feature, FeatureCollection } from "geojson";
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
import {
	emptyHierarchy,
	emptyTransit,
	type DetailTiles,
	type MapData,
	type TransitData,
} from "./data";
import { FIXTURE_NOTE } from "./fixtures";
import { sampleParks, sampleSuburbs, sampleWater } from "./sample";
import { regionalFadeSource } from "../layers/regional";
import { waterFillGeometryTypes } from "../layers/water";
import { detailSourceId, detailSource } from "../layers/detail";
import {
	transitBusLineLayer,
	transitTramLineLayer,
	transitTrainLayers,
} from "../layers/transit";
import { OVERLAY_LAYERS, hiddenLayerIds } from "./overlayGroups";
import type { Overlays } from "../core/store";
import {
	absoluteSpriteUrl,
	buildStyle,
	interactiveLayerIds,
	layerOrder,
} from "./style";
import { theme } from "./theme";

/** Synthetic detail-tile metadata: the bounds are a test rectangle, not the tile set's. */
const fixtureDetailTiles: DetailTiles = {
	bounds: [144.9, -37.85, 144.97, -37.79],
	minzoom: 14,
	maxzoom: 15,
};

/** One synthetic transit line (CONTRACTS §8 note; `operator` only on trains). */
const transitLine = (
	id: string,
	extra: { operator?: string } = {},
): Feature => ({
	type: "Feature",
	properties: { id, name: id, colour: "#0b5cab", ...extra, note: FIXTURE_NOTE },
	geometry: {
		type: "MultiLineString",
		coordinates: [[[144.95, -37.81], [144.96, -37.82]]],
	},
});

/** The three line files, synthetic but shape-conformant (contract §3). */
const fixtureTransit: TransitData = {
	train: {
		type: "FeatureCollection",
		features: [
			transitLine("train-fixture"),
			transitLine("train-fixture-vline", { operator: "V/Line" }),
		],
	},
	tram: {
		type: "FeatureCollection",
		features: [transitLine("tram-fixture")],
	},
	bus: {
		type: "FeatureCollection",
		features: [transitLine("bus-fixture")],
	},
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
	detailTiles: fixtureDetailTiles,
	standIn: {
		suburbs: true,
		water: true,
		parks: true,
	},
};

/** One synthetic shopping store per class (CONTRACTS §8 note). */
/** a services collection in the source's own shape (the REQUEST-1 port):
 * the fail-closed rule omits the layers until the data arrives, so the
 * visibility gates need a collection present to hide */
const fixtureServices: FeatureCollection = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: { name: "Fixture Medical Centre", kind: "medical_centre", class: "medicalCentre" },
			geometry: { type: "Point", coordinates: [144.95, -37.81] },
		},
	],
};

const fixtureShopping: FeatureCollection = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: { name: "Fixture Costco", chain: "Costco", class: "owner", logo: "costco", note: FIXTURE_NOTE },
			geometry: { type: "Point", coordinates: [144.95, -37.81] },
		},
		{
			type: "Feature",
			properties: { name: "Fixture Greengrocer", chain: null, class: "fruitVeg", note: FIXTURE_NOTE },
			geometry: { type: "Point", coordinates: [144.951, -37.811] },
		},
	],
};

const allTransit = {
	transit: fixtureTransit,
};

const ids = (data: MapData, transit: TransitData = emptyTransit()) =>
	buildStyle(data, { transit }).layers.map((l) => l.id);

describe("layer order (CONTRACTS §5.1, CONTRACTS-DETAIL §4)", () => {
	it("follows the contract bottom-up with every dataset present", () => {
		const everything = (shopping: FeatureCollection | null) =>
			buildStyle(full, { transit: fixtureTransit, shopping }).layers.map(
				(l) => l.id,
			);
		/* the REQUEST-1 port (Round 4): the services pair and the facility
		   dots join the order — services after the shopping pair, the
		   nameless facility dots on top of the detail overlays */
		const withServices = buildStyle(full, {
			transit: fixtureTransit,
			shopping: fixtureShopping,
			services: fixtureServices,
		}).layers.map((l) => l.id);
		expect(withServices).toEqual(
			layerOrder({
				detail: true,
				transit: { train: true, tram: true, bus: true },
				shopping: true,
				services: true,
			}),
		);
		const atServices = (id: string) => withServices.indexOf(id);
		expect(atServices("detail-shopping-label")).toBeLessThan(atServices("detail-services-dot"));
		expect(atServices("detail-services-label")).toBeLessThan(atServices("detail-bbq-dot"));
		expect(atServices("detail-picnic-site-dot")).toBeLessThan(atServices("melbourne-boundary-casing"));
		expect(everything(null)).toEqual(
			layerOrder({
				detail: true,
				transit: { train: true, tram: true, bus: true },
			}),
		); // no canvas in node: no fade layer
		expect(everything(fixtureShopping)).toEqual(
			layerOrder({
				detail: true,
				transit: { train: true, tram: true, bus: true },
				shopping: true,
			}),
		);
		const order = layerOrder({
			fade: true,
			detail: true,
			transit: { train: true, tram: true, bus: true },
			shopping: true,
		});
		const at = (id: string) => order.indexOf(id);
		expect(order[0]).toBe("background");
		expect(at("regional-context-outline")).toBeLessThan(at("regional-fade"));
		expect(at("regional-fade")).toBeLessThan(at("lgas-fill"));
		expect(at("lgas-outline")).toBeLessThan(at("suburbs-outline"));
		expect(at("suburbs-outline")).toBeLessThan(at("detail-park"));
		// detail parks and water sit under the Vicmap scenery (contract §4)
		expect(at("detail-water")).toBeLessThan(at("water-fill"));
		expect(at("parks-fill")).toBeLessThan(at("suburbs-hover"));
		expect(at("suburbs-selected")).toBeLessThan(at("central-precincts-fill"));
		expect(at("central-precincts-outline")).toBeLessThan(
			at("central-city-fill"),
		);
		// the road hierarchy where streets-casing/streets-line were
		expect(at("central-city-outline")).toBeLessThan(at("detail-highway-casing"));
		expect(at("detail-highway")).toBeLessThan(at("detail-major-casing"));
		expect(at("detail-major")).toBeLessThan(at("detail-minor-casing"));
		expect(at("detail-minor")).toBeLessThan(at("detail-lane"));
		expect(at("detail-lane")).toBeLessThan(at("detail-path"));
		expect(at("detail-path")).toBeLessThan(at("detail-rail"));
		expect(at("detail-tram-track")).toBeLessThan(at("transit-bus-line"));
		// transit lines above the roads; road names above the lines they
		// name; the perimeter between the names and the stops (contract §4)
		expect(at("transit-train-line")).toBeLessThan(at("detail-road-name-major"));
		expect(at("detail-road-name-major")).toBeLessThan(at("detail-road-name-minor"));
		expect(at("detail-road-name-minor")).toBeLessThan(at("metro-perimeter"));
		// stops, taxi, labels and landmarks above the perimeter, shopping
		// above them, the selected outline last of all
		expect(at("metro-perimeter")).toBeLessThan(at("detail-stop-bus"));
		expect(at("detail-stop-bus")).toBeLessThan(at("detail-stop-tram"));
		expect(at("detail-stop-tram")).toBeLessThan(at("detail-taxi"));
		expect(at("detail-taxi")).toBeLessThan(at("detail-stop-tram-label"));
		expect(at("detail-stop-tram-label")).toBeLessThan(at("detail-stop-station"));
		expect(at("detail-stop-station")).toBeLessThan(at("transit-station-label"));
		expect(at("transit-station-label")).toBeLessThan(at("detail-landmark-dot"));
		expect(at("detail-landmark-label")).toBeLessThan(at("detail-shopping-dot"));
		expect(at("detail-shopping-dot")).toBeLessThan(at("detail-shopping-label"));
		expect(at("detail-shopping-label")).toBeLessThan(
			at("suburbs-selected-outline"),
		);
		expect(order.at(-1)).toBe("suburbs-selected-outline");
	});

	it("keeps the perimeter above the fade and the regional context", () => {
		// the fade needs a canvas, so its position is checked on the order model
		const names = layerOrder({ fade: true });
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
		const style = buildStyle(full, {
			transit: fixtureTransit,
			shopping: fixtureShopping,
		});
		const sources = style.sources ?? {};
		for (const id of [
			"lgas",
			"metro-boundary",
			"regional-context",
			"central-city",
			"central-precincts",
			"suburbs",
			"detail",
			"transit-train",
			"transit-tram",
			"transit-bus",
			"shopping",
		])
			expect(sources[id], id).toBeDefined();
		expect(sources["regional-fade"]).toBeUndefined(); // no canvas in node
		expect(
			regionalFadeSource(fixtureMetroBoundary, fixtureRegionalContext),
		).toBeNull();
		expect(style.glyphs).toBeUndefined();
		// the old CBD street source is gone, replaced by the detail set
		expect(sources.streets).toBeUndefined();
		expect(sources.stations).toBeUndefined();
	});

	it("declares the shopping sprite only when the shopping data is in (spec §7.4)", () => {
		// without data: no sprite — the opening view must not fetch it
		expect(buildStyle(full).sprite).toBeUndefined();
		expect(buildStyle(full, { shopping: null }).sprite).toBeUndefined();
		// with data: the sprite array, the shopping id over its base URL
		// (Node has no origin — the browser absolutizes, see the helper)
		const sprite = buildStyle(full, { shopping: fixtureShopping }).sprite;
		expect(sprite).toEqual([{ id: "shopping", url: "/sprites/shopping" }]);
		expect(absoluteSpriteUrl("/sprites/shopping")).toBe("/sprites/shopping");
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
		detailTiles: null,
		standIn: {
			suburbs: false,
			water: false,
			parks: false,
		},
	};

	it("omits every geographic layer while the hierarchy is in flight", () => {
		const names = ids(base);
		const sources = Object.keys(buildStyle(base).sources ?? {}).sort();
		expect(sources).toEqual(["suburbs"]);
		for (const id of [
			"lgas-fill",
			"metro-perimeter",
			"regional-context-fill",
			"central-city-outline",
			"central-precincts-fill",
			"detail-highway",
			"detail-stop-station",
			"transit-train-line",
		])
			expect(names).not.toContain(id);
		expect(names.at(-1)).toBe("suburbs-selected-outline");
	});

	it.each([
		["lgas", "lgas-fill", "lgas", []],
		["metroBoundary", "metro-perimeter", "metro-boundary", []],
		["centralCity", "central-city-outline", "central-city", []],
		["centralPrecincts", "central-precincts-fill", "central-precincts", ["central-precincts-outline"]],
		["detailTiles", "detail-minor", "detail", []],
	] as const)(
		"adds only %s when just that dataset arrives",
		(key, layerId, sourceId, extraOwn) => {
			const style = buildStyle({ ...base, [key]: full[key] }, allTransit);
			expect(style.layers.map((l) => l.id)).toContain(layerId);
			expect(style.sources?.[sourceId]).toBeDefined();
			const own = new Set<string>([layerId, ...extraOwn]);
			for (const other of ([
				"lgas-fill",
				"metro-perimeter",
				"central-city-outline",
				"central-precincts-outline",
				"detail-minor",
			] as string[]))
				if (!own.has(other))
					expect(style.layers.map((l) => l.id)).not.toContain(other);
		},
	);

	it("uses the theme tokens for the new paint", () => {
		const style = buildStyle(full, allTransit);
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
		expect(paint("detail-park", "fill-color")).toBe(theme.detailPark);
		expect(paint("detail-highway-casing", "line-color")).toBe(
			theme.detailFreewayCasing,
		);
		expect(paint("detail-highway", "line-color")).toBe(theme.detailRoadLine);
		expect(paint("transit-tram-line", "line-color")).toBe(theme.transitTram);
		expect(paint("transit-bus-line", "line-opacity")).toBe(0.55);
	});
});

describe("the detail tile source (CONTRACTS-DETAIL §1, §4)", () => {
	it("is a bounded vector source through the urbanica-tiles protocol", () => {
		const source = buildStyle(full).sources?.[detailSourceId];
		expect(source).toBeDefined();
		expect(source?.type).toBe("vector");
		if (source?.type !== "vector") return;
		expect(source.tiles).toEqual(["urbanica-tiles://{z}/{x}/{y}"]);
		expect(source.bounds).toEqual(fixtureDetailTiles.bounds);
		expect(source.minzoom).toBe(14);
		// zoom 16 is the overzoom of the zoom-15 tiles, so maxzoom stays 15
		expect(source.maxzoom).toBe(15);
		// the exported source builder agrees with what the style registered
		expect(detailSource(fixtureDetailTiles)).toEqual(source);
	});

	it("brings every detail layer in together — no metadata, no layers", () => {
		const without = ids({ ...full, detailTiles: null });
		for (const id of [
			"detail-park",
			"detail-water",
			"detail-highway-casing",
			"detail-minor",
			"detail-lane",
			"detail-path",
			"detail-rail",
			"detail-tram-track",
			"detail-stop-bus",
			"detail-stop-tram",
			"detail-stop-station",
		])
			expect(without, id).not.toContain(id);
		expect(buildStyle({ ...full, detailTiles: null }).sources?.detail).toBeUndefined();
	});

	it("the detail layers carry the tiles' source layers", () => {
		const style = buildStyle(full);
		const sourceLayer = (id: string) =>
			(style.layers.find((l) => l.id === id) as { "source-layer"?: string })[
				"source-layer"
			];
		expect(sourceLayer("detail-minor")).toBe("roads");
		expect(sourceLayer("detail-park")).toBe("landuse");
		expect(sourceLayer("detail-water")).toBe("water");
		expect(sourceLayer("detail-stop-station")).toBe("pois");
	});
});

describe("the transit line sources (CONTRACTS-DETAIL §3, §4)", () => {
	it("each network's layers arrive only with its own file", () => {
		// only the train file: train layers, no tram, no bus
		let style = buildStyle(full, { transit: { ...emptyTransit(), train: fixtureTransit.train } });
		expect(style.layers.map((l) => l.id)).toEqual(
			layerOrder({ detail: true, transit: { train: true } }),
		);
		expect(style.sources?.["transit-train"]).toBeDefined();
		expect(style.sources?.["transit-tram"]).toBeUndefined();
		expect(style.sources?.["transit-bus"]).toBeUndefined();

		// no transit data at all: not one transit layer, whatever the zoom
		style = buildStyle(full);
		for (const layer of [
			transitBusLineLayer,
			transitTramLineLayer,
			...transitTrainLayers,
		])
			expect(style.layers.map((l) => l.id), layer.id).not.toContain(layer.id);
	});

	it("the train layers read each line's own colour", () => {
		const style = buildStyle(full, allTransit);
		const line = style.layers.find((l) => l.id === "transit-train-line");
		if (line?.type !== "line") throw new Error("train line layer missing");
		expect(line.paint?.["line-color"]).toEqual(["get", "colour"]);
		expect(line.minzoom).toBe(11);
	});
});

describe("overlay groups (CONTRACTS-DETAIL §9)", () => {
	const overlays = (over: Partial<Overlays>): Overlays => ({
		streets: true,
		transit: true,
		bus: true,
		shopping: true,
		landmarks: true,
		parks: true,
		taxi: true,
		services: true,
		facilities: true,
		melbourneCity: true,
		greaterMelbourne: true,
		...over,
	});

	const visibility = (style: ReturnType<typeof buildStyle>, id: string) => {
		const layer = style.layers.find((l) => l.id === id);
		if (!layer) throw new Error(`layer ${id} missing`);
		const layout = layer.layout as { visibility?: string } | undefined;
		return layout?.visibility ?? "visible";
	};

	it("every group's layers are visible when every flag is on", () => {
		const style = buildStyle(full, { ...allTransit, overlays: overlays({}) });
		for (const layer of style.layers) {
			const layout = layer.layout as { visibility?: string } | undefined;
			expect(layout?.visibility ?? "visible", layer.id).toBe("visible");
		}
	});

	it.each(Object.keys(OVERLAY_LAYERS) as (keyof typeof OVERLAY_LAYERS)[])(
		"switching %s off hides exactly its layers",
		(group) => {
			const style = buildStyle(full, {
				...allTransit,
				shopping: fixtureShopping,
				services: fixtureServices,
				overlays: overlays({ [group]: false }),
			});
			const hidden = hiddenLayerIds(overlays({ [group]: false }));
			for (const layer of style.layers) {
				const expected = hidden.has(layer.id) ? "none" : "visible";
				expect(visibility(style, layer.id), `${group} off: ${layer.id}`).toBe(
					expected,
				);
			}
			// the layers still exist with their sources — hidden, not removed
			for (const id of OVERLAY_LAYERS[group])
				expect(style.layers.map((l) => l.id), id).toContain(id);
		},
	);

	it("the bus sub-toggle hides the bus line and the bus stops, not the trains", () => {
		const style = buildStyle(full, {
			...allTransit,
			overlays: overlays({ bus: false }),
		});
		expect(visibility(style, "transit-bus-line")).toBe("none");
		expect(visibility(style, "detail-stop-bus")).toBe("none");
		expect(visibility(style, "transit-train-line")).toBe("visible");
		expect(visibility(style, "detail-stop-station")).toBe("visible");
	});

	it("the bus sub-toggle follows its parent group: transit off hides the bus layers too (C-5)", () => {
		const flags = overlays({ transit: false, bus: true });
		const style = buildStyle(full, { ...allTransit, overlays: flags });
		// the bus layers hide with either flag off (§9 sub-toggle semantics)
		expect(visibility(style, "transit-bus-line")).toBe("none");
		expect(visibility(style, "detail-stop-bus")).toBe("none");
		// the parent group's own layers hide exactly as before
		expect(visibility(style, "detail-stop-station")).toBe("none");
		expect(visibility(style, "transit-train-line")).toBe("none");
		// hiddenLayerIds is pure: the hidden set carries the bus layers, the
		// store's bus flag survives untouched, and the bus group is exactly
		// the line and the stops
		const hidden = hiddenLayerIds(flags);
		expect([...OVERLAY_LAYERS.bus]).toEqual([
			"transit-bus-line",
			"detail-stop-bus",
		]);
		for (const id of OVERLAY_LAYERS.bus) expect(hidden, id).toContain(id);
		expect(flags.bus).toBe(true);
	});

	it("detail-water is a base layer: no group hides it", () => {
		const everythingOff = overlays({
			streets: false,
			transit: false,
			bus: false,
			shopping: false,
			landmarks: false,
			parks: false,
			taxi: false,
		});
		const style = buildStyle(full, { ...allTransit, overlays: everythingOff });
		expect(visibility(style, "detail-water")).toBe("visible");
	});
});

describe("the Melbourne boundary overlays (boundary-toggle feature)", () => {
	const overlaysOn = (): Overlays => ({
		streets: true,
		transit: true,
		bus: true,
		shopping: true,
		landmarks: true,
		parks: true,
		taxi: true,
		services: true,
		facilities: true,
		melbourneCity: true,
		greaterMelbourne: true,
	});
	const visibility = (style: ReturnType<typeof buildStyle>, id: string) => {
		const layer = style.layers.find((l) => l.id === id);
		if (!layer) throw new Error(`layer ${id} missing`);
		const layout = layer.layout as { visibility?: string } | undefined;
		return layout?.visibility ?? "visible";
	};
	const boundaryLayer = (style: ReturnType<typeof buildStyle>, id: string) => {
		const layer = style.layers.find((l) => l.id === id);
		if (!layer) throw new Error(`layer ${id} missing`);
		return layer;
	};

	it("draws only the City of Melbourne (lga-343), never its neighbours", () => {
		const style = buildStyle(full, allTransit);
		for (const id of [
			"melbourne-boundary-fill",
			"melbourne-boundary-casing",
			"melbourne-boundary-outline",
		]) {
			const filter = (boundaryLayer(style, id) as { filter?: unknown })
				.filter as unknown as (string | string[])[];
			expect(filter, id).toEqual(["==", ["get", "lgaId"], "lga-343"]);
		}
	});

	it("hides every boundary layer while its flag is off, whatever the others say", () => {
		const bothOff: Overlays = { ...overlaysOn(), melbourneCity: false, greaterMelbourne: false };
		const style = buildStyle(full, { ...allTransit, overlays: bothOff });
		for (const id of [
			"melbourne-boundary-fill",
			"melbourne-boundary-casing",
			"melbourne-boundary-outline",
			"metro-emphasis-fill",
			"metro-emphasis-outline",
		])
			expect(visibility(style, id), id).toBe("none");
		/* the always-drawn perimeter stays: the overlay is an emphasis,
		   not the base coverage outline */
		expect(visibility(style, "metro-perimeter")).toBe("visible");
	});

	it("the municipality reads under an active council selection, above the shopping labels", () => {
		const style = buildStyle(full, {
			...allTransit,
			shopping: fixtureShopping,
			overlays: overlaysOn(),
		});
		const order = style.layers.map((l) => l.id);
		const at = (id: string) => order.indexOf(id);
		/* the municipal tint sits beneath the picked council's tint and
		   the hover/selection passes, so every interactive state reads on
		   top of it (main's council-fill position, kept by the merge) */
		expect(at("melbourne-boundary-fill")).toBeLessThan(at("lgas-selected-fill"));
		expect(at("lgas-selected-fill")).toBeLessThan(at("suburbs-selected"));
		/* the boundary pair sits above the shopping labels, beneath the
		   picked council's casing+outline */
		expect(at("detail-shopping-label")).toBeLessThan(at("melbourne-boundary-casing"));
		expect(at("melbourne-boundary-casing")).toBeLessThan(at("melbourne-boundary-outline"));
		expect(at("melbourne-boundary-outline")).toBeLessThan(at("lgas-selected-casing"));
		/* the Greater Melbourne emphasis: the tint above the locality fills
		   and under the scenery; the heavier line right over the perimeter */
		expect(at("suburbs-outline")).toBeLessThan(at("metro-emphasis-fill"));
		expect(at("metro-emphasis-fill")).toBeLessThan(at("detail-park"));
		expect(at("metro-emphasis-fill")).toBeLessThan(at("water-fill"));
		expect(at("metro-perimeter")).toBeLessThan(at("metro-emphasis-outline"));
		expect(at("metro-emphasis-outline")).toBeLessThan(at("detail-stop-bus"));
	});

	it("omits the boundary layers with their datasets (fail-closed), source and layers together", () => {
		const noLgas = buildStyle({ ...full, lgas: null }, allTransit);
		for (const id of [
			"melbourne-boundary-fill",
			"melbourne-boundary-casing",
			"melbourne-boundary-outline",
		])
			expect(noLgas.layers.map((l) => l.id), id).not.toContain(id);
		const noMetro = buildStyle({ ...full, metroBoundary: null }, allTransit);
		for (const id of ["metro-emphasis-fill", "metro-emphasis-outline"])
			expect(noMetro.layers.map((l) => l.id), id).not.toContain(id);
		expect(noMetro.layers.map((l) => l.id)).not.toContain("metro-perimeter");
	});

	it("paints the boundary overlays in their theme tokens", () => {
		const style = buildStyle(full, allTransit);
		const paint = (id: string, prop: string) => boundaryLayer(style, id).paint?.[prop as never];
		expect(paint("melbourne-boundary-fill", "fill-color")).toBe(theme.melbourneBoundaryFill);
		expect(paint("melbourne-boundary-outline", "line-color")).toBe(theme.melbourneBoundary);
		expect(paint("melbourne-boundary-casing", "line-color")).toBe(theme.selectionCasing);
		expect(paint("metro-emphasis-fill", "fill-color")).toBe(theme.metroEmphasisFill);
		expect(paint("metro-emphasis-outline", "line-color")).toBe(theme.perimeter);
	});
});

describe("the overview renders before the localities stream in", () => {
	it("omits every suburbs layer (and source) while suburbs is null", () => {
		const style = buildStyle({ ...full, suburbs: null }, allTransit);
		const names = style.layers.map((l) => l.id);
		expect(names).not.toContain("suburbs-fill");
		expect(names).not.toContain("suburbs-selected-outline");
		expect(style.sources?.suburbs).toBeUndefined();
		for (const id of ["lgas-fill", "metro-perimeter", "regional-context-fill"])
			expect(names).toContain(id);
		/* with localities absent, the last layer is the picked council's
		   outline (owner request, PR #86) — the suburbs' selected outline needs
		   suburbs */
		expect(names.at(-1)).toBe("lgas-selected-outline");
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
	const layerIds = (data: MapData, transit: TransitData = emptyTransit()) =>
		buildStyle(data, { transit }).layers.map((l) => l.id);
	/** layers whose `source` is not in the style's sources */
	const sourceOf = (layer: LayerSpecification): string | undefined =>
		"source" in layer ? layer.source : undefined;
	const orphanLayers = (
		data: MapData,
		transit: TransitData = emptyTransit(),
		shopping: FeatureCollection | null = null,
	) => {
		const style = buildStyle(data, { transit, shopping });
		const sources = new Set(Object.keys(style.sources ?? {}));
		return style.layers
			.filter(
				(layer) =>
					layer.type !== "background" && !sources.has(sourceOf(layer) ?? ""),
			)
			.map((layer) => `${layer.id} → ${sourceOf(layer)}`);
	};

	it("registers a source for every layer of the full style", () => {
		expect(full.water).not.toBeNull();
		expect(full.parks?.features.length).toBeGreaterThan(0);
		expect(full.regionalContext?.features.length).toBeGreaterThan(0);
		expect(orphanLayers(full, fixtureTransit)).toEqual([]);
		expect(orphanLayers(full, fixtureTransit, fixtureShopping)).toEqual([]);
		const sources = Object.keys(buildStyle(full, allTransit).sources ?? {}).sort();
		expect(sources).toEqual(
			[
				"central-city",
				"central-precincts",
				"detail",
				"lgas",
				"metro-boundary",
				"parks",
				"regional-context",
				"suburbs",
				"transit-bus",
				"transit-tram",
				"transit-train",
				"water",
			].sort(),
		);
	});

	it("paints water, parks and the regional context when their data is present", () => {
		for (const id of [
			"water-fill",
			"water-line",
			"parks-fill",
			"regional-context-fill",
			"regional-context-outline",
		])
			expect(layerIds(full), id).toContain(id);
		const style = buildStyle(full);
		expect(style.sources?.water?.type).toBe("geojson");
		expect(style.sources?.parks?.type).toBe("geojson");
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
		["detailTiles", ["detail-park", "detail-minor", "detail-stop-station"], "detail"],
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
				detailTiles: null,
				standIn: {
					suburbs: false,
					water: false,
					parks: false,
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

	it("never leaves an orphan layer for any combination of the datasets", () => {
		const keys = [
			"water",
			"parks",
			"regionalContext",
			"suburbs",
			"lgas",
			"metroBoundary",
			"centralCity",
			"centralPrecincts",
			"detailTiles",
		] as const;
		for (let mask = 0; mask < 1 << keys.length; mask++) {
			const data: MapData = { ...full };
			keys.forEach((key, bit) => {
				if (!(mask & (1 << bit))) data[key] = null;
			});
			expect(
				orphanLayers(data),
				`datasets present: ${keys.filter((_, bit) => mask & (1 << bit)).join(", ") || "none"}`,
			).toEqual([]);
		}
		// the same sweep across the three transit files and the shopping
		// index (data and layers appear together, but the sweep proves it)
		for (let mask = 0; mask < 16; mask++) {
			const transit: TransitData = {
				train: mask & 1 ? fixtureTransit.train : null,
				tram: mask & 2 ? fixtureTransit.tram : null,
				bus: mask & 4 ? fixtureTransit.bus : null,
			};
			const shopping = mask & 8 ? fixtureShopping : null;
			expect(
				orphanLayers(full, transit, shopping),
				`transit/shopping mask ${mask}`,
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
