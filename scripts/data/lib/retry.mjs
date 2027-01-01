// Fetch kernel of the data pipeline (A5, refactor/a5-pipeline-kernel).
//
// `fetchWithRetry` moves here unchanged from `lib/shared.mjs` (exact policy,
// including its one quirk: the `throw` intended to short-circuit a
// non-retryable status is inside the `try`, so the loop's own `catch` swallows
// it — EVERY failure, 404 included, is retried up to `tries` times and only
// the last error surfaces; the kernel tests pin that verbatim behaviour)
// so the builder PRs can adopt it without dragging `CONFIG` (a module-level
// file read) along. Wikimedia policy stays in `scripts/media/lib/wiki.mjs`
// (`politeFetch`: shared rate log, `Retry-After`, 404 definitive) — it is
// already one implementation and moves only if the media PR needs it to.
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Fetch with retries (needed: DEECA and OSM rate-limit bursts). */
export async function fetchWithRetry(
	url,
	{ tries = 4, waitMs = 8000, headers } = {},
) {
	let lastErr;
	for (let i = 0; i < tries; i++) {
		try {
			const res = await fetch(url, { headers, redirect: "follow" });
			if (res.ok) return res;
			lastErr = new Error(`HTTP ${res.status} for ${url}`);
			// 429/5xx: wait longer each time
			if (res.status !== 429 && res.status < 500) throw lastErr;
		} catch (e) {
			lastErr = e;
		}
		await sleep(waitMs * (i + 1));
	}
	throw lastErr;
}
