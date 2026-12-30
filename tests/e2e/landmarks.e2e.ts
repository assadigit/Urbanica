/**
 * Curated landmarks gates: the illustrated Top-20 landmarks are on by
 * default at the metropolitan overview (three of them), more appear as
 * the visitor zooms into the city, the map-key Landmarks row hides and
 * shows them, and searching an alias ("MCG") flies to the landmark and
 * opens its tap card. The two regional extras never render.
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

test("three landmarks show at the metropolitan overview, more in the city", async ({ page }) => {
	await openMap(page);
	await expect
		.poll(() => visibleLandmarks(page), { timeout: 20_000 })
		.toEqual(
			expect.arrayContaining(["flinders-street-station", "melbourne-cricket-ground", "luna-park"]),
		);
	const overview = await visibleLandmarks(page);
	expect(overview).toHaveLength(3);
	expect(overview).not.toContain("great-ocean-road-and-twelve-apostles");
	expect(overview).not.toContain("yarra-valley");

	await setView(page, { lng: 144.972, lat: -37.818, zoom: 11.8 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(3);
});

test("the map-key Landmarks row hides and shows the illustrations", async ({ page }) => {
	await openMap(page);
	await expect.poll(async () => (await visibleLandmarks(page)).length).toBe(3);
	const legend = page.getByTestId("map-legend");
	if (!(await legend.getByTestId("overlay-landmarks").isVisible().catch(() => false))) {
		await page.getByRole("button", { name: /map key/i }).first().click();
	}
	const toggle = legend.getByTestId("overlay-landmarks");
	await expect(toggle).toBeChecked();
	await toggle.uncheck();
	await expect.poll(async () => (await visibleLandmarks(page)).length).toBe(0);
	await toggle.check();
	await expect.poll(async () => (await visibleLandmarks(page)).length).toBe(3);
});

test("searching MCG flies to the landmark and opens its card", async ({ page }) => {
	await openMap(page);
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
