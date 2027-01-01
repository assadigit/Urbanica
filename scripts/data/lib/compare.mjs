// Ordering kernel of the data pipeline (A5, refactor/a5-pipeline-kernel).
//
// Determinism contract (recon plan §3.2): the nine builders that order their
// output with a bare `localeCompare` follow the process locale — which
// follows `LANG`, so the same code can emit a different byte order on a
// different machine (data.test.mjs:945 asserts the shipped search-index's
// very order, so the order is product). `compareText` pins the collation to
// "en": verified on the recon head by sorting the 61,016 distinct strings of
// the shipped search-index, seifa, land-use and walkability outputs — the
// order is the same under the default locale, "en", "en-AU", "und" and
// `new Intl.Collator("en")`, while code-point order differs — so pinning
// removes the LANG dependence without changing a byte. `compareIds` is the
// code-point comparator `scripts/media/build-photos.mjs` already uses to
// order `photos.json` (a rebuild only changes what changed), and
// `sortedReaddir` makes a directory listing deterministic before it reaches
// a report (today `readdirSync` order reaches the photos orphan list and
// geography's content ids).
import { readdirSync } from "node:fs";

const collator = new Intl.Collator("en");

/** Pinned-collation text order ("en"): the localeCompare replacement. */
export function compareText(a, b) {
	return collator.compare(a, b);
}

/** Code-point order: IDs, file names, keys whose order must never depend on ICU. */
export function compareIds(a, b) {
	return a < b ? -1 : a > b ? 1 : 0;
}

/** Directory entries in deterministic (code-point) order. */
export function sortedReaddir(dir) {
	return readdirSync(dir).sort(compareIds);
}
