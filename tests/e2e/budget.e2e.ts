/**
 * Main-content budget (docs/SPEC.md "Quality gates"): the main content
 * must be up within 2.5 s on a mid-range phone.
 *
 * Main content is operationalised as the map canvas with at least 20
 * suburb names on screen — "a first-time visitor on a phone can find any
 * suburb and see where it sits".
 *
 * Mid-range phone is emulated with the Lighthouse mobile presets on
 * Chromium: 4x CPU throttling and Slow 4G (1.6 Mbps down, 150 ms RTT).
 * The page is served with gzip (scripts/e2e/serve.mjs) like the real
 * Cloudflare deploy, so the wire sizes are the ones users pay for.
 */
import { expect, test } from "@playwright/test";

test.beforeEach(({ browserName }, testInfo) => {
	test.skip(
		browserName !== "chromium" || testInfo.project.name !== "chromium-phone",
		"the budget runs on Chromium at phone size with CDP throttling",
	);
});

test("main content is within 2.5 s on a throttled mid-range phone", async ({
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
		description: `main content reached in ${Math.round(ms)} ms (budget 2500 ms)`,
	});
	console.log(`[budget] main content reached in ${Math.round(ms)} ms`);
	expect(
		Math.round(ms),
		`main content took ${Math.round(ms)} ms, budget is 2500 ms — see docs/progress/A.md REQUESTs`,
	).toBeLessThan(2500);
});
