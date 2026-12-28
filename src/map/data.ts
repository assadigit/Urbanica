/**
 * Loads map datasets. Real files under public/data are tried first (paths
 * come from src/core/contracts.ts `DATA`, produced by Agent B); when a file
 * is missing or malformed we fall back to the small stand-ins in src/map
 * so the map keeps working while B's pipeline is under construction.
 */
import type { FeatureCollection } from "geojson";
import { DATA } from "../core/contracts";
import { fetchDataJson as fetchJson } from "../core/loader";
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

export type MapData = {
        suburbs: FeatureCollection;
        water: FeatureCollection;
        parks: FeatureCollection;
        /** GeoJSON streets (sample stand-in, or a real file); null when tiles are used */
        streets: FeatureCollection | null;
        /** B's vector street tiles; null until they land under /data/streets */
        streetTiles: StreetTiles | null;
        /** true when the real file for a dataset is absent or unusable */
        standIn: {
                suburbs: boolean;
                water: boolean;
                parks: boolean;
                streets: boolean;
        };
};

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
 * and inside the blob-URL worker (src/map/worker.ts) a relative URL has
 * nothing to resolve against — `new Request("/data/…")` throws
 * "Failed to parse URL". Derived from the current origin at load time,
 * so dev, workers.dev and any future host all work unchanged.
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

/** Suburb polygons must carry the properties named in src/core/contracts.ts. */
const usableSuburbs = (value: unknown): value is FeatureCollection => {
        if (!isCollection(value)) return false;
        return value.features.every(
                (f) =>
                        typeof f.properties?.suburbId === "string" &&
                        typeof f.properties?.name === "string",
        );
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
                                        streetsJson.minzoom ?? DEFAULT_STREET_TILE_MINZOOM,
                                maxzoom:
                                        streetsJson.maxzoom ?? DEFAULT_STREET_TILE_MAXZOOM,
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

export async function loadMapData(): Promise<MapData> {
        const [suburbs, water, parks, streets] = await Promise.all([
                loadOr(async () => {
                        const json = await fetchJson(DATA.suburbs);
                        return usableSuburbs(json) ? json : null;
                }, sampleSuburbs),
                loadOr(async () => {
                        const json = await fetchJson(DATA.water);
                        return isCollection(json) ? json : null;
                }, sampleWater),
                loadOr(async () => {
                        const json = await fetchJson(DATA.parks);
                        return isCollection(json) ? json : null;
                }, sampleParks),
                loadStreets(),
        ]);

        return {
                suburbs: suburbs.data,
                water: water.data,
                parks: parks.data,
                streets: streets.streets,
                streetTiles: streets.streetTiles,
                standIn: {
                        suburbs: suburbs.standIn,
                        water: water.standIn,
                        parks: parks.standIn,
                        streets: streets.standIn,
                },
        };
}

/**
 * The opening view paints from the suburb boundaries alone (REQUEST C-2):
 * water, parks and streets stream in via loadMapData afterwards. The
 * shared core loader makes the follow-up's suburbs fetch a cache hit, so
 * nothing is downloaded twice.
 */
export async function loadOpeningData(): Promise<MapData> {
        const suburbs = await loadOr(async () => {
                const json = await fetchJson(DATA.suburbs);
                return usableSuburbs(json) ? json : null;
        }, sampleSuburbs);
        return {
                suburbs: suburbs.data,
                water: sampleWater,
                parks: sampleParks,
                streets: sampleStreets,
                streetTiles: null,
                standIn: {
                        suburbs: suburbs.standIn,
                        water: true,
                        parks: true,
                        streets: true,
                },
        };
}
