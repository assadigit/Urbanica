import { TILES, suburbContent, type SuburbContent } from "../core/contracts";

/**
 * Suburb content comes from `content/<suburbId>.json` (Agent E's lane).
 * Files are picked up through a glob import, so adding content never needs
 * a code change; a missing file simply means placeholders (SPEC).
 */
const modules = import.meta.glob("/content/*.json");

const cache = new Map<string, Promise<SuburbContent>>();

/** All-placeholder content used when a suburb has no content file yet. */
export function placeholderContent(suburbId: string): SuburbContent {
	const empty = { status: "placeholder" as const };
	return {
		suburbId,
		guideLine: empty,
		tiles: Object.fromEntries(TILES.map((tile) => [tile, empty])) as SuburbContent["tiles"],
	};
}

/** Load one suburb's content; a missing or invalid file resolves to placeholders. */
export function loadContent(suburbId: string): Promise<SuburbContent> {
	const cached = cache.get(suburbId);
	if (cached) return cached;
	const loader = modules[`/content/${suburbId}.json`] as (() => Promise<unknown>) | undefined;
	const promise = loader
		? loader()
				.then((raw) => suburbContent.parse(raw))
				.catch((error: unknown) => {
					console.error(`content/${suburbId}.json failed validation; using placeholders`, error);
					return placeholderContent(suburbId);
				})
		: Promise.resolve(placeholderContent(suburbId));
	cache.set(suburbId, promise);
	return promise;
}

/** ISO date → "28 December 2026". */
export function formatDate(iso: string): string {
	const date = new Date(`${iso}T00:00:00`);
	if (Number.isNaN(date.getTime())) return iso;
	return new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

/** Hostname for a source URL, for compact attribution links. */
export function sourceHost(url: string): string {
	try {
		return new URL(url).hostname;
	} catch {
		return url;
	}
}
