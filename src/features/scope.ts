import { useEffect, useState } from "react";
import {
	DATA,
	type CentralCityContextProps,
	type LgaProps,
	type StrategicCentreProps,
} from "../core/contracts";
import { fetchDataJson } from "../core/loader";

/**
 * Scope data for the shell (Agent C, orchestrator/CONTRACTS.md §6): the
 * council index, the key-centres list, the central-city overlay entries
 * and the build date. Every file is read through the shared core loader
 * (`fetchDataJson`), so the map's copy of the same file is never a second
 * download (§1). Files that are missing or malformed resolve to an empty
 * list — the interface then hides what it cannot show and never renders
 * a fabricated council, centre or overlay (fail-closed, §1).
 */

/** What the council list needs from one LGA feature (LgaProps §3.2). */
export type CouncilEntry = Pick<LgaProps, "lgaId" | "name" | "officialName">;
/** What the key-centres list needs from one point feature (§4.2). */
export type KeyCentre = Pick<StrategicCentreProps, "centreId" | "name" | "status" | "placeType">;
/** What the legend's central-city entry needs (§4.1). */
export type CentralCityEntry = Pick<CentralCityContextProps, "name" | "geometryStatus">;

/** The metropolitan grouping this guide covers (spec §2.1). */
export const METRO_LGA_COUNT = 31;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

/** `properties` of every well-formed feature in a GeoJSON collection, else []. */
function featureProperties(raw: unknown): Record<string, unknown>[] {
	if (!isRecord(raw) || !Array.isArray(raw.features)) return [];
	const out: Record<string, unknown>[] = [];
	for (const feature of raw.features) {
		if (isRecord(feature) && isRecord(feature.properties)) out.push(feature.properties);
	}
	return out;
}

function string(value: unknown): string | undefined {
	return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

let councilsCache: CouncilEntry[] | null = null;
let councilsInFlight: Promise<CouncilEntry[]> | null = null;

/**
 * The council index from `/data/lgas.geojson`, sorted by display name.
 * Resolves to [] when the file is absent or malformed; concurrent callers
 * share one load.
 */
export async function loadCouncilIndex(): Promise<CouncilEntry[]> {
	if (councilsCache) return councilsCache;
	if (councilsInFlight) return councilsInFlight;
	councilsInFlight = (async () => {
		const list: CouncilEntry[] = [];
		for (const props of featureProperties(await fetchDataJson(DATA.lgas))) {
			const lgaId = string(props.lgaId);
			const name = string(props.name);
			if (lgaId === undefined || name === undefined) continue;
			list.push({ lgaId, name, officialName: string(props.officialName) ?? name });
		}
		list.sort((a, b) => a.name.localeCompare(b.name));
		councilsCache = list;
		return list;
	})();
	return councilsInFlight;
}

/** Test hook: drop the cached index between isolated cases. */
export function __resetCouncilIndexForTests(): void {
	councilsCache = null;
	councilsInFlight = null;
}

/** Councils whose name or official name starts with the query, then those containing it. */
export function filterCouncils(list: CouncilEntry[], query: string): CouncilEntry[] {
	const needle = query.trim().toLowerCase();
	if (!needle) return list;
	const starts: CouncilEntry[] = [];
	const contains: CouncilEntry[] = [];
	for (const council of list) {
		const name = council.name.toLowerCase();
		const official = council.officialName.toLowerCase();
		if (name.startsWith(needle) || official.startsWith(needle)) starts.push(council);
		else if (name.includes(needle) || official.includes(needle)) contains.push(council);
	}
	return [...starts, ...contains];
}

let centresCache: KeyCentre[] | null = null;
let centresInFlight: Promise<KeyCentre[]> | null = null;

/**
 * Strategic centres from `/data/strategic-centres.geojson`, sorted by
 * name. Features with an unknown status are skipped (the list marks
 * existing and future centres by text, so the status must be known).
 * Resolves to [] when the file is absent or malformed.
 */
export async function loadKeyCentres(): Promise<KeyCentre[]> {
	if (centresCache) return centresCache;
	if (centresInFlight) return centresInFlight;
	centresInFlight = (async () => {
		const list: KeyCentre[] = [];
		for (const props of featureProperties(await fetchDataJson(DATA.strategicCentres))) {
			const centreId = string(props.centreId);
			const name = string(props.name);
			const status = props.status;
			if (centreId === undefined || name === undefined) continue;
			if (status !== "existing" && status !== "future") continue;
			const placeType = props.placeType === "central_city" ? "central_city" : "metropolitan_activity_centre";
			list.push({ centreId, name, status, placeType });
		}
		list.sort((a, b) => a.name.localeCompare(b.name));
		centresCache = list;
		return list;
	})();
	return centresInFlight;
}

/** Test hook: drop the cached list between isolated cases. */
export function __resetKeyCentresForTests(): void {
	centresCache = null;
	centresInFlight = null;
}

export const hasExistingCentre = (centres: KeyCentre[]): boolean => centres.some((c) => c.status === "existing");
export const hasFutureCentre = (centres: KeyCentre[]): boolean => centres.some((c) => c.status === "future");
/** The central-city strategic centre, when the list holds one (§4.2 `placeType: "central_city"`). */
export const centralCityAnchor = (centres: KeyCentre[]): KeyCentre | undefined => centres.find((c) => c.placeType === "central_city");

let centralCityCache: CentralCityEntry[] | null = null;
let centralCityInFlight: Promise<CentralCityEntry[]> | null = null;

/**
 * The central-city overlay entries from
 * `/data/central-city-context.geojson` (usually one). An entry whose
 * `geometryStatus` is not one of the two contract values is skipped: the
 * legend must say official or indicative, never guess.
 */
export async function loadCentralCityContext(): Promise<CentralCityEntry[]> {
	if (centralCityCache) return centralCityCache;
	if (centralCityInFlight) return centralCityInFlight;
	centralCityInFlight = (async () => {
		const list: CentralCityEntry[] = [];
		for (const props of featureProperties(await fetchDataJson(DATA.centralCityContext))) {
			const name = string(props.name);
			const status = props.geometryStatus;
			if (name === undefined) continue;
			if (status !== "official_source" && status !== "indicative_derived") continue;
			list.push({ name, geometryStatus: status });
		}
		centralCityCache = list;
		return list;
	})();
	return centralCityInFlight;
}

/** Test hook: drop the cached entries between isolated cases. */
export function __resetCentralCityForTests(): void {
	centralCityCache = null;
	centralCityInFlight = null;
}

/** ISO 8601 → "29 December 2026" in UTC (the build's own clock), or null. */
export function formatUtcDate(iso: unknown): string | null {
	if (typeof iso !== "string") return null;
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return null;
	return new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
		date,
	);
}

export type BuildMetadata = {
	/** metadata.json `generatedAt` as a display date (CONTRACTS §3.5); null when unknown. */
	generatedAt: string | null;
	/** metadata.json `counts.localitiesPublished`, the bounded localities in suburbs.geojson; null when unknown. */
	localities: number | null;
};

/**
 * `metadata.json` → the build date and the published locality count
 * (CONTRACTS §3.5), each null when the file is absent, malformed or
 * without the key. Never cached here: the core loader already caches the
 * parse.
 */
export async function loadBuildMetadata(): Promise<BuildMetadata> {
	const raw = await fetchDataJson(DATA.metadata);
	if (!isRecord(raw)) return { generatedAt: null, localities: null };
	const counts = isRecord(raw.counts) ? raw.counts : {};
	const published = counts.localitiesPublished;
	return {
		generatedAt: formatUtcDate(raw.generatedAt),
		localities: typeof published === "number" && Number.isInteger(published) && published >= 0 ? published : null,
	};
}

/* ---- cross-lane fly-to events (CONTRACTS §6) ----
   Dispatched on `window` by the shell; Agent B's map listens and fits the
   view. Neither event changes the selection store. */

/** Ask the map to fit the LGA polygon with this `lgaId`. */
export function flyToLga(lgaId: string): void {
	window.dispatchEvent(new CustomEvent("urbanica:fly-to-lga", { detail: { lgaId } }));
}

/** Ask the map to fit the view around the strategic centre with this `centreId`. */
export function flyToCentre(centreId: string): void {
	window.dispatchEvent(new CustomEvent("urbanica:fly-to-centre", { detail: { centreId } }));
}

export type ScopeData = {
	councils: CouncilEntry[];
	centres: KeyCentre[];
	centralCity: CentralCityEntry[];
	/** metadata.json `generatedAt` as a display date; null when unknown. */
	generatedAt: string | null;
	/** metadata.json `counts.localitiesPublished`; null when unknown. */
	localities: number | null;
	/** True only when the council index holds exactly the 31 metropolitan LGAs. */
	covered: boolean;
};

export const EMPTY_SCOPE: ScopeData = {
	councils: [],
	centres: [],
	centralCity: [],
	generatedAt: null,
	localities: null,
	covered: false,
};

let scopeInFlight: Promise<ScopeData> | null = null;

/** All four scope files in parallel, once per page load. */
export function loadScopeData(): Promise<ScopeData> {
	if (!scopeInFlight) {
		scopeInFlight = Promise.all([
			loadCouncilIndex(),
			loadKeyCentres(),
			loadCentralCityContext(),
			loadBuildMetadata(),
		]).then(([councils, centres, centralCity, build]) => ({
			councils,
			centres,
			centralCity,
			generatedAt: build.generatedAt,
			localities: build.localities,
			covered: councils.length === METRO_LGA_COUNT,
		}));
	}
	return scopeInFlight;
}

/** Test hook: drop the combined cache between isolated cases. */
export function __resetScopeDataForTests(): void {
	scopeInFlight = null;
	__resetCouncilIndexForTests();
	__resetKeyCentresForTests();
	__resetCentralCityForTests();
}

/**
 * Grace period after the window `load` event before the shell asks for
 * the scope files. They are not needed for the first paint (the legend
 * shows neutral copy until they arrive), and on the budget profile
 * (docs/SPEC.md "Quality gates": Slow 4G, 4× CPU) ~160 KB gzip of council
 * and context data requested at mount would share the pipe with the
 * MapLibre chunk and delay the canvas. After load + this grace the chunk
 * has landed and the requests cost the budget nothing.
 */
export const SCOPE_LOAD_GRACE_MS = 1500;

/**
 * Run `start` once the opening is over: after `load`, then the grace
 * period. Returns a canceller. Opening a list calls `loadScopeData()`
 * directly, so a curious visitor never waits for the timer.
 */
export function afterOpening(start: () => void): () => void {
	let timer: ReturnType<typeof setTimeout> | null = null;
	let onLoad: (() => void) | null = null;
	const schedule = () => {
		timer = setTimeout(() => {
			timer = null;
			start();
		}, SCOPE_LOAD_GRACE_MS);
	};
	if (typeof document !== "undefined" && document.readyState === "complete") {
		schedule();
	} else {
		onLoad = () => {
			onLoad = null;
			schedule();
		};
		window.addEventListener("load", onLoad, { once: true });
	}
	return () => {
		if (timer !== null) clearTimeout(timer);
		if (onLoad !== null) window.removeEventListener("load", onLoad);
	};
}

/**
 * Scope data for the shell: the empty set until the deferred load lands.
 * The legend's count, central-city and future-centre entries appear only
 * once their data is present, so the opening view is never wrong — it is
 * merely not yet complete.
 */
export function useScopeData(): ScopeData {
	const [data, setData] = useState<ScopeData>(EMPTY_SCOPE);
	useEffect(() => {
		let live = true;
		const cancel = afterOpening(() => {
			loadScopeData().then((loaded) => {
				if (live) setData(loaded);
			});
		});
		return () => {
			live = false;
			cancel();
		};
	}, []);
	return data;
}
