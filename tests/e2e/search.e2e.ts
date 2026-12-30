/**
 * Search-everything gates (the search-index round): the combobox finds
 * every place on the map — shops, stops, streets, landmarks, parks —
 * besides the suburbs, and picking one flies there and pins the red
 * teardrop with the place's info card (the search-polish round: the
 * Australian address form, brand logos or kind glyphs). All through
 * public interfaces: the search box, the option rows, the contract's
 * test hook (window.__urbanicaMap, CONTRACTS-DETAIL §6.1) and the
 * shipped /data/search-index.json (read the same bytes the app fetches).
 */
import { expect, test, type Page } from "@playwright/test";
import {
	failOnPageError,
	fetchData,
	mapHookPresent,
	requests,
	skipWithoutMapHook,
	trackRequests,
	waitForMap,
} from "./helpers";

test.beforeEach(async ({ page }) => {
	// any uncaught page error fails the test that was running
	failOnPageError(page);
});

type SearchIndexFile = {
	kinds: string[];
	near: string[];
	streets: string[];
	entries: [string, number, number, number, number, number?, string?][];
};

/** The live camera through the hook: centre + zoom. */
const camera = (page: Page) =>
	page.evaluate(() => {
		const map = (window as typeof window & {
			__urbanicaMap?: { getCenter: () => { lng: number; lat: number }; getZoom: () => number };
		}).__urbanicaMap;
		if (!map) return null;
		const center = map.getCenter();
		return { lng: center.lng, lat: center.lat, zoom: map.getZoom() };
	});

/** Opens the app and waits until the test hook is on the page. */
const openMap = async (page: Page) => {
	await page.goto("/");
	await waitForMap(page);
	await expect.poll(() => mapHookPresent(page), { timeout: 30_000, intervals: [250, 500, 1000] }).toBe(true);
	await skipWithoutMapHook(page);
};

/**
 * Waits until the camera has landed within `tolerance` degrees of one of
 * the target points at zoom ≥ 15 (the flight animates; the place camera
 * clamps at 16).
 */
const landsOn = (page: Page, targets: { lng: number; lat: number }[], tolerance = 0.02) =>
	expect
		.poll(
			async () => {
				const view = await camera(page);
				if (view === null) return null;
				const near = targets.some(
					(target) => Math.abs(view.lng - target.lng) <= tolerance && Math.abs(view.lat - target.lat) <= tolerance,
				);
				return near && view.zoom >= 15;
			},
			{ timeout: 20_000, message: "the camera lands on the picked place at zoom ≥ 15" },
		)
		.toBe(true);

const searchInput = (page: Page) => page.getByTestId("search-box").locator("input");

test("the opening view requests no search index; focusing the box loads it once", async ({ page }) => {
	/* The index is not needed for the opening (the budget gate): no request
	   until the search box is focused, then exactly one. */
	trackRequests(page);
	await page.goto("/");
	await waitForMap(page);
	const indexRequests = () => requests(page).filter((entry) => entry.path === "/data/search-index.json");
	expect(indexRequests(), "no search-index request during the opening").toHaveLength(0);
	await searchInput(page).click();
	await expect
		.poll(() => indexRequests().length, { timeout: 10_000, message: "the search index loads on first focus" })
		.toBe(1);
});

test("picking a Costco flies there, pins the focus and leaves no suburb selected", async ({ page }) => {
	await openMap(page);
	const index = await fetchData<SearchIndexFile>(page, "/data/search-index.json");
	const costcos = index.entries
		.filter(([name]) => name.toLowerCase().startsWith("costco"))
		.map(([, , lng, lat]) => ({ lng, lat }));
	// the owner's brief: each Costco, findable — the shipped index lists ≥ 4
	expect(costcos.length).toBeGreaterThanOrEqual(4);

	await searchInput(page).click();
	await searchInput(page).fill("costco");
	const options = page.getByRole("option");
	await expect
		.poll(() => options.count(), { timeout: 10_000, message: "the Costco options load" })
		.toBeGreaterThanOrEqual(4);
	expect(await options.filter({ hasText: "Costco" }).count()).toBeGreaterThanOrEqual(4);

	await options.first().click();
	await landsOn(page, costcos);
	// the pin and its card: the first Costco of the list is the Ardeer store
	// (its street is Esmond Street), so the card reads the Australian form
	// — street, suburb VIC
	await expect(page.getByTestId("search-focus")).toBeVisible();
	await expect(page.locator(".u-focus-card-name")).toHaveText("Costco");
	const context = page.locator(".u-focus-card-context");
	await expect(context).toHaveText(/, .* VIC$/);
	await expect(context).toContainText("Ardeer");
	// the golden rule: the brand logo where the PNG has shipped, else the
	// kind's Tabler glyph (the slot is never empty)
	const brandPng = await page.evaluate(async () => {
		const response = await fetch("/brand-icons/costco.png");
		return response.ok && (response.headers.get("content-type") ?? "").startsWith("image/");
	});
	if (brandPng) {
		await expect(page.locator(".u-focus-card-icon img")).toBeVisible();
	} else {
		await expect(page.locator(".u-focus-card-icon svg")).toHaveCount(1);
	}
	await expect(page.locator(".suburb-label.is-selected")).toHaveCount(0);

	// SPEC: "Escape clears" — the pin and its card too
	await page.keyboard.press("Escape");
	await expect(page.getByTestId("search-focus")).toHaveCount(0);
});

test("picking Collins Street flies to the CBD at street level", async ({ page }) => {
	await openMap(page);
	await searchInput(page).click();
	await searchInput(page).fill("collins street");
	const option = page.getByRole("option").filter({ hasText: "Collins Street" }).first();
	await expect(option, "a Collins Street option exists").toBeVisible();
	await option.click();
	// the CBD Collins Street: [144.9672, -37.8152] — the box the spec fixed
	await expect
		.poll(
			async () => {
				const view = await camera(page);
				if (view === null) return null;
				return view.lng >= 144.93 && view.lng <= 144.98 && view.lat >= -37.83 && view.lat <= -37.8 && view.zoom >= 15;
			},
			{ timeout: 20_000, message: "the camera lands on Collins Street in the CBD at zoom ≥ 15" },
		)
		.toBe(true);
	// a street pick names the street, so the card's second line is the
	// suburb alone in the Australian form
	await expect(page.getByTestId("search-focus")).toBeVisible();
	await expect(page.locator(".u-focus-card-name")).toHaveText("Collins Street");
	await expect(page.locator(".u-focus-card-context")).toHaveText("Melbourne VIC");
});

test("an empty query still lists the suburbs (the keyboard list alternative)", async ({ page }) => {
	await openMap(page);
	await searchInput(page).click();
	await expect
		.poll(() => page.getByRole("option").count(), { timeout: 15_000, message: "the suburb list opens" })
		.toBeGreaterThan(400);
	expect(await page.getByRole("option").filter({ hasText: "Carlton" }).count()).toBeGreaterThan(0);
});
