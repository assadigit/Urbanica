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
 *     suburbs have landed: regional context (the fade's canvas), water, parks
 *     and the metadata of the map-detail tiles (CONTRACTS-DETAIL §10). The
 *     tiles themselves are requested by MapLibre through the urbanica-tiles
 *     protocol only where the camera shows them (zoom ≥ 14, inside the set's
 *     bounds) — the opening view fetches none.
 *  4. Transit lines (CONTRACTS-DETAIL §10) are lazy: `loadTransitLines(mode)`
 *     fetches a mode's line file the first time the camera reaches its zoom
 *     (`TRANSIT_MIN_ZOOM`); the bus file only while the legend switch is on.
 *     src/layers/transit/Loader.tsx watches the camera; nothing here runs on
 *     the opening view.
 *
 *  Everything after phase 1 applies through a diffed setStyle (react-map-gl
 *  maps a changed mapStyle prop onto map.setStyle with diff:true).
 *
 * Real files under public/data are tried first (paths come from
 * src/core/contracts.ts `DATA`). The suburbs, water and parks keep their
 * stand-in samples (src/map/sample.ts). The six geographic/context datasets of the
 * geographic-integrity contract (CONTRACTS §1) are FAIL-CLOSED: a missing or
 * malformed file simply omits its layers — no stand-in exists and the app
 * never renders fabricated councils, perimeters, CBD outlines or centres.
 */
import type { FeatureCollection } from "geojson";
import type { DetailTiles, TransitMode } from "../core/contracts";
import { DATA } from "../core/contracts";
import { fetchDataJson as fetchJson } from "../core/loader";
import { sampleParks, sampleSuburbs, sampleWater } from "./sample";

/**
 * The map-detail tiles (orchestrator/CONTRACTS-DETAIL.md §1, §9, §10). The
 * source is `{type: "vector", tiles: [template], minzoom: 14, maxzoom: 15,
 * bounds}`; `bounds` stays on it so MapLibre never asks for a tile outside
 * the set — the SPA fallback would answer with 200 HTML (the protocol turns
 * such an answer into an empty tile anyway, src/map/protocol.ts).
 */
export const DETAIL_TILE_TEMPLATE = "urbanica-tiles://detail/{z}/{x}/{y}.pbf";
/** The zooms the set carries (§1): zoom 16 overzooms the zoom-15 tiles. */
export const DETAIL_MIN_ZOOM = 14;
export const DETAIL_MAX_ZOOM = 15;
/** The source layers the contract's tiles carry (§2), as detail.json lists them. */
export const DETAIL_TILE_LAYERS = [
	"water",
	"parks",
	"waterway",
	"roads",
	"rail",
	"stops",
	"landmarks",
	"shopping",
	"services",
	"facilities",
] as const;
export type DetailTileLayer = (typeof DETAIL_TILE_LAYERS)[number];

/**
 * When each transit line file is fetched (CONTRACTS-DETAIL §6, §10): the
 * first time the camera reaches the zoom, inclusive. The opening view
 * (zoom ≈ 9.6) reaches none of them. Buses also need the legend switch on.
 */
export const TRANSIT_MIN_ZOOM = { train: 11, tram: 12.5, bus: 14.5 } as const;
export const TRANSIT_MODES: readonly TransitMode[] = ["train", "tram", "bus"];
/** The line files, loaded lazily; null until loaded (or when the file is unusable). */
export type TransitData = Record<TransitMode, FeatureCollection | null>;
export const emptyTransit = (): TransitData => ({ train: null, tram: null, bus: null });

/**
 * The modes whose line file is due at this zoom and has not been requested
 * yet — the lazy-loading rule in one pure function. `requested` carries the
 * modes already asked for (loaded or failed), so a missing file is not
 * re-requested on every camera move.
 */
export function transitDue(
	zoom: number,
	busRoutes: boolean,
	requested: ReadonlySet<TransitMode>,
): TransitMode[] {
	const due: TransitMode[] = [];
	// a camera asked to land on a threshold can arrive a hair below it
	// (14.4999999 for 14.5); the bounds are inclusive, so allow that
	const ZOOM_EPSILON = 1e-6;
	for (const mode of TRANSIT_MODES) {
		if (requested.has(mode)) continue;
		if (zoom + ZOOM_EPSILON < TRANSIT_MIN_ZOOM[mode]) continue;
		if (mode === "bus" && !busRoutes) continue;
		due.push(mode);
	}
	return due;
}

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
	/** the map-detail tiles (CONTRACTS-DETAIL §10); null until detail.json arrives, or for good when it is missing or malformed */
	detailTiles: DetailTiles | null;
	/** the transit line files, loaded lazily by zoom (see `TRANSIT_MIN_ZOOM`) */
	transit: TransitData;
	/** true when the real file for a dataset is absent or unusable */
	standIn: {
		suburbs: boolean;
		water: boolean;
		parks: boolean;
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
	/** null when detail.json is missing or malformed: no source, no detail layers */
	detailTiles: DetailTiles | null;
	standIn: {
		water: boolean;
		parks: boolean;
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
 * Phase 3 — the scenery and the detail-tile metadata, fetched in parallel:
 * by the time this runs the opening and hierarchy fetches are done, so
 * there is no pipe left to protect, and sequential awaits would leave ~1 s
 * idle gaps between datasets. The regional context (the fade's canvas) has
 * no stand-in. No tile and no transit file is fetched here (CONTRACTS-DETAIL
 * §10): MapLibre asks for tiles through the protocol once the camera needs
 * them, and the transit files wait for their zoom.
 */
export async function loadDetail(): Promise<DetailData> {
	const [regionalContext, water, parks, detailTiles] = await Promise.all([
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
	]);

	return {
		regionalContext,
		water: water.data,
		parks: parks.data,
		detailTiles,
		standIn: {
			water: water.standIn,
			parks: parks.standIn,
		},
	};
}

/** Shape of public/data/detail.json (CONTRACTS-DETAIL §1.1) as the map reads it. */
type DetailMeta = {
	bounds: [number, number, number, number];
	minzoom: number;
	maxzoom: number;
	layers: string[];
};

const isBounds = (value: unknown): value is [number, number, number, number] => {
	if (!Array.isArray(value) || value.length !== 4) return false;
	const [west, south, east, north] = value as unknown[];
	if (![west, south, east, north].every((n) => typeof n === "number" && Number.isFinite(n)))
		return false;
	const [w, s, e, n] = value as number[];
	// [west, south, east, north] must actually span something, on Earth
	return w < e && s < n && w >= -180 && e <= 180 && s >= -90 && n <= 90;
};

/**
 * detail.json is usable when its bounds span something, its zooms are the
 * contract's (14 and 15 — the browser draws from those thresholds and
 * overzooms beyond 15) and its layer list names only layers the contract's
 * tiles carry. Anything else is malformed → null → no source and no layers.
 */
export const usableDetailMeta = (value: unknown): value is DetailMeta => {
	if (typeof value !== "object" || value === null) return false;
	const meta = value as Record<string, unknown>;
	if (!isBounds(meta.bounds)) return false;
	if (meta.minzoom !== DETAIL_MIN_ZOOM || meta.maxzoom !== DETAIL_MAX_ZOOM)
		return false;
	const layers = meta.layers;
	if (!Array.isArray(layers) || layers.length === 0) return false;
	const known = DETAIL_TILE_LAYERS as readonly string[];
	return (
		layers.every((layer) => typeof layer === "string" && known.includes(layer)) &&
		new Set(layers).size === layers.length
	);
};

/**
 * The detail tiles: metadata validated, shaped for the source. The
 * template goes through the urbanica-tiles protocol (src/map/protocol.ts).
 * Missing or malformed → null, and the map draws no detail set.
 */
async function loadDetailTiles(): Promise<DetailTiles | null> {
	const json = await fetchJson(DATA.detailMeta);
	if (!usableDetailMeta(json)) return null;
	return {
		template: DETAIL_TILE_TEMPLATE,
		bounds: json.bounds,
		minzoom: json.minzoom,
		maxzoom: json.maxzoom,
		layers: [...json.layers],
	};
}

const TRANSIT_OPERATORS: Record<TransitMode, readonly string[]> = {
	train: ["metro", "vline"],
	tram: ["ptv"],
	bus: ["ptv"],
};

/** One mode's line file (CONTRACTS-DETAIL §3.2): MultiLineStrings with the contract's properties, on this mode. */
const usableTransit = (value: unknown, mode: TransitMode): value is FeatureCollection => {
	if (!isCollection(value) || value.features.length === 0) return false;
	return value.features.every((feature) => {
		const p = feature.properties ?? {};
		return (
			feature.geometry?.type === "MultiLineString" &&
			p.mode === mode &&
			isString(p.id) &&
			isString(p.name) &&
			TRANSIT_OPERATORS[mode].includes(p.operator as string) &&
			Array.isArray(p.routes) &&
			p.routes.every((route) => typeof route === "string")
		);
	});
};

/**
 * Lazy transit loading (CONTRACTS-DETAIL §10): one mode's line file, or
 * null when it is missing or malformed. Called by
 * src/layers/transit/Loader.tsx the first time the camera reaches the
 * mode's zoom; the shared core loader makes a repeat call a cache hit.
 */
export async function loadTransitLines(mode: TransitMode): Promise<FeatureCollection | null> {
	const json = await fetchJson(`${DATA.transit}/${mode}-lines.geojson`);
	return usableTransit(json, mode) ? json : null;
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
		// never fetched here: the map loads them by zoom (see transitDue)
		transit: emptyTransit(),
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
