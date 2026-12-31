import { landmarkMatchTier, landmarkNames, normaliseName, type Landmark } from "./landmarks";
import { isShoppingKind, placeOf, type SearchIndex, type SearchIndexEntry, type SearchPlace } from "./searchIndex";
import type { SuburbMeta } from "./suburbs";

/**
 * The ranking behind the search box (pure, unit-tested): one query against
 * the suburb list, the curated landmarks and the search index at once.
 * Two tiers — the name starts with the query, then the name contains it
 * (a shopping brand can stand in for the name in the contains tier).
 * Within a tier: the hit type (a suburb always first, then the curated
 * landmarks, then the kinds roughly by how often a visitor is looking
 * for them), then the shorter name, then the name itself. `hits` is the
 * first `cap` of that order; `total` is the full match count (the
 * "+n more" footer).
 *
 * Landmarks match on name, short label and aliases ("MCG", "Fed
 * Square", "Eureka"), an alias entering the starts tier so the short
 * name people type wins. A search-index entry whose name is one of a
 * landmark's names is suppressed: the curated landmark (illustration,
 * paragraph, card) stands in for its OSM twin, never a duplicate row.
 */

export type SearchHit =
	| { type: "suburb"; meta: SuburbMeta }
	| { type: "landmark"; landmark: Landmark }
	| { type: "place"; place: SearchPlace };

/** One ranked match while sorting; the hit object is built only for the kept rows. */
type Row =
	| { rank: number; name: string; suburb: SuburbMeta }
	| { rank: number; name: string; landmark: Landmark }
	| { rank: number; name: string; entry: SearchIndexEntry };

/** Curated landmarks rank just after suburbs (0) and before stations (1). */
const LANDMARK_RANK = 0.5;

/**
 * The rank of each kind within a tier: transport stops, then affordable
 * shopping, then landmarks, parks and water, then streets. Unknown kinds
 * (a data build ahead of this code) sort last, never first.
 */
const KIND_RANK: Record<string, number> = {
	station: 1,
	tram_stop: 2,
	taxi_rank: 3,
	market: 4,
	discount_chain: 5,
	supermarket: 6,
	chemist: 7,
	op_shop: 8,
	fruit_veg: 9,
	// the Round 4 kinds (REQUEST 2): newcomer retail with the shopping,
	// then the everyday services and government centres
	cheap_eats: 10,
	middle_eastern_grocer: 11,
	iranian_grocer: 11,
	printing: 12,
	bicycle_shop: 13,
	medical_centre: 14,
	bank: 15,
	community_centre: 16,
	budget_gym: 17,
	aquatic_centre: 18,
	government_service: 19,
	hospital: 20,
	library: 21,
	stadium: 22,
	landmark: 22,
	museum: 23,
	zoo: 24,
	monument: 25,
	attraction: 26,
	university: 27,
	arts_centre: 28,
	gallery: 29,
	park: 30,
	river: 31,
	canal: 32,
	basin: 33,
	water: 34,
	freeway: 35,
	arterial: 36,
	street: 37,
};

/** The same comparator within a tier: type rank, shorter name, then the name. */
const byTierOrder = (a: Row, b: Row): number => a.rank - b.rank || a.name.length - b.name.length || a.name.localeCompare(b.name);

/** Lowercased names of an index's entries, computed once per index object. */
const lowerNames = new WeakMap<SearchIndex, string[]>();

function namesOf(index: SearchIndex): string[] {
	let names = lowerNames.get(index);
	if (names === undefined) {
		names = index.entries.map((entry) => entry[0].toLowerCase());
		lowerNames.set(index, names);
	}
	return names;
}

/**
 * Search suburbs, landmarks and places at once. An empty or whitespace
 * query is the keyboard list alternative: every suburb, uncapped,
 * nothing else. With no index (not loaded yet, missing or malformed)
 * the query runs against the suburbs and landmarks alone; with no
 * landmarks loaded, the previous suburbs-and-places behaviour.
 */
export function searchAll(
	suburbs: SuburbMeta[] | null,
	index: SearchIndex | null,
	query: string,
	cap = 30,
	landmarks: readonly Landmark[] = [],
): { hits: SearchHit[]; total: number } {
	const list = suburbs ?? [];
	const needle = query.trim().toLowerCase();
	if (!needle) {
		return { hits: list.map((meta) => ({ type: "suburb" as const, meta })), total: list.length };
	}

	const starts: Row[] = [];
	const contains: Row[] = [];
	// the suburb stream keeps filterSuburbs' tiers (suburbs.ts): a name that
	// starts with the query, then one that contains it or whose id matches
	for (const suburb of list) {
		const name = suburb.name.toLowerCase();
		if (name.startsWith(needle)) starts.push({ rank: 0, name: suburb.name, suburb });
		else if (name.includes(needle) || suburb.suburbId.includes(needle))
			contains.push({ rank: 0, name: suburb.name, suburb });
	}
	/* The curated landmarks: name, short label and aliases all match, an
	   alias in the starts tier ("mcg" finds the MCG first). Regional
	   records never reach here — the loader drops them — and the scope
	   check keeps that true for any caller. */
	const landmarkNameSet = new Set<string>();
	for (const landmark of landmarks) {
		if (landmark.scope !== "metropolitan") continue;
		for (const name of landmarkNames(landmark)) landmarkNameSet.add(name);
		const tier = landmarkMatchTier(landmark, needle);
		if (tier === null) continue;
		const row: Row = { rank: LANDMARK_RANK, name: landmark.name, landmark };
		if (tier === "starts") starts.push(row);
		else contains.push(row);
	}
	if (index) {
		const names = namesOf(index);
		for (let i = 0; i < index.entries.length; i++) {
			const entry = index.entries[i];
			/* The curated landmark stands in for its OSM twin: an index
			   entry named exactly as a landmark (or its short label or an
			   alias) is the same place, so it never appears twice. */
			if (landmarkNameSet.has(normaliseName(entry[0]))) continue;
			const name = names[i];
			const startsWith = name.startsWith(needle);
			let matched = startsWith || name.includes(needle);
			if (!matched) {
				// a shopping brand can stand in for the name, in the contains tier only
				const brand = entry.length === 7 && isShoppingKind(index.kinds[entry[1]]) ? entry[6]?.toLowerCase() : undefined;
				matched = brand?.includes(needle) ?? false;
			}
			if (!matched) continue;
			const row: Row = { rank: KIND_RANK[index.kinds[entry[1]]] ?? 100, name: entry[0], entry };
			if (startsWith) starts.push(row);
			else contains.push(row);
		}
	}

	starts.sort(byTierOrder);
	contains.sort(byTierOrder);
	const hits: SearchHit[] = [];
	for (const tier of [starts, contains]) {
		for (const row of tier) {
			if (hits.length >= cap) break;
			if ("suburb" in row) hits.push({ type: "suburb", meta: row.suburb });
			else if ("landmark" in row) hits.push({ type: "landmark", landmark: row.landmark });
			else if (index !== null) hits.push({ type: "place", place: placeOf(index, row.entry) });
		}
	}
	return { hits, total: starts.length + contains.length };
}
