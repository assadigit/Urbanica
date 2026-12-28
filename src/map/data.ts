/**
 * Loads map datasets. Real files under public/data are tried first (paths
 * come from src/core/contracts.ts `DATA`, produced by Agent B); when a file
 * is missing or malformed we fall back to the small stand-ins in src/map
 * so the map keeps working while B's pipeline is under construction.
 */
import type { FeatureCollection } from "geojson";
import { DATA } from "../core/contracts";
import {
	sampleParks,
	sampleStreets,
	sampleSuburbs,
	sampleWater,
} from "./sample";

export type MapData = {
	suburbs: FeatureCollection;
	water: FeatureCollection;
	parks: FeatureCollection;
	streets: FeatureCollection;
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

async function fetchJson(url: string): Promise<unknown | null> {
	try {
		const response = await fetch(url);
		if (!response.ok) return null;
		return (await response.json()) as unknown;
	} catch {
		// a missing file or offline dev server is not fatal; caller falls back
		return null;
	}
}

async function loadOr<T>(
	loader: () => Promise<T | null>,
	fallback: T,
): Promise<{ data: T; standIn: boolean }> {
	const loaded = await loader();
	return loaded === null
		? { data: fallback, standIn: true }
		: { data: loaded, standIn: false };
}

export async function loadMapData(): Promise<MapData> {
	const suburbs = await loadOr(async () => {
		const json = await fetchJson(DATA.suburbs);
		return usableSuburbs(json) ? json : null;
	}, sampleSuburbs);

	const water = await loadOr(async () => {
		const json = await fetchJson(DATA.water);
		return isCollection(json) ? json : null;
	}, sampleWater);

	const parks = await loadOr(async () => {
		const json = await fetchJson(DATA.parks);
		return isCollection(json) ? json : null;
	}, sampleParks);

	const streets = await loadOr(async () => {
		for (const file of streetFiles) {
			const json = await fetchJson(`${DATA.streets}/${file}`);
			if (isCollection(json)) return json;
		}
		return null;
	}, sampleStreets);

	return {
		suburbs: suburbs.data,
		water: water.data,
		parks: parks.data,
		streets: streets.data,
		standIn: {
			suburbs: suburbs.standIn,
			water: water.standIn,
			parks: parks.standIn,
			streets: streets.standIn,
		},
	};
}
