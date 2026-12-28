/**
 * Shared driver for the Playwright gates. Everything here acts through
 * public interfaces only — the zoom buttons, the search box, deep links,
 * the contract's DOM hooks (orchestrator/CONTRACTS.md §5.2) and visible
 * text — never through imports from src/map/** or map internals.
 *
 * In-page observers come from scripts/e2e/lib/dom.mjs (self-contained
 * functions Playwright serialises into the page).
 */
import { expect, type Page } from "@playwright/test";
import {
  contrastRatio,
  focusIsVisible,
  mapReady,
  minContrastAgainst,
  overlaySnapshot,
  runningOverlayAnimations,
  shellColor,
  uiContrast,
  visibleCount,
  visibleElements,
  zoomBand,
} from "../../scripts/e2e/lib/dom.mjs";

export const BANDS = ["overview", "transition", "locality", "detail"] as const;
export type Band = (typeof BANDS)[number];

/** CONTRACTS §7 floors at the opening view, per viewport. */
export const OVERVIEW_FLOORS = {
  desktop: { lgaLabels: 20, suburbLabels: 0, centresExisting: 8 },
  phone: { lgaLabels: 10, suburbLabels: 0, centresExisting: 6 },
} as const;

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) <= 480;

export const snapshot = (page: Page) => page.evaluate(overlaySnapshot);

/** Waits until the canvas is painted and the loading state is gone. */
export const waitForMap = (page: Page) =>
  expect.poll(() => page.evaluate(mapReady), { timeout: 30_000, message: "map canvas painted" }).toBe(true);

/** Waits until the map shell reports the given zoom band (CONTRACTS §5.2). */
export const waitForBand = (page: Page, band: Band, timeout = 20_000) =>
  expect
    .poll(() => page.evaluate(zoomBand), { timeout, message: `data-zoom-band = ${band}` })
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
          const band = document.querySelector('[data-testid="map"]')?.getAttribute("data-zoom-band") ?? "";
          const selected = document.querySelector(".suburb-label.is-selected");
          const transform = selected instanceof HTMLElement ? selected.style.transform : "";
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
    expect(current, "the map shell must carry data-zoom-band (CONTRACTS §5.2)").not.toBeNull();
    const index = BANDS.indexOf(current as Band);
    expect(index, `known zoom band, got "${current}"`).toBeGreaterThanOrEqual(0);
    const name = index < targetIndex ? "Zoom in" : "Zoom out";
    await page.getByRole("button", { name }).click();
    // the camera animates ~300 ms; the band is read again once it settled
    await page.waitForTimeout(400);
    await settleCamera(page, 5_000);
  }
  await waitForBand(page, target);
};

/** Picks a suburb through the search box (the public selection path). */
export const searchSuburb = async (page: Page, query: string) => {
  const input = page.getByTestId("search-box").locator("input");
  await input.click();
  await input.fill(query);
  await page.keyboard.press("Enter");
};

/** Flies to a locality and stops in the locality band — the contract's "zooming into <place>". */
export const flyToLocalityBand = async (page: Page, query: string) => {
  await searchSuburb(page, query);
  await expect
    .poll(() => page.evaluate(zoomBand), { timeout: 20_000, message: "the selection camera left the overview" })
    .not.toBe("overview");
  await settleCamera(page); // let the flight land before stepping
  await zoomToBand(page, "locality");
  await page.waitForTimeout(300); // one more placement pass at the final zoom
};

/** Reads a shipped data file through the site (the same bytes the app fetches). */
export const fetchData = async <T>(page: Page, url: string): Promise<T> => {
  const response = await page.request.get(url);
  expect(response.status(), `${url} is served`).toBe(200);
  return (await response.json()) as T;
};

/**
 * A shell surface by test id. Agent C renders the scope card, council
 * index and key centres in both the desktop panel and the phone sheet
 * (the inactive copy is display:none), so the test id matches two
 * elements; the visible instance is the one a visitor can use.
 */
export const surface = (page: Page, testId: string) => page.getByTestId(testId).filter({ visible: true }).first();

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

export const countVisible = (page: Page, selector: string) => page.evaluate(visibleCount, selector);
export const listVisible = (page: Page, selector: string, attrs: string[] = []) =>
  page.evaluate(visibleElements, { selector, attrs });

export const contrastAgainst = (page: Page, selector: string, surface: string) =>
  page.evaluate(minContrastAgainst, { selector, surface });

export {
  contrastRatio,
  focusIsVisible,
  minContrastAgainst,
  runningOverlayAnimations,
  shellColor,
  uiContrast,
  zoomBand,
};

/** Any uncaught page error fails the test that was running (the existing suites' pattern). */
export const failOnPageError = (page: Page) => {
  page.on("pageerror", (error) => {
    throw new Error(`page error: ${error.message}`);
  });
};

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
