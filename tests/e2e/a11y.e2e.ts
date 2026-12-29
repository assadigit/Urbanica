/**
 * Accessibility gates for the geographic-integrity pack (CONTRACTS §6
 * "Targets", spec.md §10 "Accessibility and motion", docs/UI-UX-LAWS.md
 * §7) — automated checks that need no new dependency:
 *
 *  - accessible names of controls through getByRole (zoom, search,
 *    sheet, scope card, council index, key centres);
 *  - visible focus reached by keyboard (Tab) — outline or box shadow on
 *    the focused control;
 *  - touch targets ≥ 44 px on phone for zoom buttons, the sheet toggle,
 *    the scope card toggle, list entries and centre markers;
 *  - text contrast computed from computed styles: UI text against its
 *    opaque surface (the way axe does it), map labels against the map's
 *    land tone — WCAG 2.2 AA needs 4.5:1 for text this size;
 *  - prefers-reduced-motion: the overview still meets its label floors,
 *    zoom buttons still change the band, and no overlay animation runs.
 *
 * Selector policy: the contract's DOM hooks (§5.2) and the shell's
 * public test ids / accessible names. No application internals.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  contrastAgainst,
  countVisible,
  expandSheet,
  failOnPageError,
  flyToLocalityBand,
  isPhone,
  listVisible,
  mapSurfaces,
  OVERVIEW_FLOORS,
  runningOverlayAnimations,
  snapshot,
  surface,
  uiContrast,
  waitForBand,
  waitForMap,
  zoomToBand,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
});

const openOverview = async (page: Page) => {
  await page.goto("/");
  await waitForMap(page);
  await waitForBand(page, "overview");
  const floors = isPhone(page) ? OVERVIEW_FLOORS.phone : OVERVIEW_FLOORS.desktop;
  await expect
    .poll(async () => (await snapshot(page)).lgaLabels, { timeout: 30_000 })
    .toBeGreaterThanOrEqual(floors.lgaLabels);
};

test.describe("accessible names (CONTRACTS §6, spec §10)", () => {
  test("zoom, search and the sheet toggle are named controls", async ({ page }) => {
    await openOverview(page);
    await expect(page.getByRole("button", { name: "Zoom in" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Zoom out" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Search suburbs" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Skip to suburb search" })).toHaveCount(1);
    const sheet = page.getByTestId("bottom-sheet");
    if (await sheet.isVisible().catch(() => false)) {
      const toggle = sheet.locator("button[aria-expanded]").first();
      await expect(toggle, "the sheet toggle has an accessible name").not.toHaveAccessibleName("");
    }
  });

  test("the scope card, council index and key centres expose named, keyboard-operable controls", async ({ page }) => {
    await openOverview(page);
    await expandSheet(page); // on a phone the surfaces sit in the sheet body
    for (const testId of ["scope-card", "council-index", "key-centres"]) {
      const panel = surface(page, testId);
      await expect(panel, `${testId} is rendered`).toBeVisible();
      const toggle = panel.locator("button[aria-expanded]").first();
      await expect(toggle, `${testId} toggle has an accessible name`).not.toHaveAccessibleName("");
      // the shell opens some disclosures by default; keyboard operability
      // means Enter flips the state either way
      const before = await toggle.getAttribute("aria-expanded");
      await toggle.focus();
      await page.keyboard.press("Enter");
      await expect(toggle, `${testId} toggles from the keyboard`).toHaveAttribute("aria-expanded", before === "true" ? "false" : "true");
      // restore: the council index and key centres live inside the map key's body
      await page.keyboard.press("Enter");
      await expect(toggle).toHaveAttribute("aria-expanded", before ?? "true");
    }
    // the keyboard round-trip restores each disclosure to its opening
    // state; open the council index for its filter and entries
    const councilToggle = surface(page, "council-index").locator("button[aria-expanded]").first();
    if ((await councilToggle.getAttribute("aria-expanded")) === "false") await councilToggle.click();
    await expect(surface(page, "council-index").getByLabel("Filter councils"), "the council filter is a labelled input").toBeVisible();
    const entries = surface(page, "council-index").getByRole("button", { name: / on the map$/ });
    expect(await entries.count(), "council index entries are buttons").toBeGreaterThanOrEqual(31);
  });
});

test.describe("focus visibility (spec §10, UI-UX-LAWS §7)", () => {
  test("Tab reaches the zoom buttons with a visible focus indicator", async ({ page }) => {
    await openOverview(page);
    let reached = false;
    for (let step = 0; step < 40 && !reached; step++) {
      await page.keyboard.press("Tab");
      const state = await page.evaluate(() => {
        const active = document.activeElement;
        const inZoom = active instanceof Element && active.closest(".zoom-buttons") !== null;
        const style = active instanceof Element ? getComputedStyle(active) : null;
        const visible = style !== null && ((style.outlineStyle !== "none" && style.outlineStyle !== "hidden" && Number.parseFloat(style.outlineWidth) > 0) || (style.boxShadow !== undefined && style.boxShadow !== "none"));
        return { inZoom, visible, tag: active?.tagName ?? "" };
      });
      if (state.inZoom) {
        reached = true;
        expect(state.visible, "the focused zoom button shows an outline or box shadow").toBe(true);
      }
    }
    expect(reached, "Tab reached the zoom buttons").toBe(true);
  });
});

test.describe("touch targets ≥ 44 px on phone (CONTRACTS §5.2, §6)", () => {
  test.skip(({ hasTouch }) => !hasTouch, "phone-size gate");

  test("zoom buttons, sheet toggle, scope toggle, list entries and centre markers are at least 44×44", async ({ page }) => {
    await openOverview(page);
    const tooSmall: string[] = [];
    const check = (label: string, box: { width: number; height: number } | null) => {
      if (!box) tooSmall.push(`${label}: no box`);
      else if (box.width < 44 || box.height < 44) tooSmall.push(`${label}: ${box.width.toFixed(1)}×${box.height.toFixed(1)}`);
    };
    // markers first: expanding the sheet below would cover them
    for (const marker of await listVisible(page, ".centre-marker[data-centre-id]", ["data-centre-id"])) {
      check(`centre marker ${marker.attrs["data-centre-id"]}`, marker.box);
    }
    for (const name of ["Zoom in", "Zoom out", "Metropolitan view"]) check(name, await page.getByRole("button", { name }).boundingBox());
    const sheet = page.getByTestId("bottom-sheet");
    if (await sheet.isVisible().catch(() => false)) {
      const toggle = sheet.locator("button[aria-expanded]").first();
      check("sheet toggle", await toggle.boundingBox());
      if ((await toggle.getAttribute("aria-expanded")) === "false") {
        await toggle.click();
        await page.waitForTimeout(500);
      }
    }

    const scope = surface(page, "scope-card");
    if (await scope.isVisible().catch(() => false)) {
      check("scope card toggle", await scope.locator("button[aria-expanded]").first().boundingBox());
      await scope.locator("button[aria-expanded]").first().click();
      await page.waitForTimeout(300);
    }
    for (const testId of ["council-index", "key-centres"]) {
      const panel = surface(page, testId);
      if (!(await panel.isVisible().catch(() => false))) continue;
      const toggle = panel.locator("button[aria-expanded]").first();
      if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
      await page.waitForTimeout(300);
      const entries = await listVisible(page, `[data-testid="${testId}"] button`);
      for (const entry of entries.slice(0, 6)) check(`${testId} entry "${entry.text.slice(0, 24)}"`, entry.box);
    }
    expect(tooSmall, "targets under 44 px").toEqual([]);
  });
});

test.describe("contrast — WCAG 2.2 AA (CONTRACTS §6, spec §10)", () => {
  test("map labels reach 4.5:1 against the map's land tone; the callout against its own pill", async ({ page }) => {
    await openOverview(page);
    const surfaces = await mapSurfaces(page);
    const results: string[] = [];
    for (const selector of [".lga-label[data-lga-id]", ".centre-label[data-centre-id]"]) {
      for (const surface of surfaces) {
        const ratio = await contrastAgainst(page, selector, surface);
        if (ratio !== null) results.push(`${selector} on ${surface}: ${ratio.toFixed(2)}`);
        if (ratio !== null) expect(ratio, `${selector} contrast on ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    // the callout is a navy pill with white text (round-2 palette amendment):
    // its ground is its own background, not the map — the way axe pairs text
    // with its nearest opaque surface
    const callout = await page.evaluate(uiContrast, ".cbd-callout");
    expect(callout.length, "the callout is visible and sits on an opaque pill").toBeGreaterThan(0);
    for (const item of callout) {
      results.push(`.cbd-callout on its pill ${item.surface}: ${item.ratio.toFixed(2)}`);
      expect(item.ratio, `.cbd-callout text on its own pill (${item.colour} on ${item.surface})`).toBeGreaterThanOrEqual(4.5);
    }
    await flyToLocalityBand(page, "carlton");
    for (const surface of surfaces) {
      const ratio = await contrastAgainst(page, ".suburb-label", surface);
      if (ratio !== null) expect(ratio, `.suburb-label contrast on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
    test.info().annotations.push({ type: "contrast", description: results.join("; ") });
  });

  test("UI text on white / soft-white surfaces reaches 4.5:1", async ({ page }) => {
    await openOverview(page);
    // on a phone the scope card sits inside the collapsed sheet's body
    await expandSheet(page);
    const scope = surface(page, "scope-card");
    await expect(scope, "scope card").toBeVisible();
    const toggle = scope.locator("button[aria-expanded]").first();
    if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
    await page.waitForTimeout(300);
    const measured = [
      ...(await page.evaluate(uiContrast, '[data-testid="scope-card"] li')),
      ...(await page.evaluate(uiContrast, '[data-testid="scope-card"] button')),
      ...(await page.evaluate(uiContrast, ".zoom-button")),
    ].filter((item) => Number.isFinite(item.ratio));
    expect(measured.length, "text found on opaque surfaces").toBeGreaterThan(0);
    for (const item of measured) expect(item.ratio, `"${item.text}" (${item.colour} on ${item.surface})`).toBeGreaterThanOrEqual(4.5);
  });
});

test.describe("prefers-reduced-motion (spec §10, UI-UX-LAWS §7)", () => {
  test.use({ reducedMotion: "reduce" });

  test("the overview stays complete and the zoom buttons still change the band without overlay animation", async ({ page }) => {
    await openOverview(page);
    const floors = isPhone(page) ? OVERVIEW_FLOORS.phone : OVERVIEW_FLOORS.desktop;
    const snap = await snapshot(page);
    expect(snap.lgaLabels).toBeGreaterThanOrEqual(floors.lgaLabels);
    expect(snap.suburbLabels).toBe(0);
    expect(snap.callout).not.toBeNull();
    await expect
      .poll(() => page.evaluate(runningOverlayAnimations), { timeout: 5_000, message: "no overlay animation runs under reduced motion" })
      .toBe(0);

    // one step from the opening can stay inside the overview band (§5.4:
    // the opening sits at z ≈ 8.3–9.3 desktop / 7.2–7.8 phone), so step
    // until the band changes — the camera still moves with animation off
    await zoomToBand(page, "transition");
    await page.waitForTimeout(500);
    await expect
      .poll(() => page.evaluate(runningOverlayAnimations), { timeout: 5_000, message: "no overlay animation after zooming" })
      .toBe(0);

    await flyToLocalityBand(page, "carlton");
    expect(await countVisible(page, ".suburb-label")).toBeGreaterThanOrEqual(1);
    await expect
      .poll(() => page.evaluate(runningOverlayAnimations), { timeout: 5_000, message: "no overlay animation after a fly-to" })
      .toBe(0);
  });
});
