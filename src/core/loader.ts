/**
 * Shared dataset loader (Agent A, src/core). Every /data file is fetched
 * and parsed exactly once per page load: concurrent callers share the
 * in-flight request, later callers get the cached parse.
 *
 * Why this exists (REQUEST C-2, docs/progress/A.md): the map
 * (src/map/data.ts) and the search index (src/features/suburbs.ts) both
 * needed public/data/suburbs.geojson, and each mounted part used to fetch
 * its own 105 KB copy — the two transfers fought for bandwidth on a slow
 * phone and the JSON was parsed twice.
 *
 * Semantics kept from the previous per-module helpers:
 * - never rejects: network errors, non-200 responses and malformed JSON
 *   all resolve to null so callers can fall back to their stand-ins;
 * - only successful parses are cached — a failed load can be retried.
 */
type Entry = { promise: Promise<unknown | null>; value?: unknown };

/** in-flight + resolved loads keyed by the URL string callers pass */
const loads = new Map<string, Entry>();

async function fetchOnce(url: string): Promise<unknown | null> {
	try {
		const response = await fetch(url);
		if (!response.ok) return null;
		return (await response.json()) as unknown;
	} catch {
		// a missing file or offline dev server is not fatal; caller falls back
		return null;
	}
}

/**
 * Fetch `url` and parse it as JSON once for the whole app. Concurrent
 * callers await the same request; after it resolves, the parsed value is
 * returned from cache (same object identity — treat it as read-only).
 */
export async function fetchDataJson(url: string): Promise<unknown | null> {
	const cached = loads.get(url);
	if (cached) return cached.promise;

	const entry: Entry = { promise: fetchOnce(url) };
	loads.set(url, entry);
	const value = await entry.promise;
	// cache the success so later callers never refetch; keep null out so a
	// transient failure (e.g. dev server restarting) can recover
	if (value !== null) entry.value = value;
	else loads.delete(url);
	return value;
}

/** Test hook: drop the cache between isolated cases. */
export function __resetDataLoaderForTests(): void {
	loads.clear();
}
