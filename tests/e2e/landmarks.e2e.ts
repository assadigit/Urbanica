/**
 * Curated landmarks gates: NO landmark shows at the opening
 * metropolitan overview (owner correction, 2026-12-31) — the first
 * illustrations appear only once zoomed to roughly a place plus its
 * surrounding suburbs (zoom 12.5), more join at street zoom (13.5),
 * the map-key Landmarks row hides and shows them, and searching an
 * alias ("MCG") from the overview flies to the landmark and opens its
 * tap card. The two regional extras never render.
 */
import { expect, test, type Page } from "@playwright/test";
import { failOnPageError, mapHookPresent, setView, skipWithoutMapHook, waitForMap } from "./helpers";

test.beforeEach(async ({ page }) => {
	failOnPageError(page);
});

const openMap = async (page: Page) => {
	await page.goto("/");
	await waitForMap(page);
	await expect
		.poll(() => mapHookPresent(page), { timeout: 30_000, intervals: [250, 500, 1000] })
		.toBe(true);
	await skipWithoutMapHook(page);
};

const visibleLandmarks = (page: Page) =>
	page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>(".landmark-marker")]
			.filter((element) => element.dataset.visible === "true")
			.map((element) => element.dataset.landmarkId),
	);

/** All 18 metropolitan markers are in the DOM once the data loads. */
const loadedLandmarks = (page: Page) =>
	page.evaluate(() => document.querySelectorAll(".landmark-marker").length);

test("no landmarks at the overview; first appear at place-plus-neighbours zoom", async ({ page }) => {
	await openMap(page);
	/* the data is loaded, yet the opening metropolitan view is clean */
	await expect.poll(() => loadedLandmarks(page), { timeout: 20_000 }).toBe(18);
	expect(await visibleLandmarks(page)).toHaveLength(0);

	/* just below the first tier, centred on the city: still none */
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 12.4 });
	await expect.poll(() => visibleLandmarks(page), { timeout: 20_000 }).toHaveLength(0);

	/* just above it: the first landmarks appear, regional extras never */
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 12.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(0);
	const first = await visibleLandmarks(page);
	expect(first).not.toContain("great-ocean-road-and-twelve-apostles");
	expect(first).not.toContain("yarra-valley");

	/* street zoom shows more of them */
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 13.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(first.length);
});

test("the map-key Landmarks row hides and shows the illustrations", async ({ page }) => {
	await openMap(page);
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 13.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(0);
	const legend = page.getByTestId("map-legend");
	if (!(await legend.getByTestId("overlay-landmarks").isVisible().catch(() => false))) {
		await page.getByRole("button", { name: /map key/i }).first().click();
	}
	const toggle = legend.getByTestId("overlay-landmarks");
	await expect(toggle).toBeChecked();
	await toggle.uncheck();
	await expect.poll(async () => (await visibleLandmarks(page)).length).toBe(0);
	await toggle.check();
	/* they come back (exact count is collision-settled, not the gate) */
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(0);
});

test("searching MCG from the overview flies to the landmark and opens its card", async ({ page }) => {
	await openMap(page);
	await expect.poll(() => loadedLandmarks(page), { timeout: 20_000 }).toBe(18);
	expect(await visibleLandmarks(page)).toHaveLength(0);
	const input = page.getByTestId("search-box").locator("input");
	await input.click();
	await input.fill("MCG");
	const option = page.getByRole("option").first();
	await expect(option).toContainText("Melbourne Cricket Ground (MCG)");
	await expect(option).toContainText("Landmark");
	await option.click();
	const card = page.locator(".landmark-card");
	await expect(card).toBeVisible({ timeout: 20_000 });
	await expect(card).toContainText("East Melbourne VIC 3002");
	await expect
		.poll(
			() =>
				page.evaluate(() => {
					const map = (window as typeof window & { __urbanicaMap?: { getZoom: () => number } })
						.__urbanicaMap;
					return map?.getZoom() ?? 0;
				}),
			{ timeout: 20_000 },
		)
		.toBeGreaterThan(15);
});

test("illustrations are about half the first shipped size and bounce in on tier arrival", async ({ page }) => {
	await openMap(page);
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 12.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(0);
	/* entrance animation armed by the tier crossing */
	await expect
		.poll(
			() =>
				page.evaluate(
					() => document.querySelectorAll(".landmark-marker.is-entering").length,
				),
			{ timeout: 5_000 },
		)
		.toBeGreaterThan(0);
	/* about 32 px tall at first appearance (was about 64 px); the
	   bounce overshoot scales to 1.08 mid-animation, so allow for it */
	const heights = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>(".landmark-marker")]
			.filter((element) => element.dataset.visible === "true")
			.map((element) => element.querySelector("img")?.getBoundingClientRect().height ?? 0),
	);
	expect(heights.length).toBeGreaterThan(0);
	for (const height of heights) expect(height).toBeLessThanOrEqual(40);
});

test("entrance bounce is disabled under prefers-reduced-motion", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await openMap(page);
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 13.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(0);
	const animationNames = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>(".landmark-marker.is-entering img")].map(
			(element) => getComputedStyle(element).animationName,
		),
	);
	for (const name of animationNames) expect(name).toBe("none");
});
