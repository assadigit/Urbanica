// Clock kernel of the data pipeline (A5, refactor/a5-pipeline-kernel).
//
// Determinism contract (recon plan §3.1): every timestamp that reaches an
// output goes through `pipelineNow()`; rate limiting, retry delays and
// run-duration diagnostics keep using the real clock. With
// `SOURCE_DATE_EPOCH` set (the reproducible-builds convention) the value
// must be a non-negative integer of seconds and must not be in the future —
// anything else fails the build instead of silently pinning a wrong instant —
// and that instant is what every output timestamp carries. Without it, the
// wall clock: today's semantics, unchanged.
//
// Output formats are asserted elsewhere (tests/context-data.test.ts checks
// retrieval dates are not in the future; metadata.json's generatedAt is ISO
// 8601 UTC with Z; `retrievedOn` is a YYYY-MM-DD read by src/map/data.ts):
// `pipelineIso()` and `pipelineDate()` produce exactly those two forms.
// Not adopted: source-derived defaults for `generated` — it would
// reinterpret fields the UI prints as "built on" (recon plan §3.1).
const EPOCH_PATTERN = /^\d+$/;

/**
 * The pipeline's "now": the SOURCE_DATE_EPOCH instant when the variable is
 * set (validated: non-negative integer seconds, not in the future — a
 * malformed or future value throws), the wall clock otherwise.
 */
export function pipelineNow() {
	const epoch = process.env.SOURCE_DATE_EPOCH;
	if (epoch === undefined || epoch === "") return new Date();
	if (!EPOCH_PATTERN.test(epoch)) {
		throw new Error(
			`SOURCE_DATE_EPOCH must be a non-negative integer of seconds, got ${JSON.stringify(epoch)}`,
		);
	}
	const seconds = Number(epoch);
	if (
		!Number.isSafeInteger(seconds) ||
		seconds > Math.floor(Date.now() / 1000)
	) {
		throw new Error(
			`SOURCE_DATE_EPOCH must be a safe integer and must not be in the future, got ${epoch}`,
		);
	}
	return new Date(seconds * 1000);
}

/** ISO 8601 UTC with Z — the metadata.json / qa-report.json / `generated` form. */
export function pipelineIso() {
	return pipelineNow().toISOString();
}

/** YYYY-MM-DD (UTC) — the `retrievedOn` form read by src/map/data.ts. */
export function pipelineDate() {
	return pipelineNow().toISOString().slice(0, 10);
}
