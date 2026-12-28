import { DATA, type SuburbProps } from "../core/contracts";

/** What the interface needs to know about a suburb from the boundaries file. */
export type SuburbMeta = { suburbId: string; name: string; inner: boolean };

/** Suburbs with a full page (SPEC: the CBD and Carlton only). */
export const FULL_PAGE_IDS: ReadonlySet<string> = new Set(["melbourne", "carlton"]);

let cache: SuburbMeta[] | null = null;
let inFlight: Promise<SuburbMeta[]> | null = null;

/** Load the suburb index from the boundaries file once; never rejects.
 * Concurrent callers share one fetch (Home, SuburbPage and the preview
 * panel all ask on first paint). */
export async function loadSuburbIndex(): Promise<SuburbMeta[]> {
	if (cache) return cache;
	if (inFlight) return inFlight;
	inFlight = (async () => {
		let metas: SuburbMeta[] = [];
		try {
			const response = await fetch(DATA.suburbs);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const geojson = (await response.json()) as { features?: { properties?: SuburbProps }[] };
			metas = (geojson.features ?? [])
				.map((feature) => feature.properties)
				.filter((props): props is SuburbProps => props !== undefined && typeof props.suburbId === "string")
				.map((props) => ({ suburbId: props.suburbId, name: props.name, inner: props.inner === true }))
				.sort((a, b) => a.name.localeCompare(b.name));
		} catch {
			metas = [];
		}
		cache = metas;
		return metas;
	})();
	return inFlight;
}

/** Suburbs whose name starts with the query first, then those containing it. */
export function filterSuburbs(list: SuburbMeta[], query: string): SuburbMeta[] {
	const needle = query.trim().toLowerCase();
	if (!needle) return list;
	const starts: SuburbMeta[] = [];
	const contains: SuburbMeta[] = [];
	for (const suburb of list) {
		const name = suburb.name.toLowerCase();
		if (name.startsWith(needle)) starts.push(suburb);
		else if (name.includes(needle) || suburb.suburbId.includes(needle)) contains.push(suburb);
	}
	return [...starts, ...contains];
}
