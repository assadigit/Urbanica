/**
 * Playwright gates (docs/SPEC.md "Quality gates"): Chromium, WebKit and
 * Firefox at desktop and phone sizes, plus the main-content budget on a
 * throttled mid-range phone. Tests live in tests/e2e/*.e2e.ts (the .e2e
 * suffix keeps them away from vitest's *.test.* pattern).
 *
 * The app is served by scripts/e2e/serve.mjs (gzip + SPA fallback, the
 * Cloudflare behaviour) so the budget measures real wire sizes.
 */
import { defineConfig, devices } from "@playwright/test";

/**
 * Port of the test server. 4173 is the default; when another worktree's
 * server already holds it (orchestrator/AGENT-RULES.md §5) run the suite
 * with `E2E_PORT=4174 npx playwright test …`.
 */
const PORT = Number.parseInt(process.env.E2E_PORT ?? "4173", 10);
const baseURL = `http://127.0.0.1:${PORT}`;

/**
 * The detail-tile fixture (orchestrator/CONTRACTS-DETAIL.md §8) is served
 * at /data for the browser gates: the curated 24-tile set, the transit
 * cut-outs, shopping.json and the stub sprite — never a full data set, so
 * the gates are reproducible on every branch. E2E_FIXTURE=none disables
 * the mapping (e.g. to probe a published set); E2E_FIXTURE=<dir> overrides
 * the directory.
 */
const FIXTURE = process.env.E2E_FIXTURE === "none" ? "" : (process.env.E2E_FIXTURE ?? "tests/fixtures/detail-tiles");
const fixtureArg = FIXTURE ? ` --fixture ${FIXTURE}` : "";

const desktopViewport = { width: 1280, height: 800 };
const phoneViewport = { width: 390, height: 844 };

/**
 * GitHub runners' Firefox blocklists WebGL2 ("AllowWebgl2:false restricts
 * context creation on this system"), which leaves the map without a
 * canvas. Forcing WebGL on is the documented remedy for CI boxes.
 */
const firefoxLaunch = {
	firefoxUserPrefs: {
		"webgl.force-enabled": true,
		"webgl.enable-webgl2": true,
	},
};

export default defineConfig({
	testDir: "./tests/e2e",
	testMatch: /.*\.e2e\.ts/,
	timeout: 45_000,
	expect: { timeout: 10_000 },
	fullyParallel: true,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [["github"], ["list"]] : "list",
	use: {
		baseURL,
		screenshot: "only-on-failure",
		trace: "retain-on-failure",
	},
	webServer: {
		// E2E_SKIP_BUILD=1 serves the existing dist/ without rebuilding —
		// for repeated local runs on constrained machines (CI always builds)
		command: `${process.env.E2E_SKIP_BUILD ? "" : "npm run build && "}node scripts/e2e/serve.mjs --port ${PORT}${fixtureArg}`,
		url: baseURL,
		reuseExistingServer: false,
		timeout: 120_000,
		stdout: "ignore",
	},
	projects: [
		{
			name: "chromium-desktop",
			use: { ...devices["Desktop Chrome"], viewport: desktopViewport },
		},
		{
			name: "chromium-phone",
			use: {
				...devices["Desktop Chrome"],
				viewport: phoneViewport,
				hasTouch: true,
				isMobile: true,
				deviceScaleFactor: 2,
			},
		},
		{
			name: "webkit-desktop",
			use: { ...devices["Desktop Safari"], viewport: desktopViewport },
		},
		{
			name: "webkit-phone",
			use: { ...devices["Desktop Safari"], viewport: phoneViewport, hasTouch: true },
		},
		{
			name: "firefox-desktop",
			use: {
				...devices["Desktop Firefox"],
				viewport: desktopViewport,
				launchOptions: firefoxLaunch,
			},
		},
		{
			name: "firefox-phone",
			use: {
				...devices["Desktop Firefox"],
				viewport: phoneViewport,
				hasTouch: true,
				launchOptions: firefoxLaunch,
			},
		},
	],
});
