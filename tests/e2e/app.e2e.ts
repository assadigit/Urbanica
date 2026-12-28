/**
 * Functional browser gates: the SPEC MVP loop on every engine at both
 * sizes — the map opens on inner Melbourne with real suburb names,
 * clicking locks a suburb, Escape clears, zoom buttons zoom, and a deep
 * link to a suburb page loads the app (SPA fallback).
 *
 * Selectors use the SPEC entry-point testids (`map`, `suburb-page`) and
 * the classes Agent C's label overlay exposes (`.suburb-label`,
 * `.is-selected`); they are part of the cross-agent contract recorded in
 * docs/progress notes.
 */
import { expect, test } from "@playwright/test";

/** labels the overlay currently keeps on screen */
const visibleLabels = () =>
	document.querySelectorAll(".suburb-label").length -
	[...document.querySelectorAll(".suburb-label")].filter(
		(e) => (e as HTMLElement).style.display === "none",
	).length;

const visibleLabelNames = () =>
	[...document.querySelectorAll(".suburb-label")]
		.filter((e) => (e as HTMLElement).style.display !== "none")
		.map((e) => (e.textContent ?? "").trim());

test.beforeEach(async ({ page }) => {
	// any uncaught page error fails the test that was running
	page.on("pageerror", (error) => {
		throw new Error(`page error: ${error.message}`);
	});
});

test("opens on inner Melbourne with real suburb names", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByTestId("map")).toBeVisible();
	await expect(page.locator(".maplibregl-canvas")).toBeVisible();

	// the real data set has 489 suburbs; the stand-in has 18. Wait for the
	// real one: plenty of labels must be on screen (fewer fit on a phone).
	const isPhone = page.viewportSize()?.width === 390;
	await expect
		.poll(async () => await page.evaluate(visibleLabels), { timeout: 30_000 })
		.toBeGreaterThan(isPhone ? 8 : 60);

	const names = await page.evaluate(visibleLabelNames);
	// the two full-page suburbs sit inside the opening view
	expect(names, `opening labels: ${names.slice(0, 12).join(", ")}`).toEqual(
		expect.arrayContaining(["Carlton"]),
	);
});

test("clicking a suburb locks it; Escape clears", async ({ page }) => {
	await page.goto("/");
	await expect
		.poll(async () => await page.evaluate(visibleLabels), { timeout: 30_000 })
		.toBeGreaterThan(4);

	// exact text: plain hasText would also match "Carlton North"
	const carlton = page.locator(".suburb-label").filter({ hasText: /^Carlton$/ });
	// labels exist for all 489 suburbs but hidden ones have display:none and
	// no box — wait until Carlton's is on screen AND its position is stable
	// (the opening fitBounds moves the camera; a stale box clicks the map
	// background and clears the selection instead)
	await carlton.waitFor({ state: "visible" });
	let previous = "";
	await expect
		.poll(
			async () => {
				const t = (await carlton.evaluate((e) => e.style.transform)) ?? "";
				const stable = t !== "" && t === previous;
				previous = t;
				return stable;
			},
			{ timeout: 20_000 },
		)
		.toBe(true);
	const box = await carlton.boundingBox();
	expect(box, "Carlton label must have a box").not.toBeNull();

	// the label overlay sits above the canvas; click the canvas point where
	// the suburb is (labels are aria-hidden, pointer events pass through)
	await page.mouse.click(
		box!.x + box!.width / 2,
		box!.y + box!.height / 2,
	);
	await expect(page.locator(".suburb-label.is-selected")).toHaveText("Carlton");

	await page.keyboard.press("Escape");
	await expect(page.locator(".suburb-label.is-selected")).toHaveCount(0);
});

test("zoom buttons zoom the map and thin the labels", async ({ page }) => {
	await page.goto("/");
	await expect
		.poll(async () => await page.evaluate(visibleLabels), { timeout: 30_000 })
		.toBeGreaterThan(8);

	const before = await page.evaluate(visibleLabels);
	await page.getByRole("button", { name: "Zoom in" }).click();
	await page.getByRole("button", { name: "Zoom in" }).click();
	// zooming in makes polygons bigger on screen, so the fits-on-screen
	// check hides names that leave the viewport — the count must drop
	await expect
		.poll(async () => await page.evaluate(visibleLabels), { timeout: 15_000 })
		.toBeLessThan(before);

	await page.getByRole("button", { name: "Zoom out" }).click();
	await page.getByRole("button", { name: "Zoom out" }).click();
	await expect
		.poll(async () => await page.evaluate(visibleLabels), { timeout: 15_000 })
		.toBeGreaterThan(8);
});

test("a deep link straight to a suburb page loads the app (SPA fallback)", async ({
	page,
}) => {
	await page.goto("/suburbs/carlton");
	// attached, not visible: the skeleton <main> is empty until Agent D's
	// panel lands; the gate here is that the router + SPA fallback serve
	// the app shell for a direct load of a deep link
	await expect(page.getByTestId("suburb-page")).toBeAttached();
});

test("attributions mention the data sources", async ({ page }) => {
	await page.goto("/");
	const attribution = page.locator(".maplibregl-ctrl-attrib");
	await expect(attribution).toBeVisible();
	// the exact wording switches between live and stand-in credits while
	// the streets MVT join lands; either way a credit string must show
	await expect(attribution).toContainText(/Vicmap|stand-in/i);
});
