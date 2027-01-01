/**
 * Shell-surface drivers of the Playwright gates: the page's public UI
 * surfaces (search box, disclosures, bottom sheet, legend, bus switch)
 * and the reads taken through them. Everything acts through public
 * interfaces only — the contract's DOM hooks
 * (orchestrator/CONTRACTS.md §5.2) and visible text — never through
 * imports from src/** or map internals.
 *
 * Split from tests/e2e/helpers.ts (the A6 helpers reorganisation, PR 1);
 * helpers.ts stays the barrel every spec imports, so no spec changes.
 * In-page observers come from scripts/e2e/lib/dom.mjs (self-contained
 * functions Playwright serialises into the page).
 */
import { expect, type Page } from "@playwright/test";
import {
	busSwitchState,
	contrastRatio,
	focusIsVisible,
	minContrastAgainst,
	overlaySnapshot,
	runningOverlayAnimations,
	shellColor,
	transitionDurations,
	uiContrast,
	visibleCount,
	visibleElements,
} from "../../../scripts/e2e/lib/dom.mjs";

/** CONTRACTS §7 floors at the opening view, per viewport. */
export const OVERVIEW_FLOORS = {
	desktop: { lgaLabels: 20, suburbLabels: 0, centresExisting: 8 },
	phone: { lgaLabels: 10, suburbLabels: 0, centresExisting: 6 },
} as const;

export const isPhone = (page: Page) =>
	(page.viewportSize()?.width ?? 1280) <= 480;

export const snapshot = (page: Page) => page.evaluate(overlaySnapshot);

/** Picks a suburb through the search box (the public selection path). */
export const searchSuburb = async (page: Page, query: string) => {
	const input = page.getByTestId("search-box").locator("input");
	await input.click();
	await input.fill(query);
	await page.keyboard.press("Enter");
};

/**
 * A shell surface by test id. Agent C renders the scope card, council
 * index and key centres in both the desktop panel and the phone sheet
 * (the inactive copy is display:none), so the test id matches two
 * elements; the visible instance is the one a visitor can use.
 */
export const surface = (page: Page, testId: string) =>
	page.getByTestId(testId).filter({ visible: true }).first();

/** Expands the phone bottom sheet when it is collapsed (the sheet holds the scope card on phones). */
export const expandSheet = async (page: Page) => {
	const sheet = page.getByTestId("bottom-sheet");
	if (!(await sheet.isVisible().catch(() => false))) return;
	const toggle = sheet.locator("button[aria-expanded]").first();
	if ((await toggle.getAttribute("aria-expanded")) === "false") {
		await toggle.click();
		await page.waitForTimeout(500);
	}
};

/**
 * Opens a disclosure surface by its test id (the shell's public hook):
 * on phones it lives inside the bottom sheet, so the sheet is expanded
 * first; then the surface's own toggle is opened.
 */
export const openSurface = async (page: Page, testId: string) => {
	let panel = surface(page, testId);
	if (!(await panel.isVisible().catch(() => false))) await expandSheet(page);
	panel = surface(page, testId);
	await expect(panel, `${testId} surface is rendered`).toBeVisible();
	const toggle = panel.locator("button[aria-expanded]").first();
	if (
		(await toggle.count()) > 0 &&
		(await toggle.getAttribute("aria-expanded")) === "false"
	) {
		await toggle.click();
		await page.waitForTimeout(300);
	}
	return panel;
};

export const countVisible = (page: Page, selector: string) =>
	page.evaluate(visibleCount, selector);

export const listVisible = (
	page: Page,
	selector: string,
	attrs: string[] = [],
) => page.evaluate(visibleElements, { selector, attrs });

export const contrastAgainst = (
	page: Page,
	selector: string,
	surface: string,
) => page.evaluate(minContrastAgainst, { selector, surface });

/**
 * Map surface tones the labels can sit on, read from the map shell's CSS
 * variables where the app defines them, with the committed contract
 * values (CONTRACTS §5.6 / the existing theme) as the floor set.
 */
export const mapSurfaces = async (page: Page): Promise<string[]> => {
	const land = await page.evaluate(shellColor, "--u-land");
	const regional = await page.evaluate(shellColor, "--u-regional-land");
	const surfaces = new Set<string>(["#ffffff", "#f7f8fa", "#eef0f3"]);
	for (const colour of [land, regional]) if (colour) surfaces.add(colour);
	return [...surfaces];
};

/* ---- the bus-route switch (CONTRACTS-DETAIL §8) ---- */

export type BusSwitchState = {
	present: boolean;
	visible: boolean;
	checked: boolean | null;
	label: string;
};

export const BUS_SWITCH_MISSING =
	'data-testid="bus-routes-switch" is not rendered — Agent C\'s legend switch (CONTRACTS-DETAIL §8) is not in this build';

/** The bus-route switch as the page shows it now. */
export const busSwitch = async (page: Page): Promise<BusSwitchState> =>
	(await page.evaluate(busSwitchState)) as BusSwitchState;

/**
 * Turns the bus-route switch to `on` (or flips it when `on` is omitted)
 * through its contract test id and waits until the page reports the new
 * state. The switch is rendered twice — in the desktop panel and in the
 * phone sheet — so the helper acts on the visible copy only; it sits in
 * the legend's scope card, a disclosure that may be closed (and, on a
 * phone, inside the collapsed sheet), which the helper opens first when
 * the switch is not reachable. Fails with the contract reference when the
 * switch is not rendered.
 */
export const toggleBusRoutes = async (
	page: Page,
	on?: boolean,
): Promise<BusSwitchState> => {
	const control = page.getByTestId("bus-routes-switch");
	if ((await control.count()) === 0) throw new Error(BUS_SWITCH_MISSING);
	const visibleControl = () => control.filter({ visible: true }).first();
	if (
		!(await visibleControl()
			.isVisible()
			.catch(() => false))
	)
		await openSurface(page, "map-legend");
	await expect(
		visibleControl(),
		"the bus-route switch is reachable (CONTRACTS-DETAIL §8: a checkbox in the legend)",
	).toBeVisible();
	const before = await busSwitch(page);
	const target = on ?? !before.checked;
	if (before.checked !== target) await visibleControl().click();
	await expect
		.poll(() => busSwitch(page).then((state) => state.checked), {
			message: `bus-routes-switch ${target ? "on" : "off"}`,
		})
		.toBe(target);
	return busSwitch(page);
};

/* ---- the dom.mjs page-state observers the gates read directly ---- */

export {
	contrastRatio,
	focusIsVisible,
	minContrastAgainst,
	runningOverlayAnimations,
	shellColor,
	transitionDurations,
	uiContrast,
};
