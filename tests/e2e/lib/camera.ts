/**
 * Camera and zoom-band drivers of the Playwright gates: opening the app,
 * waiting for the map, stepping the camera through the public zoom
 * buttons and the search box until the shell reports the wanted
 * `data-zoom-band`. Everything acts through public interfaces only
 * (orchestrator/CONTRACTS.md §5.2), never through src/map imports.
 *
 * Split from tests/e2e/helpers.ts (the A6 helpers reorganisation, PR 1);
 * helpers.ts stays the barrel every spec imports, so no spec changes.
 */
import { expect, type Page } from "@playwright/test";
import { mapReady, zoomBand } from "../../../scripts/e2e/lib/dom.mjs";
import { isPhone, OVERVIEW_FLOORS, searchSuburb, snapshot } from "./surfaces";

export const BANDS = ["overview", "transition", "locality", "detail"] as const;
export type Band = (typeof BANDS)[number];

export { zoomBand };

/** Waits until the canvas is painted and the loading state is gone. */
export const waitForMap = (page: Page) =>
	expect
		.poll(() => page.evaluate(mapReady), {
			timeout: 30_000,
			message: "map canvas painted",
		})
		.toBe(true);

/** Waits until the map shell reports the given zoom band (CONTRACTS §5.2). */
export const waitForBand = (page: Page, band: Band, timeout = 20_000) =>
	expect
		.poll(() => page.evaluate(zoomBand), {
			timeout,
			message: `data-zoom-band = ${band}`,
		})
		.toBe(band);

/**
 * Waits until the camera has stopped moving: the zoom band and the
 * selected label's transform read the same twice in a row. A software-
 * rendered engine (Firefox under Xvfb) finishes a selection flight
 * later than Chromium, and a zoom click during the flight is overridden.
 */
export const settleCamera = async (page: Page, timeout = 20_000) => {
	let previous = "";
	await expect
		.poll(
			async () => {
				const state = await page.evaluate(() => {
					const band =
						document
							.querySelector('[data-testid="map"]')
							?.getAttribute("data-zoom-band") ?? "";
					const selected = document.querySelector(".suburb-label.is-selected");
					const transform =
						selected instanceof HTMLElement ? selected.style.transform : "";
					return `${band}|${transform}`;
				});
				const settled = state === previous && state !== "";
				previous = state;
				return settled;
			},
			{ timeout, intervals: [300, 300, 300], message: "camera settled" },
		)
		.toBe(true);
};

/**
 * Steps the camera with the zoom buttons until the map shell reports the
 * wanted band. The opening view sits in the overview; a selection camera
 * usually lands in detail — both ends converge on the band in between.
 * Each click waits for the band to change (or settle) before the next
 * read. Fails when the hook is missing or the band cannot be reached in
 * `maxClicks` steps.
 */
export const zoomToBand = async (page: Page, target: Band, maxClicks = 6) => {
	const targetIndex = BANDS.indexOf(target);
	await settleCamera(page);
	for (let i = 0; i < maxClicks; i++) {
		const current = await page.evaluate(zoomBand);
		if (current === target) return;
		expect(
			current,
			"the map shell must carry data-zoom-band (CONTRACTS §5.2)",
		).not.toBeNull();
		const index = BANDS.indexOf(current as Band);
		expect(index, `known zoom band, got "${current}"`).toBeGreaterThanOrEqual(
			0,
		);
		const name = index < targetIndex ? "Zoom in" : "Zoom out";
		await page.getByRole("button", { name }).click();
		// the camera animates ~300 ms; the band is read again once it settled
		await page.waitForTimeout(400);
		await settleCamera(page, 5_000);
	}
	await waitForBand(page, target);
};

/** Flies to a locality and stops in the locality band — the contract's "zooming into <place>". */
export const flyToLocalityBand = async (page: Page, query: string) => {
	await searchSuburb(page, query);
	await expect
		.poll(() => page.evaluate(zoomBand), {
			timeout: 20_000,
			message: "the selection camera left the overview",
		})
		.not.toBe("overview");
	await settleCamera(page); // let the flight land before stepping
	await zoomToBand(page, "locality");
	await page.waitForTimeout(300); // one more placement pass at the final zoom
};

/**
 * Opens the app on the metropolitan overview and waits until the
 * council-label floor is met and the first placement passes settle.
 */
export const openOverview = async (page: Page, settleMs = 800) => {
	await page.goto("/");
	await waitForMap(page);
	await waitForBand(page, "overview");
	const floors = isPhone(page)
		? OVERVIEW_FLOORS.phone
		: OVERVIEW_FLOORS.desktop;
	await expect
		.poll(async () => (await snapshot(page)).lgaLabels, {
			timeout: 30_000,
			message: "council labels at the opening view",
		})
		.toBeGreaterThanOrEqual(floors.lgaLabels);
	await page.waitForTimeout(settleMs);
};
