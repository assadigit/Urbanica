import { DATA } from "../core/contracts";
import { fetchDataJson } from "../core/loader";
import { theme } from "../map/theme";

/**
 * The everything-on-the-map search index (public/data/search-index.json):
 * every place the search box can find besides suburbs — shops, stops,
 * streets, landmarks, parks and water — as compact arrays the data build
 * emits. Suburbs stay client-side (loadSuburbIndex/SuburbMeta in
 * suburbs.ts): they carry the selection store's ids, which the index does
 * not know about.
 *
 * The file is fetched through the shared core loader (`fetchDataJson`, so
 * the map's copy of any other file is never a second download) and
 * validated against the contract shape; anything wrong resolves to null —
 * the search box then finds suburbs only and never renders a fabricated
 * place (fail-closed).
 *
 * The search index is loaded on first focus of the search input, never at
 * mount: the opening view must not pay for it (the budget gate).
 */

/** One row of the `entries` array: [name, kindIndex, lng, lat, nearIndex, brand?]. */
export type SearchIndexEntry = [string, number, number, number, number, string?];

/** public/data/search-index.json, validated. */
export type SearchIndex = {
	kinds: readonly string[];
	near: readonly string[];
	entries: readonly [string, number, number, number, number, string?][];
};

/** What one place hit needs (an accessor view of one entry). */
export type SearchPlace = {
	kind: string;
	name: string;
	lng: number;
	lat: number;
	near: string | null;
	brand: string | null;
};

/** The shopping kinds of the data contract (CONTRACTS-DETAIL §4): the only kinds that carry a brand icon. */
const SHOPPING_KINDS = new Set(["market", "fruit_veg", "discount_chain", "op_shop", "chemist", "supermarket"]);

/** True for the kinds that name a place to buy things (a brand can stand in for the name). */
export function isShoppingKind(kind: string): boolean {
	return SHOPPING_KINDS.has(kind);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

/** The index contract, or null when the payload is not exactly that shape. */
function validIndex(raw: unknown): SearchIndex | null {
	if (!isRecord(raw) || raw.v !== 1) return null;
	if (!Array.isArray(raw.kinds) || !raw.kinds.every((kind) => typeof kind === "string")) return null;
	if (!Array.isArray(raw.near) || !raw.near.every((name) => typeof name === "string")) return null;
	if (!Array.isArray(raw.entries)) return null;
	const kinds = raw.kinds as string[];
	const near = raw.near as string[];
	for (const entry of raw.entries) {
		if (!Array.isArray(entry) || entry.length < 5 || entry.length > 6) return null;
		const [name, kindIndex, lng, lat, nearIndex, brand] = entry;
		if (typeof name !== "string" || name.length === 0) return null;
		if (typeof kindIndex !== "number" || !Number.isInteger(kindIndex) || kindIndex < 0 || kindIndex >= kinds.length) return null;
		if (typeof lng !== "number" || !Number.isFinite(lng)) return null;
		if (typeof lat !== "number" || !Number.isFinite(lat)) return null;
		if (typeof nearIndex !== "number" || !Number.isInteger(nearIndex) || nearIndex < -1 || nearIndex >= near.length) return null;
		if (entry.length === 6 && typeof brand !== "string") return null;
	}
	return { kinds, near, entries: raw.entries as SearchIndexEntry[] };
}

let cache: SearchIndex | null = null;
let inFlight: Promise<SearchIndex | null> | null = null;

/**
 * Load the search index once; never rejects. Concurrent callers share one
 * request; a missing or malformed file resolves to null (the suburbs-only
 * search) and is not cached, so a later focus retries after a dev-server
 * restart.
 */
export async function loadSearchIndex(): Promise<SearchIndex | null> {
	if (cache) return cache;
	if (inFlight) return inFlight;
	inFlight = (async () => {
		const index = validIndex(await fetchDataJson(DATA.searchIndex));
		if (index) cache = index;
		else inFlight = null; // nothing cached: the next focus can retry
		return index;
	})();
	return inFlight;
}

/** Test hook: drop the cached index between isolated cases. */
export function __resetSearchIndexForTests(): void {
	cache = null;
	inFlight = null;
}

/** One entry as the search box renders it: kind resolved against `kinds`, `near` against `near` (-1 → null). */
export function placeOf(index: SearchIndex, entry: SearchIndexEntry): SearchPlace {
	return {
		kind: index.kinds[entry[1]],
		name: entry[0],
		lng: entry[2],
		lat: entry[3],
		near: entry[4] >= 0 ? index.near[entry[4]] : null,
		brand: typeof entry[5] === "string" ? entry[5] : null,
	};
}

/* ---- the search fly-to event ----
   Dispatched on `window` by the search box, exactly like the shell's
   flyToLga/flyToCentre (scope.ts): the map's SearchFocus listens and
   flies. The event name mirrors FLY_TO_PLACE_EVENT in src/map/flyTo.ts
   (kept a literal here so the features chunk never imports map code).
   Neither this nor any other search action puts a place into the
   selection store — the store stays suburb-only (a documented contract):
   picking a place clears the suburb selection instead. */
export function flyToPlace(place: { lng: number; lat: number }): void {
	window.dispatchEvent(new CustomEvent("urbanica:fly-to-place", { detail: { lng: place.lng, lat: place.lat } }));
}

/**
 * The brand icon of a shopping place: `/brand-icons/<slug>.png`, or null for
 * every other kind. public/brand-icons/ ships no icons yet — the img then
 * fails to decode (the dev server's SPA fallback answers 200 text/html)
 * and the kind dot stays visible; dropped PNGs appear with zero code
 * changes.
 */
export function brandIconUrl(place: SearchPlace): string | null {
	if (!SHOPPING_KINDS.has(place.kind)) return null;
	const slug = (place.brand ?? place.name)
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	return slug ? `/brand-icons/${slug}.png` : null;
}

/**
 * The option row's kind dot: the map theme's token for the kind where one
 * exists (the search list and the legend cannot drift apart), else the
 * accent. Arterials use the casing tone because their fill is white —
 * invisible on the white popup. Rivers and canals use the shore line, a
 * shade deeper than still water.
 */
const KIND_DOTS: Record<string, string> = {
	freeway: theme.freeway,
	arterial: theme.arterialCasing,
	street: theme.street,
	station: theme.stationDot,
	tram_stop: theme.tramStopDot,
	taxi_rank: theme.taxiRankDot,
	supermarket: theme.supermarketDot,
	discount_chain: theme.discountPin,
	market: theme.marketPin,
	op_shop: theme.opShopPin,
	chemist: theme.chemistPin,
	fruit_veg: theme.fruitVegDot,
	hospital: theme.landmarkDot,
	library: theme.landmarkDot,
	stadium: theme.landmarkDot,
	museum: theme.landmarkDot,
	zoo: theme.landmarkDot,
	monument: theme.landmarkDot,
	attraction: theme.landmarkDot,
	university: theme.landmarkDot,
	arts_centre: theme.landmarkDot,
	gallery: theme.landmarkDot,
	park: theme.park,
	river: theme.waterLine,
	canal: theme.waterLine,
	basin: theme.water,
	water: theme.water,
};

/** The kind dot's colour as an inline background (no per-kind CSS class). */
export function kindDotColor(kind: string): string {
	return KIND_DOTS[kind] ?? theme.accent;
}
