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
 *     street tiles and stations.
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
 */
import type { Feature, FeatureCollection, Point } from "geojson";
import { DATA, detailTilesMeta, shoppingIndex } from "../core/contracts";
import { fetchDataJson as fetchJson } from "../core/loader";
import { DETAIL_TILE_TEMPLATE } from "../layers/detail";
import {
	toShoppingFeatures,
	type ShoppingFeatureProps,
} from "../layers/shopping";
import {
	sampleParks,
	sampleStreets,
	sampleSuburbs,
	sampleWater,
} from "./sample";

/**
 * Street detail as Mapbox Vector Tiles in CBD/Southbank (Agent B's
 * pipeline). `bounds` comes from B's metadata.json and must stay on the
 * source so MapLibre never requests tiles outside the CBD box — the SPA
 * fallback would answer those with 200 HTML.
 */
export type StreetTiles = {
	/** URL template relative to the site root, e.g. /data/streets/{z}/{x}/{y}.pbf */
	template: string;
	/** the source layer the street lines live on */
	sourceLayer: string;
	/** [west, south, east, north] */
	bounds: [number, number, number, number];
	minzoom: number;
	maxzoom: number;
};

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
	/** GeoJSON streets (sample stand-in, or a real file); null when tiles are used */
	streets: FeatureCollection | null;
	/** B's vector street tiles; null until they land under /data/streets */
	streetTiles: StreetTiles | null;
	/** CBD+Southbank railway stations (B's stations.geojson); null until loaded */
	stations: FeatureCollection | null;
	/** the map-detail tile set (detail.json); null until it arrives intact */
	detailTiles: DetailTiles | null;
	/** the transit line files, loaded lazily per mode (null until each lands) */
	transit: TransitData;
	/** the shopping source (index + sprite), loaded lazily; null until due */
	shopping: ShoppingData | null;
	/** true when the real file for a dataset is absent or unusable */
	standIn: {
		suburbs: boolean;
		water: boolean;
		parks: boolean;
		streets: boolean;
		stations: boolean;
	};
};

/** The empty transit state the map opens with. */
export const emptyTransit = (): TransitData => ({
	train: null,
	tram: null,
	bus: null,
});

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
	streets: FeatureCollection | null;
	streetTiles: StreetTiles | null;
	stations: FeatureCollection;
	/** the map-detail tile set (detail.json); null until it arrives intact */
	detailTiles: DetailTiles | null;
	standIn: {
		water: boolean;
		parks: boolean;
		streets: boolean;
		stations: boolean;
	};
};

/* ---- the map-detail round (CONTRACTS-DETAIL) ---------------------------- */

/**
 * The detail tile set as the style needs it, read from `public/data/detail.json`
 * (CONTRACTS-DETAIL §1, the `detailTilesMeta` schema in src/core/contracts.ts).
 * Null until the file arrives and parses: the whole detail layer stack is
 * fail-closed, exactly like the geographic datasets.
 */
export type DetailTiles = {
	/** the tiles URL of the urbanica-tiles protocol (§4) */
	template: string;
	/** the bounds of the set, so no tile is asked for outside it (§4) */
	bounds: [number, number, number, number];
	minzoom: number;
	maxzoom: number;
	/** the tile layers the set carries (`roads`, `pois`, …) */
	layers: string[];
};

export type TransitMode = "train" | "tram" | "bus";

/**
 * The transit line files, one dataset per mode, each loaded lazily by
 * src/layers/detail/Loader.tsx the first time the camera needs it (§9: the
 * transit files load only while the transit overlay is on, the bus file
 * only while the bus sub-toggle is on).
 */
export type TransitData = {
	train: FeatureCollection | null;
	tram: FeatureCollection | null;
	bus: FeatureCollection | null;
};

/** The lazy-loaded shopping source: the index's points and the sprite URL. */
export type ShoppingData = {
	features: Feature<Point, ShoppingFeatureProps>[];
	/** the sprite base URL when the shopping sprite probed good, else null */
	spriteUrl: string | null;
};

/** Every transit mode's file path (CONTRACTS-DETAIL §3). */
const TRANSIT_URL: Record<TransitMode, string> = {
	train: DATA.transitTrain,
	tram: DATA.transitTram,
	bus: DATA.transitBus,
};

/** A transit line feature per contract §3: id, name, colour (+ operator on trains). */
const usableTransitFeature = (
	mode: TransitMode,
	feature: Feature,
): boolean => {
	const p = feature.properties ?? {};
	if (typeof p.name !== "string" || p.name === "") return false;
	if (typeof p.colour !== "string" || p.colour === "") return false;
	if (typeof p.id !== "string" && typeof p.id !== "number") return false;
	if (mode === "train" && p.operator !== "Metro" && p.operator !== "V/Line")
		return false;
	return true;
};

/**
 * One mode's line file, fail-closed: null for a missing file, a non-JSON
 * answer or a malformed shape. Never substitutes anything.
 */
export async function loadTransitMode(
	mode: TransitMode,
): Promise<FeatureCollection | null> {
	const json = await fetchJson(TRANSIT_URL[mode]);
	if (!isCollection(json)) return null;
	return json.features.every((f) => usableTransitFeature(mode, f as Feature))
		? json
		: null;
}

/** A sprite JSON the style can declare: every icon entry fully numeric. */
const usableSprite = (value: unknown): value is Record<string, unknown> => {
	if (typeof value !== "object" || value === null || Array.isArray(value))
		return false;
	return Object.values(value).every(
		(entry) =>
			typeof entry === "object" &&
			entry !== null &&
			["x", "y", "width", "height"].every(
				(k) =>
					typeof (entry as Record<string, unknown>)[k] === "number",
			),
	);
};

/**
 * The shopping sprite, probed once: its icon keys (the chain slugs) when the
 * sprite JSON exists and parses, else null — a null probe keeps the style
 * sprite-less so MapLibre never logs a sprite 404 (the stub sprite ships
 * with the fixture; Agent A's build publishes the real one).
 */
export async function loadShoppingSprite(): Promise<{
	icons: ReadonlySet<string>;
	url: string | null;
} | null> {
	const json = await fetchJson(`${DATA.shoppingSprite}.json`);
	if (!usableSprite(json)) return null;
	// absolute so the style's sprite never depends on how the style object
	// reached MapLibre (the URL is built where a window exists; the node
	// tests keep the root-relative path and never declare the sprite)
	const url =
		typeof window === "undefined"
			? `${DATA.shoppingSprite}`
			: `${new URL(window.location.href).origin}${DATA.shoppingSprite}`;
	return { icons: new Set(Object.keys(json)), url };
}

/**
 * The detail tile set's metadata (detail.json), fail-closed: null for a
 * missing file, the SPA fallback's HTML answer or a malformed shape. The
 * detail source costs nothing below zoom 14 (MapLibre requests no tile
 * below the source's minzoom), so phase 3 may add it unconditionally.
 */
export async function loadDetailTiles(): Promise<DetailTiles | null> {
	const json = await fetchJson(DATA.detailJson);
	const parsed = detailTilesMeta.safeParse(json);
	if (!parsed.success) return null;
	return {
		template: DETAIL_TILE_TEMPLATE,
		bounds: [...parsed.data.bounds] as [number, number, number, number],
		minzoom: parsed.data.minzoom,
		maxzoom: parsed.data.maxzoom,
		layers: [...parsed.data.layers],
	};
}

/**
 * The shopping index as the `shopping` source's features, with each store's
 * §2 class and the sprite key of its chain when the sprite holds the logo.
 * Fail-closed: null for a missing file or a malformed shape. The sprite is
 * probed first (loadShoppingSprite) so the features and the style are built
 * against the icons that actually exist.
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

/**
 * How far below its draw threshold a transit mode (or shopping) starts
 * loading, so the lines are in place when the layer first draws.
 */
export const LAZY_LOAD_TOLERANCE = 0.5;

/**
 * The transit modes whose files are due: the camera is within the tolerance
 * of the mode's draw zoom and the mode's overlay group is on (§9: transit
 * for train and tram, bus for the bus sub-toggle as well). `requested`
 * holds the modes already asked for (each file is fetched once per page).
 */
export const transitDue = (
	zoom: number,
	overlays: { transit: boolean; bus: boolean },
	requested: ReadonlySet<TransitMode>,
): TransitMode[] => {
	const due: TransitMode[] = [];
	const at = (threshold: number): boolean =>
		zoom >= threshold - LAZY_LOAD_TOLERANCE;
	if (overlays.transit && at(11.0) && !requested.has("train")) due.push("train");
	if (overlays.transit && at(12.5) && !requested.has("tram")) due.push("tram");
	if (overlays.transit && overlays.bus && at(14.5) && !requested.has("bus"))
		due.push("bus");
	return due;
};

/** Whether the shopping index is due (the shopping overlay is on). */
export const shoppingDue = (
	zoom: number,
	overlays: { shopping: boolean },
	requested: boolean,
): boolean =>
	overlays.shopping &&
	!requested &&
	zoom >= 14.6 - LAZY_LOAD_TOLERANCE;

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

/** Candidate file names inside the /data/streets directory (owned by B). */
const streetFiles = ["streets.geojson", "index.geojson"];

/** Shape of B's public/data/streets/metadata.json. */
type StreetsMetadata = {
	layer: string;
	bounds: [number, number, number, number];
	minzoom?: number;
	maxzoom?: number;
};

const usableStreetsMetadata = (value: unknown): value is StreetsMetadata => {
	if (typeof value !== "object" || value === null) return false;
	const metadata = value as Record<string, unknown>;
	if (typeof metadata.layer !== "string" || metadata.layer === "")
		return false;
	const bounds = metadata.bounds;
	if (
		!Array.isArray(bounds) ||
		bounds.length !== 4 ||
		!bounds.every(
			(n) => typeof n === "number" && Number.isFinite(n),
		)
	)
		return false;
	// [west, south, east, north] must actually span something
	if (bounds[0] >= bounds[2] || bounds[1] >= bounds[3]) return false;
	if (
		(metadata.minzoom !== undefined &&
			typeof metadata.minzoom !== "number") ||
		(metadata.maxzoom !== undefined &&
			typeof metadata.maxzoom !== "number")
	)
		return false;
	return true;
};

const DEFAULT_STREET_TILE_MINZOOM = 13;
const DEFAULT_STREET_TILE_MAXZOOM = 16;

/**
 * Tile URLs must be absolute: MapLibre v6 fetches tiles from its worker,
 * and inside the worker (an asset-URL or blob-URL worker, see
 * src/map/worker.ts) a relative URL has nothing to resolve against —
 * `new Request("/data/…")` throws "Failed to parse URL". Derived from
 * the current origin at load time, so dev, workers.dev and any future
 * host all work unchanged.
 */
const streetTileTemplate = (): string => {
	const path = `${DATA.streets}/{z}/{x}/{y}.pbf`;
	if (typeof window === "undefined") return path;
	// only the origin is resolved — {z}/{x}/{y} must stay literal
	// braces for MapLibre's substitution (new URL would escape them)
	return `${new URL(window.location.href).origin}${path}`;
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
 * datasets. The regional context (the fade's canvas) has no stand-in.
 */
export async function loadDetail(): Promise<DetailData> {
	const [regionalContext, water, parks, streets, stations, detailTiles] =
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
			loadStreets(),
			loadOr(async () => {
				const json = await fetchJson(DATA.stations);
				return usableStations(json) ? json : null;
			}, emptyCollection()),
			// the detail tile set: the source costs nothing below zoom 14
			loadDetailTiles(),
		]);

	return {
		regionalContext,
		water: water.data,
		parks: parks.data,
		streets: streets.streets,
		streetTiles: streets.streetTiles,
		stations: stations.data,
		detailTiles,
		standIn: {
			water: water.standIn,
			parks: parks.standIn,
			streets: streets.standIn,
			stations: stations.standIn,
		},
	};
}

/**
 * Street detail: B's vector tiles win, a plain GeoJSON file is a legacy
 * fallback, and the sample is the stand-in of last resort.
 */
async function loadStreets(): Promise<{
	streets: FeatureCollection | null;
	streetTiles: StreetTiles | null;
	standIn: boolean;
}> {
	const streetsJson = await fetchJson(`${DATA.streets}/metadata.json`);
	if (usableStreetsMetadata(streetsJson)) {
		return {
			streets: null,
			streetTiles: {
				template: streetTileTemplate(),
				sourceLayer: streetsJson.layer,
				bounds: streetsJson.bounds,
				minzoom:
					streetsJson.minzoom ??
					DEFAULT_STREET_TILE_MINZOOM,
				maxzoom:
					streetsJson.maxzoom ??
					DEFAULT_STREET_TILE_MAXZOOM,
			},
			standIn: false,
		};
	}
	for (const file of streetFiles) {
		const json = await fetchJson(`${DATA.streets}/${file}`);
		if (isCollection(json))
			return { streets: json, streetTiles: null, standIn: false };
	}
	return { streets: sampleStreets, streetTiles: null, standIn: true };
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
		streets: detail.streets,
		streetTiles: detail.streetTiles,
		stations: detail.stations,
		detailTiles: detail.detailTiles,
		transit: emptyTransit(),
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
