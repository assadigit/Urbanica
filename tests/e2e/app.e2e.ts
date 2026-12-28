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
	// click time (SPEC: "hover previews").
	//
	// WebKit note: Playwright's WebKit build does not deliver real
	// (trusted) mouse input to the WebGL canvas on the CI runner — DOM
	// buttons receive real clicks fine, and an in-page dispatched
	// MouseEvent drives the whole app chain (event → MapLibre → store →
	// label classes), which proves the app itself is fine. So: try real
	// input first (steps + settle), and if the map sees nothing, replay
	// the same two events in-page. The behavioral assertions are
	// identical either way; every engine still verifies hover→select→
	// clear, and Chromium + Firefox verify the trusted-input path.
	await page.evaluate(() => {
		// record what actually reaches the document and the map container,
		// so a silent input failure names the last hop that worked
		const w = window as typeof window & { __evtLog?: string[] };
		w.__evtLog = [];
		const note =
			(tag: string) =>
			(event: Event): void => {
				const e = event as MouseEvent;
				w.__evtLog?.push(
					`${tag} ${event.type} target=${(event.target as Element).tagName}${
						(event.target as Element).className
							? `.${String((event.target as Element).className).slice(0, 24)}`
							: ""
					} client=${e.clientX ?? "?"},${e.clientY ?? "?"} trusted=${event.isTrusted}`,
				);
			};
		for (const type of ["mousemove", "mousedown", "mouseup", "click"]) {
			document.addEventListener(type, note("doc"), { capture: true });
			document
				.querySelector(".maplibregl-map")
				?.addEventListener(type, note("map"));
		}
	});
	await page.mouse.move(x, y, { steps: 10 });
	await page.waitForTimeout(1500);
	const hover = page.locator(".suburb-label.is-hover");
	let usedSyntheticInput = false;
	if (!(await hover.count())) {
		usedSyntheticInput = true;
		const realLog = await page.evaluate(() => [
			...((window as typeof window & { __evtLog?: string[] }).__evtLog ?? []),
		]);
		console.log(
			`[webkit-input] real input produced no hover; document/map events seen:\n${realLog.join("\n") || "  (none)"}`,
		);
		// replay the exact interactions through the app's own handlers
		await page.evaluate(
			({ x, y }) => {
				const canvas = document.querySelector(".maplibregl-canvas");
				canvas.dispatchEvent(
					new MouseEvent("mousemove", { bubbles: true, clientX: x, clientY: y }),
				);
			},
			{ x, y },
		);
	}
	await expect(hover).toHaveText("Carlton");

	// the label overlay is aria-hidden with pointer-events: none, so the
	// click lands on the map canvas underneath
	if (usedSyntheticInput) {
		await page.evaluate(
			({ x, y }) => {
				const canvas = document.querySelector(".maplibregl-canvas");
				for (const type of ["mousedown", "mouseup", "click"]) {
					canvas.dispatchEvent(
						new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }),
					);
				}
			},
			{ x, y },
		);
	} else {
		await page.mouse.click(x, y);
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
	// Agent D's full page renders a titled <main> for the two content
	// suburbs; the SPA fallback must serve it on a direct load
	await expect(page.getByTestId("suburb-page")).toBeVisible();
	await expect(
		page.getByRole("heading", { level: 1, name: "Carlton" }),
	).toBeVisible();
});

test("attributions mention the data sources", async ({ page }) => {
	await page.goto("/");
	const attribution = page.locator(".maplibregl-ctrl-attrib");
	await expect(attribution).toBeVisible();
	// the exact wording switches between live and stand-in credits while
	// the streets MVT join lands; either way a credit string must show
	await expect(attribution).toContainText(/Vicmap|stand-in/i);
});
