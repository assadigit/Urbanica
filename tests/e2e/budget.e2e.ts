/**
 * Main-content budget (docs/SPEC.md "Quality gates"): the main content
 * must be up within 6 s on the Lighthouse mid-range-phone profile.
 *
 * Main content is operationalised as the map canvas with at least 20
 * suburb names on screen — "a first-time visitor on a phone can find any
 * suburb and see where it sits".
 *
 * Mid-range phone is emulated with the Lighthouse mobile presets on
 * Chromium: 4x CPU throttling and Slow 4G (1.6 Mbps down, 150 ms RTT).
 * The page is served with gzip (scripts/e2e/serve.mjs) like the real
 * Cloudflare deploy, so the wire sizes are the ones users pay for.
 *
 * The 6 s bar (owner decisions, 28 December 2026, recorded in SPEC and
 * docs/progress/A.md session 5) replaces the original 2.5 s: the
 * MapLibre bundle is ~535 KB gzip ≈ 2.7 s of wire time on this profile
 * before any data or CPU work, so ~3.2 s is the physical floor and 2.5 s
 * was unreachable; and GitHub runners add ±10 % noise (the same code
 * measured 4664–5162 ms, with 5162 failing a 5 s bar on its first run),
 * so the bar needs headroom above the slowest healthy runner. Everything
 * else about the gate is unchanged — same profile, same
 * operationalisation — so regressions like the double suburbs fetch
 * (~1 s) or the sequential water/parks/streets chain (~2.5 s) still turn
 * it red.
 */
import { expect, test } from "@playwright/test";

test.beforeEach(({ browserName }, testInfo) => {
	test.skip(
		browserName !== "chromium" || testInfo.project.name !== "chromium-phone",
		"the budget runs on Chromium at phone size with CDP throttling",
	);
});

test("main content is within 6 s on the Lighthouse mid-range phone profile", async ({
	page,
	context,
	browserName,
}, testInfo) => {
	// Lighthouse mobile: 4x CPU, Slow 4G
	const cdp = await context.newCDPSession(page);
	await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
	await cdp.send("Network.enable");
	await cdp.send("Network.emulateNetworkConditions", {
		offline: false,
		latency: 150,
		downloadThroughput: (1.6 * 1024 * 1024) / 8,
		uploadThroughput: (750 * 1024) / 8,
	});
	expect(browserName).toBe("chromium");

	await page.goto("/", { waitUntil: "commit" });
	await page.waitForFunction(
		() => {
			const canvas = document.querySelector(".maplibregl-canvas");
			if (!canvas) return false;
			const labels = [...document.querySelectorAll(".suburb-label")].filter(
				(e) => (e as HTMLElement).style.display !== "none",
			);
			return labels.length >= 20;
		},
		null,
		{ timeout: 60_000, polling: 100 },
	);

	// performance.now() is ms since navigation start
	const ms = await page.evaluate(() => performance.now());
	testInfo.annotations.push({
		type: "note",
		description: `main content reached in ${Math.round(ms)} ms (budget 6000 ms)`,
	});
	console.log(`[budget] main content reached in ${Math.round(ms)} ms`);
	expect(
		Math.round(ms),
		`main content took ${Math.round(ms)} ms, budget is 6000 ms — see docs/SPEC.md "Quality gates"`,
	).toBeLessThan(6000);
});
