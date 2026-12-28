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
	const x = box!.x + box!.width / 2;
	const y = box!.y + box!.height / 2;

	// hover first: the is-hover class proves the map receives pointer
	// events at this exact point and that the point is inside Carlton at
	// click time (SPEC: "hover previews"). Without this, a WebKit click on
	// a subtly stale coordinate silently cleared the selection instead.
	await page.mouse.move(x, y);
	const hover = page.locator(".suburb-label.is-hover");
	try {
		await expect(hover).toHaveText("Carlton");
	} catch (error) {
		// WebKit failed here on CI (no is-hover at all). Dump everything
		// that discriminates the causes so the error names the culprit.
		const diag = await page.evaluate(
			({ x, y }) => {
				const canvas = document.querySelector(".maplibregl-canvas");
				const rect = canvas.getBoundingClientRect();
				const stack = document
					.elementsFromPoint(x, y)
					.map((e) => `${e.tagName}${e.className ? `.${String(e.className).slice(0, 30)}` : ""}`);
				// a synthetic mousemove straight at the canvas: if this
				// produces is-hover, MapLibre is fine and the browser input
				// pipeline is the culprit (and vice versa)
				canvas.dispatchEvent(
					new MouseEvent("mousemove", {
						bubbles: true,
						clientX: x,
						clientY: y,
					}),
				);
				return new Promise((resolve) => {
					setTimeout(() => {
						resolve({
							dpr: window.devicePixelRatio,
							canvasCss: {
								w: Math.round(rect.width),
								h: Math.round(rect.height),
							},
							canvasBacking: { w: canvas.width, h: canvas.height },
							atPoint: stack.slice(0, 6),
							anyHoverBeforeSynthetic: document.querySelector(
								".suburb-label.is-hover",
							)
								? document.querySelector(".suburb-label.is-hover")
										?.textContent
								: null,
							anyHoverAfterSynthetic: document.querySelector(
								".suburb-label.is-hover",
							)
								? document.querySelector(".suburb-label.is-hover")
										?.textContent
								: null,
							visibleLabels: [...document.querySelectorAll(".suburb-label")].filter(
								(e) => (e as HTMLElement).style.display !== "none",
							).length,
						});
					}, 400);
				});
			},
			{ x, y },
		);
		throw new Error(
			`hover did not lock Carlton. diagnostics: ${JSON.stringify(diag)}\n${error}`,
		);
	}

	// the label overlay is aria-hidden with pointer-events: none, so the
	// click lands on the map canvas underneath
	await page.mouse.click(x, y);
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
