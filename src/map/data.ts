/**
 * Loads map datasets in phases so the map can open as early as possible
 * (docs/progress/A.md REQUEST C-2, the main-content budget):
 *
 *  1. `loadHierarchy()` — the overview's name hierarchy: lgas, the derived
 *     metro boundary, the central-city outline, the strategic centres and
 *     the optional precincts (~75 KB gz together, preloaded from index.html).
 *     The map renders as soon as the boundary (or the councils) resolves, so
 *     the metropolitan overview is up before the 930 KB locality file lands.
 *  2. `loadOpening()` — suburbs.geojson: locality outlines, the search index
 *     and the deep-link selection camera stream in behind the overview. The
 *     opening camera comes from the metro boundary and falls back to the
 *     suburb bbox only when the boundary is absent.
 *  3. `loadDetail()` — the background scenery once the canvas module and the
 *     suburbs have landed: regional context (the fade's canvas), water, parks,
 *     the detail tile set's metadata (detail.json — the tiles themselves are
 *     fetched by the `urbanica-tiles` protocol only once the camera reaches
 *     zoom 14, so the opening view loads no tiles) and stations.
 *
 *  Everything after phase 1 applies through a diffed setStyle (react-map-gl
 *  maps a changed mapStyle prop onto map.setStyle with diff:true).
 *
 * Real files under public/data are tried first (paths come from
 * src/core/contracts.ts `DATA`). The suburbs keep their stand-in sample
 * (src/map/sample.ts). The six geographic/context datasets of the
 * geographic-integrity contract (CONTRACTS §1) are FAIL-CLOSED: a missing or
 * malformed file simply omits its layers — no stand-in exists and the app
 * never renders fabricated councils, perimeters, CBD outlines or centres.
 * The map-detail datasets (detail.json, the three transit line files,
 * shopping.json) follow the same rule (CONTRACTS-DETAIL §4): no metadata,
 * no layers.
 */
import type { Feature, FeatureCollection, Point } from "geojson";
import {
	DATA,
	detailTilesMeta,
	shoppingIndex,
} from "../core/contracts";
import {
	toShoppingFeatures,
	type ShoppingFeatureProps,
} from "../layers/shopping";
import { fetchDataJson as fetchJson } from "../core/loader";
import { sampleParks, sampleSuburbs, sampleWater } from "./sample";

/**
 * The detail tile set (orchestrator/CONTRACTS-DETAIL.md §1), read from
 * `public/data/detail.json`. `bounds` stays on the source so MapLibre never
 * requests tiles outside the set — a tile that is still absent inside the
 * box is answered by the SPA fallback, which the protocol handler turns
 * into an empty tile (src/map/tileProtocol.ts).
 */
export type DetailTiles = {
	/** [west, south, east, north] */
	bounds: [number, number, number, number];
	minzoom: number;
	maxzoom: number;
};

/**
 * The three transit line files (CONTRACTS-DETAIL §3), loaded lazily by
 * zoom and overlay flag (src/map/TransitLoader.tsx): train from zoom 11
 * while the `transit` group is on, tram from 12.5, bus from 14.5 while
 * the `bus` sub-toggle is on. Each slot is null until its file has been
 * validated; a missing or malformed file keeps its layers off.
 */
export type TransitData = {
	train: FeatureCollection | null;
	tram: FeatureCollection | null;
	bus: FeatureCollection | null;
};

/** The transit slots before anything loads. */
export const emptyTransit = (): TransitData => ({
	train: null,
	tram: null,
	bus: null,
});

/**
 * The overview's name hierarchy (CONTRACTS §3.2, §3.3, §4). Every dataset is
 * nullable: null means "not loaded yet, or failed the shape check" and the
 * style omits its source and layers until it appears. No stand-ins.
 */
export type HierarchyData = {
	/** the 31 council polygons (lgas.geojson) */
	lgas: FeatureCollection | null;
	/** the derived perimeter, exactly one feature (metro-boundary.geojson) */
	metroBoundary: FeatureCollection | null;
	/** the sourced central-city outline(s) (central-city-context.geojson) */
	centralCity: FeatureCollection | null;
	/** strategic centre points (strategic-centres.geojson) */
	strategicCentres: FeatureCollection | null;
	/** optional precinct polygons/points (central-precincts.geojson) */
	centralPrecincts: FeatureCollection | null;
};

/**
 * Everything the map needs, with the datasets of the later phases
 * nullable: null means "not loaded yet" (or failed) and the style omits
 * the source and its layers until it appears.
 */
export type MapData = HierarchyData & {
	/** the localities; null until they stream in behind the overview (the hierarchy renders first — the main-content budget) */
	suburbs: FeatureCollection | null;
	/** adjoining non-metro councils, context only (regional-context-lgas.geojson) */
	regionalContext: FeatureCollection | null;
	water: FeatureCollection | null;
	parks: FeatureCollection | null;
	/** the detail tile set's metadata; null until detail.json validates */
	detailTiles: DetailTiles | null;
	/** CBD+Southbank railway stations (B's stations.geojson); null until loaded.
	 *  The station DOTS now come from the detail tiles' pois layer; this file
	 *  feeds the DOM station names until the native labels land (Session 2). */
	stations: FeatureCollection | null;
	/** the lazily loaded shopping source; null until its zoom and group */
	shopping: ShoppingData | null;
	/** true when the real file for a dataset is absent or unusable */
	standIn: {
		suburbs: boolean;
		water: boolean;
		parks: boolean;
		stations: boolean;
	};
};

/** Phase 1: just the suburbs, for the opening camera and first outlines. */
export type OpeningData = {
	suburbs: FeatureCollection;
	standIn: boolean;
};

/** Phase 3: the background scenery the opening hierarchy does not need. */
export type DetailData = {
	/** regional context (nullable: no stand-in exists) */
	regionalContext: FeatureCollection | null;
	water: FeatureCollection;
	parks: FeatureCollection;
	/** the detail tile set (nullable: no stand-in exists, contract §4) */
	detailTiles: DetailTiles | null;
	stations: FeatureCollection;
	standIn: {
		water: boolean;
		parks: boolean;
		stations: boolean;
	};
};

/** The hierarchy datasets before they arrive (every slot null). */
export const emptyHierarchy = (): HierarchyData => ({
	lgas: null,
	metroBoundary: null,
	centralCity: null,
	strategicCentres: null,
	centralPrecincts: null,
});

/**
 * B's stations file, now in src/core/contracts.ts `DATA` (A granted the
 * REQUEST from PR #18). Like every DATA path it is site-root-absolute.
 */

/**
 * The detail tile set: detail.json through the `detailTilesMeta` Zod
 * schema (src/core/contracts.ts, the contract's own shape). Fail-closed —
 * a missing file (the SPA fallback's HTML does not parse), a malformed
 * one or a metadata disagreement omits every detail layer.
 */
export async function loadDetailTiles(): Promise<DetailTiles | null> {
	const json = await fetchJson(DATA.detailJson);
	const parsed = detailTilesMeta.safeParse(json);
	if (!parsed.success) return null;
	const { bounds, minzoom, maxzoom } = parsed.data;
	// [west, south, east, north] must actually span something — the schema
	// checks the shape, not the geometry (REQUEST: a .refine on the schema)
	if (bounds[0] >= bounds[2] || bounds[1] >= bounds[3]) return null;
	return { bounds: [...bounds], minzoom, maxzoom };
}

/** `#rrggbb` — the PTV line colours (contract §3). */
const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

/** A route's geometry: one shape per line, simplified (contract §3). */
const isLineGeometry = (geometry: unknown): boolean => {
	if (typeof geometry !== "object" || geometry === null) return false;
	const { type, coordinates } = geometry as {
		type?: string;
		coordinates?: unknown;
	};
	return (
		(type === "LineString" || type === "MultiLineString") &&
		Array.isArray(coordinates)
	);
};

/**
 * The shape of all three line files (contract §3): every feature a
 * LineString or MultiLineString carrying `id`, `name` and a `#rrggbb`
 * `colour`; the train file additionally carries `operator` (Metro or
 * V/Line — the dashed-V/Line rule reads it). One bad feature omits the
 * whole file: the lines are a network, a partial network is a wrong map.
 */
const usableTransitLines = (
	value: unknown,
	options: { operator?: boolean } = {},
): value is FeatureCollection => {
	if (!isCollection(value)) return false;
	return value.features.every((feature) => {
		const properties = feature.properties ?? {};
		return (
			isLineGeometry(feature.geometry) &&
			isString(properties.id) &&
			isString(properties.name) &&
			typeof properties.colour === "string" &&
			HEX_COLOUR.test(properties.colour) &&
			(options.operator !== true || isString(properties.operator))
		);
	});
};

async function loadTransitLines(
	url: string,
	options: { operator?: boolean } = {},
): Promise<FeatureCollection | null> {
	const json = await fetchJson(url);
	return usableTransitLines(json, options) ? json : null;
}

/** The 18 metropolitan train lines and the V/Line routes (operator required). */
export const loadTransitTrain = (): Promise<FeatureCollection | null> =>
	loadTransitLines(DATA.transitTrain, { operator: true });

/** The 24 tram routes. */
export const loadTransitTram = (): Promise<FeatureCollection | null> =>
	loadTransitLines(DATA.transitTram);

/** The metropolitan bus routes. */
export const loadTransitBus = (): Promise<FeatureCollection | null> =>
	loadTransitLines(DATA.transitBus);

/* ---- the shopping source (CONTRACTS-DETAIL §2, §9) -------------------- */

/** The lazily loaded shopping source: the index's points and the sprite URL. */
export type ShoppingData = {
	features: Feature<Point, ShoppingFeatureProps>[];
	/** the sprite base URL when the shopping sprite probed good, else null */
	spriteUrl: string | null;
};

/** A sprite JSON the style can declare: every icon entry fully numeric. */
const usableSprite = (value: unknown): value is Record<string, unknown> => {
	if (typeof value !== "object" || value === null || Array.isArray(value))
		return false;
	return Object.values(value).every(
		(entry) =>
			typeof entry === "object" &&
			entry !== null &&
			["x", "y", "width", "height"].every(
				(k) => typeof (entry as Record<string, unknown>)[k] === "number",
			),
	);
};

/**
 * The shopping sprite, probed once: its icon keys (the chain slugs) when the
 * sprite JSON exists and parses, else null — a null probe keeps the style
 * sprite-less so MapLibre never logs a sprite 404 (the fixture ships a stub
 * sprite; Agent A's build publishes the real one). The URL is absolute in a
 * browser (the style resolves sprite paths against the map's base).
 */
export async function loadShoppingSprite(): Promise<{
	icons: ReadonlySet<string>;
	url: string | null;
} | null> {
	const json = await fetchJson(`${DATA.shoppingSprite}.json`);
	if (!usableSprite(json)) return null;
	const url =
		typeof window === "undefined"
			? `${DATA.shoppingSprite}`
			: `${new URL(window.location.href).origin}${DATA.shoppingSprite}`;
	return { icons: new Set(Object.keys(json)), url };
}

/**
 * The shopping index as the `shopping` source's features, with each store's
 * §2 class and the sprite key of its chain when the sprite holds the logo.
 * Fail-closed: null for a missing file or a malformed shape. The sprite is
 * probed first so the features resolve their logo keys against the icons
 * that exist and the style only declares a sprite that is really there.
 */
export const loadShopping = async (
	sprite: { icons: ReadonlySet<string>; url: string | null } | null,
): Promise<ShoppingData | null> => {
	const json = await fetchJson(DATA.shopping);
	const parsed = shoppingIndex.safeParse(json);
	if (!parsed.success) return null;
	return {
		features: toShoppingFeatures(parsed.data, sprite?.icons ?? new Set()),
		spriteUrl: sprite?.url ?? null,
	};
};

const isCollection = (value: unknown): value is FeatureCollection =>
	typeof value === "object" &&
	value !== null &&
	(value as { type?: string }).type === "FeatureCollection" &&
	Array.isArray((value as { features?: unknown }).features);

const isString = (value: unknown): value is string =>
	typeof value === "string" && value.length > 0;

const isLngLat = (value: unknown): value is [number, number] =>
	Array.isArray(value) &&
	value.length >= 2 &&
	typeof value[0] === "number" &&
	Number.isFinite(value[0]) &&
	typeof value[1] === "number" &&
	Number.isFinite(value[1]) &&
	Math.abs(value[0]) <= 180 &&
	Math.abs(value[1]) <= 90;

/** Polygon-ish geometry with at least one ring that has a valid position. */
const isAreaGeometry = (geometry: unknown): boolean => {
	if (typeof geometry !== "object" || geometry === null) return false;
	const { type, coordinates } = geometry as {
		type?: string;
		coordinates?: unknown;
	};
	if (type === "Polygon")
		return (
			Array.isArray(coordinates) &&
			Array.isArray(coordinates[0]) &&
			coordinates[0].length >= 4 &&
			isLngLat(coordinates[0][0])
		);
	if (type === "MultiPolygon")
		return (
			Array.isArray(coordinates) &&
			Array.isArray(coordinates[0]) &&
			isAreaGeometry({ type: "Polygon", coordinates: coordinates[0] })
		);
	return false;
};

const isPointGeometry = (geometry: unknown): boolean =>
	typeof geometry === "object" &&
	geometry !== null &&
	(geometry as { type?: string }).type === "Point" &&
	isLngLat((geometry as { coordinates?: unknown }).coordinates);

/** Suburb polygons must carry the properties named in src/core/contracts.ts. */
const usableSuburbs = (value: unknown): value is FeatureCollection => {
	if (!isCollection(value)) return false;
	return value.features.every(
		(f) =>
			typeof f.properties?.suburbId === "string" &&
			typeof f.properties?.name === "string",
	);
};

/** Stations are Points named per B's stations.geojson contract. */
const usableStations = (value: unknown): value is FeatureCollection =>
	isCollection(value) &&
	value.features.every(
		(f) =>
			f.geometry?.type === "Point" &&
			typeof f.properties?.name === "string",
	);

/**
 * LgaProps (CONTRACTS §3.2): the full property set, on polygons, with
 * unique ids. Used for both lgas.geojson and the regional context file.
 */
const usableLgaCollection = (value: unknown): value is FeatureCollection => {
	if (!isCollection(value)) return false;
	const ids = new Set<string>();
	return value.features.every((f) => {
		const p = f.properties ?? {};
		const ok =
			isAreaGeometry(f.geometry) &&
			isString(p.lgaId) &&
			isString(p.lgaCode) &&
			isString(p.name) &&
			isString(p.officialName) &&
			isString(p.sourceName) &&
			isString(p.absCode) &&
			isString(p.pfi) &&
			(p.ufi === null || (typeof p.ufi === "number" && Number.isFinite(p.ufi)));
		if (!ok || ids.has(p.lgaId)) return false;
		ids.add(p.lgaId);
		return true;
	});
};

/**
 * Exactly one feature (CONTRACTS §3.3) with the derived-perimeter
 * properties; the literal id is A's contract with E's tests, so only its
 * presence and the count are checked here.
 */
const usableMetroBoundary = (value: unknown): value is FeatureCollection => {
	if (!isCollection(value) || value.features.length !== 1) return false;
	const [feature] = value.features;
	const p = feature.properties ?? {};
	return (
		isAreaGeometry(feature.geometry) &&
		isString(p.id) &&
		isString(p.label) &&
		isString(p.derivedFrom) &&
		typeof p.lgaCount === "number" &&
		Number.isFinite(p.lgaCount)
	);
};

const isGeometryStatus = (value: unknown): boolean =>
	value === "official_source" || value === "indicative_derived";

/** CentralCityContextProps (CONTRACTS §4.1): one or more named polygons. */
const usableCentralCity = (value: unknown): value is FeatureCollection => {
	if (!isCollection(value) || value.features.length === 0) return false;
	return value.features.every((f) => {
		const p = f.properties ?? {};
		return (
			isAreaGeometry(f.geometry) &&
			isString(p.contextId) &&
			isString(p.name) &&
			isString(p.sourceName) &&
			isString(p.publisher) &&
			isString(p.sourceUrl) &&
			isString(p.retrievedOn) &&
			isGeometryStatus(p.geometryStatus) &&
			(p.derivationMethod === undefined || isString(p.derivationMethod))
		);
	});
};

const isPlaceType = (value: unknown): boolean =>
	value === "metropolitan_activity_centre" || value === "central_city";

const isStatus = (value: unknown): boolean =>
	value === "existing" || value === "future";

/** StrategicCentreProps (CONTRACTS §4.2): named points with unique ids. */
const usableCentres = (value: unknown): value is FeatureCollection => {
	if (!isCollection(value)) return false;
	const ids = new Set<string>();
	return value.features.every((f) => {
		const p = f.properties ?? {};
		const ok =
			isPointGeometry(f.geometry) &&
			isString(p.centreId) &&
			isString(p.name) &&
			isPlaceType(p.placeType) &&
			isStatus(p.status) &&
			isString(p.source) &&
			isString(p.sourceUrl) &&
			isString(p.retrievedOn) &&
			isString(p.coordinateMethod);
		if (!ok || ids.has(p.centreId)) return false;
		ids.add(p.centreId);
		return true;
	});
};

const isPrecinctPlaceType = (value: unknown): boolean =>
	value === "local_area" ||
	value === "urban_renewal_area" ||
	value === "activity_centre" ||
	value === "other";

/** CentralPrecinctProps (CONTRACTS §4.3): named polygons or points. */
const usablePrecincts = (value: unknown): value is FeatureCollection => {
	if (!isCollection(value)) return false;
	const ids = new Set<string>();
	return value.features.every((f) => {
		const p = f.properties ?? {};
		const ok =
			(isAreaGeometry(f.geometry) || isPointGeometry(f.geometry)) &&
			isString(p.precinctId) &&
			isString(p.name) &&
			isPrecinctPlaceType(p.placeType) &&
			isString(p.designation) &&
			isString(p.source) &&
			isString(p.sourceUrl) &&
			isString(p.retrievedOn) &&
			isGeometryStatus(p.geometryStatus);
		if (!ok || ids.has(p.precinctId)) return false;
		ids.add(p.precinctId);
		return true;
	});
};

async function loadOr<T>(
	loader: () => Promise<T | null>,
	fallback: T,
): Promise<{ data: T; standIn: boolean }> {
	const loaded = await loader();
	return loaded === null
		? { data: fallback, standIn: true }
		: { data: loaded, standIn: false };
}

/**
 * Fetches one fail-closed dataset: the parsed JSON when it passes the shape
 * check, null for a missing file, a non-JSON answer or a malformed shape.
 * Never throws and never substitutes anything.
 */
async function loadValidated(
	url: string,
	usable: (value: unknown) => boolean,
): Promise<FeatureCollection | null> {
	const json = await fetchJson(url);
	return usable(json) ? (json as FeatureCollection) : null;
}

/** Phase 1 — the suburbs, the only dataset the opening view needs. */
export async function loadOpening(): Promise<OpeningData> {
	const suburbs = await loadOr(async () => {
		const json = await fetchJson(DATA.suburbs);
		return usableSuburbs(json) ? json : null;
	}, sampleSuburbs);
	return { suburbs: suburbs.data, standIn: suburbs.standIn };
}

const emptyCollection = (): FeatureCollection => ({
	type: "FeatureCollection",
	features: [],
});

/**
 * Phase 2 — the overview hierarchy, fetched in parallel: small files that
 * together make the opening view legible (council labels, perimeter, CBD
 * callout, centre markers). Each is validated independently, so one bad
 * file omits only its own layers.
 */
export async function loadHierarchy(): Promise<HierarchyData> {
	const [lgas, metroBoundary, centralCity, strategicCentres, centralPrecincts] =
		await Promise.all([
			loadValidated(DATA.lgas, usableLgaCollection),
			loadValidated(DATA.metroBoundary, usableMetroBoundary),
			loadValidated(DATA.centralCityContext, usableCentralCity),
			loadValidated(DATA.strategicCentres, usableCentres),
			loadValidated(DATA.centralPrecincts, usablePrecincts),
		]);
	return {
		lgas,
		metroBoundary,
		centralCity,
		strategicCentres,
		centralPrecincts,
	};
}

/**
 * Phase 3 — the scenery, fetched in parallel with each other: by the time
 * this runs the opening and hierarchy fetches are done, so there is no pipe
 * left to protect, and sequential awaits would leave ~1 s idle gaps between
 * datasets. The regional context (the fade's canvas) and the detail tile
 * set's metadata have no stand-in; the transit line files load later, from
 * the zoom watcher (src/map/TransitLoader.tsx), not here.
 */
export async function loadDetail(): Promise<DetailData> {
	const [regionalContext, water, parks, detailTiles, stations] =
		await Promise.all([
			loadValidated(DATA.regionalContextLgas, usableLgaCollection),
			loadOr(async () => {
				const json = await fetchJson(DATA.water);
				return isCollection(json) ? json : null;
			}, sampleWater),
			loadOr(async () => {
				const json = await fetchJson(DATA.parks);
				return isCollection(json) ? json : null;
			}, sampleParks),
			loadDetailTiles(),
			loadOr(async () => {
				const json = await fetchJson(DATA.stations);
				return usableStations(json) ? json : null;
			}, emptyCollection()),
		]);

	return {
		regionalContext,
		water: water.data,
		parks: parks.data,
		detailTiles,
		stations: stations.data,
		standIn: {
			water: water.standIn,
			parks: parks.standIn,
			stations: stations.standIn,
		},
	};
}

/**
 * The whole bundle in one await (tests, and any consumer that wants
 * everything at once). The map itself opens on `loadOpening()` instead and
 * streams the other phases in behind.
 */
export async function loadMapData(): Promise<MapData> {
	const [opening, hierarchy, detail] = await Promise.all([
		loadOpening(),
		loadHierarchy(),
		loadDetail(),
	]);
	return {
		...hierarchy,
		suburbs: opening.suburbs,
		regionalContext: detail.regionalContext,
		water: detail.water,
		parks: detail.parks,
		detailTiles: detail.detailTiles,
		stations: detail.stations,
		shopping: null,
		standIn: {
			suburbs: opening.standIn,
			...detail.standIn,
		},
	};
}

/**
 * The opening view paints from the suburb boundaries alone (REQUEST C-2):
 * `loadOpening()` resolves on the suburbs, `loadHierarchy()` and
 * `loadDetail()` stream the rest in behind, and the shared core loader makes
 * any re-read a cache hit — nothing is downloaded twice.
 */
