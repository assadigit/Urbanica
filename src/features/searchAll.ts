import { isShoppingKind, placeOf, type SearchIndex, type SearchIndexEntry, type SearchPlace } from "./searchIndex";
import type { SuburbMeta } from "./suburbs";

/**
 * The ranking behind the search box (pure, unit-tested): one query against
 * the suburb list and the search index at once. Two tiers — the name
 * starts with the query, then the name contains it (a shopping brand can
 * stand in for the name in the contains tier). Within a tier: the hit
 * type (a suburb always first, then the kinds roughly by how often a
 * visitor is looking for them), then the shorter name, then the name
 * itself. `hits` is the first `cap` of that order; `total` is the full
 * match count (the "+n more" footer).
 */

export type SearchHit = { type: "suburb"; meta: SuburbMeta } | { type: "place"; place: SearchPlace };

/** One ranked match while sorting; the hit object is built only for the kept rows. */
type Row = { rank: number; name: string; suburb: SuburbMeta } | { rank: number; name: string; entry: SearchIndexEntry };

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
	// Round 4 — the newcomer retail kinds rank with the affordable-shopping
	// family, the grocers first (the owner's priority)
	iranian_grocer: 10,
	middle_east_grocer: 11,
	budget_supermarket: 12,
	discount_chemist: 13,
	cheap_eats: 14,
	printing: 15,
	bicycle_shop: 16,
	hospital: 17,
	library: 18,
	stadium: 19,
	museum: 20,
	zoo: 21,
	monument: 22,
	attraction: 23,
	university: 24,
	arts_centre: 25,
	gallery: 26,
	park: 27,
	river: 28,
	canal: 29,
	basin: 30,
	water: 31,
	freeway: 32,
	arterial: 33,
	street: 34,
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
 * Search suburbs and places at once. An empty or whitespace query is the
 * keyboard list alternative: every suburb, uncapped, nothing else. With no
 * index (not loaded yet, missing or malformed) the query runs against the
 * suburbs alone — the previous behaviour.
 */
export function searchAll(
	suburbs: SuburbMeta[] | null,
	index: SearchIndex | null,
	query: string,
	cap = 30,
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
	if (index) {
		const names = namesOf(index);
		for (let i = 0; i < index.entries.length; i++) {
			const entry = index.entries[i];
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
			else if (index !== null) hits.push({ type: "place", place: placeOf(index, row.entry) });
		}
	}
	return { hits, total: starts.length + contains.length };
}
