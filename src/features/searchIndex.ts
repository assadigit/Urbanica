import { DATA } from "../core/contracts";
import { fetchDataJson } from "../core/loader";
import type { IconName } from "../design/icons/registry";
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

/**
 * One row of the `entries` array, v2: [name, kindIndex, lng, lat, nearIndex,
 * streetIndex?, brand?]. Street rows (freeway/arterial/street) carry five
 * fields; every other place adds the nearest `streets` name (-1 when no street
 * sits within 500 m) and a shopping row adds the brand as the seventh.
 */
export type SearchIndexEntry = [string, number, number, number, number, number?, string?];

/** public/data/search-index.json, validated. */
export type SearchIndex = {
	kinds: readonly string[];
	near: readonly string[];
	streets: readonly string[];
	entries: readonly [string, number, number, number, number, number?, string?][];
};

/** What one place hit needs (an accessor view of one entry). */
export type SearchPlace = {
	kind: string;
	name: string;
	lng: number;
	lat: number;
	near: string | null;
	brand: string | null;
	/** The nearest street of the data build (within 500 m), null on street rows and unplaced points. */
	street: string | null;
};

/** The shopping kinds of the data contract (CONTRACTS-DETAIL §4): the only kinds that carry a brand icon. */
const SHOPPING_KINDS = new Set([
	"market",
	"fruit_veg",
	"discount_chain",
	"op_shop",
	"chemist",
	"supermarket",
	// the Round 4 newcomer retail kinds (REQUEST 2)
	"cheap_eats",
	"middle_eastern_grocer",
	"iranian_grocer",
	"printing",
	"bicycle_shop",
]);

/** True for the kinds that name a place to buy things (a brand can stand in for the name). */
export function isShoppingKind(kind: string): boolean {
	return SHOPPING_KINDS.has(kind);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

/** The index contract, or null when the payload is not exactly that shape. */
function validIndex(raw: unknown): SearchIndex | null {
	if (!isRecord(raw) || raw.v !== 2) return null;
	if (!Array.isArray(raw.kinds) || !raw.kinds.every((kind) => typeof kind === "string")) return null;
	if (!Array.isArray(raw.near) || !raw.near.every((name) => typeof name === "string")) return null;
	if (!Array.isArray(raw.streets) || !raw.streets.every((name) => typeof name === "string")) return null;
	if (!Array.isArray(raw.entries)) return null;
	const kinds = raw.kinds as string[];
	const near = raw.near as string[];
	const streets = raw.streets as string[];
	for (const entry of raw.entries) {
		if (!Array.isArray(entry) || entry.length < 5 || entry.length > 7) return null;
		const [name, kindIndex, lng, lat, nearIndex, streetIndex, brand] = entry;
		if (typeof name !== "string" || name.length === 0) return null;
		if (typeof kindIndex !== "number" || !Number.isInteger(kindIndex) || kindIndex < 0 || kindIndex >= kinds.length) return null;
		if (typeof lng !== "number" || !Number.isFinite(lng)) return null;
		if (typeof lat !== "number" || !Number.isFinite(lat)) return null;
		if (typeof nearIndex !== "number" || !Number.isInteger(nearIndex) || nearIndex < -1 || nearIndex >= near.length) return null;
		// the street reference (a -1 when no street sits within 500 m) only exists on the 6- and 7-field rows
		if (entry.length >= 6 && (typeof streetIndex !== "number" || !Number.isInteger(streetIndex) || streetIndex < -1 || streetIndex >= streets.length)) return null;
		// the brand is the seventh field of a shopping row, and only there
		if (entry.length === 7 && (typeof brand !== "string" || !isShoppingKind(kinds[kindIndex]))) return null;
	}
	return { kinds, near, streets, entries: raw.entries as SearchIndexEntry[] };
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

/**
 * One entry as the search box renders it: kind resolved against `kinds`,
 * `near` against `near` (-1 → null), the street against `streets` (a -1, or
 * the missing sixth field of a street row, → null) and the brand of a
 * shopping row.
 */
export function placeOf(index: SearchIndex, entry: SearchIndexEntry): SearchPlace {
	return {
		kind: index.kinds[entry[1]],
		name: entry[0],
		lng: entry[2],
		lat: entry[3],
		near: entry[4] >= 0 ? index.near[entry[4]] : null,
		brand: typeof entry[6] === "string" ? entry[6] : null,
		street: typeof entry[5] === "number" && entry[5] >= 0 ? index.streets[entry[5]] : null,
	};
}

/* ---- the search fly-to event ----
   Dispatched on `window` by the search box, exactly like the shell's
   flyToLga/flyToCentre (scope.ts): the map's SearchFocus listens and
   flies. The event name mirrors FLY_TO_PLACE_EVENT in src/map/flyTo.ts
   (kept a literal here so the features chunk never imports map code).
   The detail carries the whole SearchPlace — SearchFocus's pin card reads
   the name and the address parts back from it. Neither this nor any other
   search action puts a place into the selection store — the store stays
   suburb-only (a documented contract): picking a place clears the suburb
   selection instead. */
export function flyToPlace(place: SearchPlace): void {
	window.dispatchEvent(
		new CustomEvent("urbanica:fly-to-place", {
			detail: { lng: place.lng, lat: place.lat, name: place.name, kind: place.kind, brand: place.brand, street: place.street, near: place.near },
		}),
	);
}

/**
 * The brands shipped as svg rather than png (public/brand-icons holds the
 * file today): panda-mart.svg exists, so its rows must not ask for a png.
 */
const SVG_BRANDS = new Set(["panda-mart"]);

/**
 * The brand icon of a shopping place: `/brand-icons/<slug>.png`, or null for
 * every other kind. public/brand-icons/ ships no icons yet — the img then
 * fails to decode (the dev server's SPA fallback answers 200 text/html)
 * and the kind glyph stays visible; dropped PNGs appear with zero code
 * changes.
 */
export function brandIconUrl(place: SearchPlace): string | null {
	if (!SHOPPING_KINDS.has(place.kind)) return null;
	const slug = (place.brand ?? place.name)
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	if (!slug) return null;
	return `/brand-icons/${slug}.${SVG_BRANDS.has(slug) ? "svg" : "png"}`;
}

/**
 * The semantic name of a kind's glyph (src/design/icons/registry.ts): one
 * Tabler outline icon per data-contract kind — the search rows and the focus
 * card take `name={kindIconName(kind)}`. An unknown kind (a data build ahead
 * of this code) falls back to the store, so a place row is never without a
 * glyph.
 */
const KIND_ICONS: Record<string, IconName> = {
	freeway: "kindFreeway",
	arterial: "kindArterial",
	street: "kindStreet",
	station: "kindStation",
	tram_stop: "kindTramStop",
	taxi_rank: "kindTaxiRank",
	bus_stop: "kindBusStop",
	supermarket: "kindSupermarket",
	discount_chain: "kindDiscountChain",
	market: "kindMarket",
	op_shop: "kindOpShop",
	chemist: "kindChemist",
	fruit_veg: "kindFruitVeg",
	cheap_eats: "kindCheapEats",
	middle_eastern_grocer: "kindMiddleEasternGrocer",
	iranian_grocer: "kindIranianGrocer",
	printing: "kindPrinting",
	bicycle_shop: "kindBicycleShop",
	medical_centre: "kindMedicalCentre",
	bank: "kindBank",
	community_centre: "kindCommunityCentre",
	budget_gym: "kindBudgetGym",
	aquatic_centre: "kindAquaticCentre",
	government_service: "kindGovernmentService",
	hospital: "kindHospital",
	library: "kindLibrary",
	stadium: "kindStadium",
	landmark: "landmark",
	museum: "kindMuseum",
	zoo: "kindZoo",
	monument: "kindMonument",
	attraction: "kindAttraction",
	university: "kindUniversity",
	arts_centre: "kindArtsCentre",
	gallery: "kindGallery",
	park: "kindPark",
	river: "kindRiver",
	canal: "kindCanal",
	basin: "kindBasin",
	water: "kindWater",
};

/** The registry name of a kind's icon, `placeFallback` for every unknown kind. */
export function kindIconName(kind: string): IconName {
	return KIND_ICONS[kind] ?? "placeFallback";
}

/**
 * The kind's colour as the search rows and the focus card tint their icon
 * (the round's golden rule: a brand logo where one ships, else the kind's
 * Tabler glyph). The tone is the map theme's own for the kind where one
 * exists (the search list and the legend cannot drift apart), else the
 * accent — but drawn as a stroke on the white popup, not as a dot fill:
 * where the theme's fill for the family is too pale to read (arterials
 * fill white, streets and freeways pale greys and ambers, water and parks
 * the map's soft fills), the theme's own label tone of the same family
 * stands in, the same way the map keeps its captions readable over those
 * fills. Freeways keep the amber of their casing.
 */
const KIND_DOTS: Record<string, string> = {
	freeway: theme.freewayCasing,
	arterial: theme.arterialCasing,
	street: theme.streetLabel,
	station: theme.stationDot,
	tram_stop: theme.tramStopDot,
	taxi_rank: theme.taxiRankDot,
	supermarket: theme.supermarketDot,
	discount_chain: theme.discountPin,
	market: theme.marketPin,
	op_shop: theme.opShopPin,
	chemist: theme.chemistPin,
	fruit_veg: theme.fruitVegDot,
	// the Round 4 kinds tint with their map dot tones (theme detail*)
	cheap_eats: theme.detailShoppingCheapEats,
	middle_eastern_grocer: theme.detailShoppingMiddleEast,
	iranian_grocer: theme.detailShoppingIranian,
	printing: theme.detailShoppingPrinting,
	bicycle_shop: theme.detailShoppingBicycle,
	medical_centre: theme.detailServiceMedical,
	bank: theme.detailServiceBank,
	community_centre: theme.detailServiceCommunity,
	budget_gym: theme.detailServiceGym,
	aquatic_centre: theme.detailServiceAquatic,
	government_service: theme.detailNewcomerGovernment,
	hospital: theme.landmarkDot,
	library: theme.landmarkDot,
	stadium: theme.landmarkDot,
	landmark: theme.landmarkDot,
	museum: theme.landmarkDot,
	zoo: theme.landmarkDot,
	monument: theme.landmarkDot,
	attraction: theme.landmarkDot,
	university: theme.landmarkDot,
	arts_centre: theme.landmarkDot,
	gallery: theme.landmarkDot,
	park: theme.parkLabel,
	river: theme.waterLabel,
	canal: theme.waterLabel,
	basin: theme.waterLabel,
	water: theme.waterLabel,
};

/** The kind's icon colour as an inline tint (no per-kind CSS class). */
export function kindDotColor(kind: string): string {
	return KIND_DOTS[kind] ?? theme.accent;
}
