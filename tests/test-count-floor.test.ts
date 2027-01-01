/**
 * The test-count floor (owner decision D6, refactor/SPRINT-KIT.md §9):
 * the suite must keep at least the baseline of record — 1,514 tests
 * total, 1,512 passed, 2 skipped (`main` `7389aeb1…`, CI run 53021893985,
 * ruling R13) — and the count may rise, never fall. Deleting or skipping
 * tests en masse is caught here, in the suite itself, so it fails the
 * quality job whatever a review misses.
 *
 * How it measures: it runs the suite once more in a child Vitest with
 * `--reporter=json` (the Jest-shaped summary: `numTotalTests`,
 * `numPassedTests`, `numPendingTests`) and asserts the two floors. The
 * child excludes this file (`--exclude tests/test-count-floor.test.ts`),
 * so it counts exactly the rest of the suite — the floor numbers compare
 * like with like. The guard environment variable is defence in depth: if
 * this file ever moves and the exclusion stops matching, the child's copy
 * of this test returns early instead of recursing (one extra no-op pass,
 * the floor one test looser) rather than spawning grandchildren forever.
 *
 * Skipped tests are not floored: the two baseline skips are conditional
 * (`it.skipIf` in A5's scripts) and may legitimately fall to zero when
 * their data lands; `numTotalTests` still counts them, and
 * `numPassedTests` catches anything skipped to dodge the work.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

/** D6 floor: total tests (passed + skipped) at the baseline of record. May rise, never falls. */
const FLOOR_TOTAL_TESTS = 1514;
/** D6 floor: passing tests at the baseline of record. May rise, never falls. */
const FLOOR_PASSED_TESTS = 1512;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SELF_RELATIVE_TO_ROOT = "tests/test-count-floor.test.ts";

test("the suite keeps at least the D6 baseline test count (1,514 total / 1,512 passed)", {
	timeout: 600_000,
}, () => {
	if (process.env.A6_TEST_COUNT_FLOOR_GUARD) return; // the child's copy: measuring would recurse

	const vitestCli = path.join(ROOT, "node_modules", "vitest", "vitest.mjs");
	const reportDir = mkdtempSync(path.join(tmpdir(), "a6-test-count-floor-"));
	const reportPath = path.join(reportDir, "report.json");
	try {
		let childStatus = 0;
		let childStderr = "";
		try {
			execFileSync(
				process.execPath,
				[
					vitestCli,
					"run",
					"--exclude",
					SELF_RELATIVE_TO_ROOT,
					"--reporter=json",
					`--outputFile=${reportPath}`,
				],
				{
					cwd: ROOT,
					encoding: "utf8",
					maxBuffer: 256 * 1024 * 1024,
					env: { ...process.env, A6_TEST_COUNT_FLOOR_GUARD: "1" },
				},
			);
		} catch (error) {
			const detail = error as { stderr?: string; status?: number };
			childStatus = detail.status ?? 1;
			childStderr = detail.stderr ?? "";
		}
		if (!existsSync(reportPath)) {
			throw new Error(
				`the child suite produced no JSON report (exit ${childStatus}) — the D6 floor cannot be verified.\nchild stderr:\n${childStderr}`,
			);
		}
		const report = JSON.parse(readFileSync(reportPath, "utf8")) as {
			numTotalTests: number;
			numPassedTests: number;
			numPendingTests: number;
			numFailedTests: number;
		};
		const seen = `the child suite reports ${report.numTotalTests} total, ${report.numPassedTests} passed, ${report.numPendingTests} skipped, ${report.numFailedTests} failed (child exit ${childStatus}; a red child is the suite's own failure to report, the floor is about the count)`;
		expect(
			report.numTotalTests,
			`${seen} — the total-test floor is ${FLOOR_TOTAL_TESTS} (D6: may rise, never falls)`,
		).toBeGreaterThanOrEqual(FLOOR_TOTAL_TESTS);
		expect(
			report.numPassedTests,
			`${seen} — the passed-test floor is ${FLOOR_PASSED_TESTS} (D6: may rise, never falls; a skip that hides a deleted test fails this too)`,
		).toBeGreaterThanOrEqual(FLOOR_PASSED_TESTS);
	} finally {
		rmSync(reportDir, { recursive: true, force: true });
	}
});
