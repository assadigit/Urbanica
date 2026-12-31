import { expect, test } from "@playwright/test";
import { expandSheet, openOverview, searchSuburb, waitForMap } from "./helpers";

test("opening view is the minimum zoom: zoom-out disabled, map cannot go further out", async ({ page }) => {
  await openOverview(page);
  const zoomOut = page.getByRole("button", { name: "Zoom out" });
  await expect(zoomOut).toBeDisabled();
  const zooms = await page.evaluate(() => {
    const map = (window as unknown as { __urbanicaMap: { getZoom(): number; getMinZoom(): number; setZoom(z: number): void } }).__urbanicaMap;
    const before = map.getZoom(); const min = map.getMinZoom();
    map.setZoom(min - 2);
    return { before, min, after: map.getZoom() };
  });
  expect(Math.abs(zooms.before - zooms.min)).toBeLessThan(0.05);
  expect(zooms.after).toBeGreaterThanOrEqual(zooms.min - 0.001);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(zoomOut).toBeEnabled();
});

test("legend floats bottom-right without coverage group; no leader-line artifacts; outside label wording", async ({ page }) => {
  await openOverview(page);
  const legend = page.getByTestId("map-legend");
  await expect(legend).toBeVisible();
  await expect(legend).not.toContainText("Coverage and centres");
  await expect(page.locator(".lga-leader-line")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Outside MVP coverage");
  const locks = page.locator('[aria-label="Outside metropolitan Melbourne"]');
  if ((await locks.count()) > 0) await expect(locks.first()).toContainText("Outside metropolitan Melbourne");
});

test("rent tile label and credits behind information disclosure", async ({ page }) => {
  await page.goto("/");
  await waitForMap(page);
  await searchSuburb(page, "carlton");
  await expect(page.locator("body")).toContainText("Rent");
  await expect(page.locator("body")).not.toContainText("Affordability");
  await expandSheet(page);
  const info = page.getByRole("button", { name: "Data sources & credits" }).filter({ visible: true }).first();
  await expect(info).toBeVisible();
  await expect(info).toHaveAttribute("aria-expanded", "false");
  await info.click();
  await expect(info).toHaveAttribute("aria-expanded", "true");
});

test("socio-economic profile: stars row, layer off by default, legend bands when on", async ({ page }) => {
  await page.goto("/");
  await waitForMap(page);
  await searchSuburb(page, "toorak");
  await expandSheet(page);
  const profile = page.getByTestId("socio-economic-profile").filter({ visible: true }).first();
  await expect(profile).toContainText("Socio-economic profile");
  await expect(profile).toContainText("Upper-income");
  // Row is heading + stars + grade only: no subtitle, numbers or fifth wording.
  await expect(profile).not.toContainText("Income, education, occupation & housing · ABS 2021");
  await expect(profile).not.toContainText("5 / 5 · decile 10/10");
  await expect(profile).not.toContainText("Highest fifth nationally");
  await expect(page.locator("body")).not.toContainText("old money");
  await expect(page.locator("body")).not.toContainText("Upper-class");
  // Heading stays on one line (no Socio-/economic/profile stacking).
  const title = profile.locator(".u-seifa-title");
  const titleBox = await title.boundingBox();
  const titleFont = await title.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(titleBox).not.toBeNull();
  expect(titleBox?.height ?? 999).toBeLessThan(titleFont * 2.2);
  expect(await title.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("nowrap");
  // Explanation and numbers live behind the information icon.
  await profile.getByRole("button", { name: "About the socio-economic profile" }).click();
  await expect(profile).toContainText("income, education, occupation and housing in the 2021 Census");
  await expect(profile).toContainText("5 / 5 · decile 10/10");
  await expect(profile).toContainText("Highest fifth nationally");
  const sheet = page.getByTestId("bottom-sheet");
  if (await sheet.isVisible().catch(() => false)) {
    const sheetToggle = sheet.locator("button[aria-expanded]").first();
    if ((await sheetToggle.getAttribute("aria-expanded")) === "true") await sheetToggle.click();
  }
  const legend = page.getByTestId("map-legend");
  if ((await legend.getAttribute("data-open")) !== "true") {
    await legend.getByRole("button", { name: /Map key/ }).click();
  }
  const toggle = page.getByTestId("seifa-switch");
  await expect(toggle).not.toBeChecked();
  await expect(legend).not.toContainText("Upper-income · deciles 9–10");
  await toggle.check();
  await expect(legend).toContainText("Upper-income · deciles 9–10");
  await expect(legend).toContainText("Lower-income · 1–2");
  await expect(legend).toContainText("Relative to Australian suburbs · ABS SEIFA IRSAD");
  await page.waitForFunction(() => {
    const map = (window as unknown as { __urbanicaMap?: { getLayer(id: string): unknown } }).__urbanicaMap;
    return Boolean(map?.getLayer("socio-economic-profile-fill"));
  });
});

test("land-use character: composition row, layer off by default, one choropleth at a time", async ({ page }) => {
  await page.goto("/");
  await waitForMap(page);
  await searchSuburb(page, "toorak");
  await expandSheet(page);
  const row = page.getByTestId("land-use-character").filter({ visible: true }).first();
  await expect(row).toContainText("Land-use character");
  await expect(row).toContainText("Mostly residential");
  await expect(row).toContainText("Residential 88%");
  await expect(row).not.toContainText("★");
  const title = row.locator(".u-landuse-title");
  const titleBox = await title.boundingBox();
  const titleFont = await title.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(titleBox).not.toBeNull();
  expect(titleBox?.height ?? 999).toBeLessThan(titleFont * 2.2);
  expect(await title.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("nowrap");
  await row.getByRole("button", { name: "About the land-use character" }).click();
  await expect(row).toContainText("Planning zones show what use is permitted, not what is there now");
  await expect(row).toContainText("half residential, half commercial");
  const sheet = page.getByTestId("bottom-sheet");
  if (await sheet.isVisible().catch(() => false)) {
    const sheetToggle = sheet.locator("button[aria-expanded]").first();
    if ((await sheetToggle.getAttribute("aria-expanded")) === "true") await sheetToggle.click();
  }
  const legend = page.getByTestId("map-legend");
  if ((await legend.getAttribute("data-open")) !== "true") {
    await legend.getByRole("button", { name: /Map key/ }).click();
  }
  const landUseToggle = page.getByTestId("land-use-switch");
  const seifaToggle = page.getByTestId("seifa-switch");
  await expect(landUseToggle).not.toBeChecked();
  await expect(seifaToggle).not.toBeChecked();
  await expect(legend).not.toContainText("Mostly residential");
  await landUseToggle.check();
  await expect(legend).toContainText("Mostly residential");
  await expect(legend).toContainText("Mostly commercial");
  await expect(legend).toContainText("Mostly green");
  await expect(legend).toContainText("Planning zones · Vicmap");
  await page.waitForFunction(() => {
    const map = (window as unknown as { __urbanicaMap?: { getLayer(id: string): unknown } }).__urbanicaMap;
    return Boolean(map?.getLayer("land-use-character-fill"));
  });
  // Switching choropleths swaps the legend and the map layer.
  await seifaToggle.check();
  await expect(landUseToggle).not.toBeChecked();
  await expect(legend).not.toContainText("Mostly residential");
  await expect(legend).toContainText("Upper-income · deciles 9–10");
  await page.waitForFunction(() => {
    const map = (window as unknown as { __urbanicaMap?: { getLayer(id: string): unknown } }).__urbanicaMap;
    return Boolean(map?.getLayer("socio-economic-profile-fill")) && !map?.getLayer("land-use-character-fill");
  });
});

test("no horizontal scroll in suburb panel/sheet or legend (Mount Cottrell regression)", async ({ page }) => {
  // Three suburbs on one page load: reloading + waiting for the map per
  // suburb timed out on WebKit CI (45 s test budget).
  test.setTimeout(120_000);
  await page.goto("/");
  await waitForMap(page);
  for (const suburb of ["mount cottrell", "toorak", "koo wee rup north"]) {
    await searchSuburb(page, suburb);
    await expandSheet(page);
    const profile = page.getByTestId("socio-economic-profile").filter({ visible: true }).first();
    await expect(profile).toBeVisible();
    const landUse = page.getByTestId("land-use-character").filter({ visible: true }).first();
    await expect(landUse).toBeVisible();
    await expect(landUse).toContainText("Land-use character");
    const walkability = page.getByTestId("walkability").filter({ visible: true }).first();
    await expect(walkability).toBeVisible();
    await expect(walkability).toContainText("Walkability");
    const report = await page.evaluate(() => {
      const visible = (el: Element | null): el is HTMLElement =>
        el instanceof HTMLElement && el.getClientRects().length > 0;
      const profileEl = [...document.querySelectorAll('[data-testid="socio-economic-profile"]')].find(visible);
      const container =
        profileEl?.closest(".u-panel, .u-sheet, .u-page-inner") ??
        document.querySelector(".u-panel, .u-sheet");
      const legend = document.querySelector('[data-testid="map-legend"]');
      const legendLabel = legend?.querySelector('[data-entry="seifa-switch"] .u-switch-label > span');
      const landUseEl = [...document.querySelectorAll('[data-testid="land-use-character"]')].find(visible);
      const landUseLegendLabel = legend?.querySelector('[data-entry="land-use-switch"] .u-switch-label > span');
      const walkEl = [...document.querySelectorAll('[data-testid="walkability"]')].find(visible);
      const walkLegendLabel = legend?.querySelector('[data-entry="walkability-switch"] .u-switch-label > span');
      const box = (el: Element | null | undefined) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, width: r.width, height: r.height };
      };
      const style = (el: Element | null | undefined) => (el ? getComputedStyle(el) : null);
      return {
        docScrollWidth: document.documentElement.scrollWidth,
        docClientWidth: document.documentElement.clientWidth,
        container: visible(container)
          ? {
              scrollWidth: container.scrollWidth,
              clientWidth: container.clientWidth,
              overflowX: style(container)?.overflowX,
              box: box(container),
            }
          : null,
        profile: box(profileEl),
        title: box(profileEl?.querySelector(".u-seifa-title")),
        stars: box(profileEl?.querySelector(".u-stars")),
        grade: box(profileEl?.querySelector(".u-seifa-grade")),
        legend: box(legend),
        legendLabel: box(legendLabel),
        landUse: box(landUseEl),
        landUseTitle: box(landUseEl?.querySelector(".u-landuse-title")),
        landUseGrade: box(landUseEl?.querySelector(".u-landuse-grade")),
        landUseBar: box(landUseEl?.querySelector(".u-landuse-bar")),
        landUseParts: box(landUseEl?.querySelector(".u-landuse-parts")),
        landUseLegendLabel: box(landUseLegendLabel),
        walkability: box(walkEl),
        walkTitle: box(walkEl?.querySelector(".u-walk-title")),
        walkGrade: box(walkEl?.querySelector(".u-walk-grade, .u-walk-missing")),
        walkLegendLabel: box(walkLegendLabel),
        walkLegendLabelWhiteSpace: style(walkLegendLabel)?.whiteSpace,
        walkLegendLabelLineHeight: walkLegendLabel ? Number.parseFloat(style(walkLegendLabel)?.lineHeight ?? "0") : 0,
        landUseLegendLabelWhiteSpace: style(landUseLegendLabel)?.whiteSpace,
        landUseLegendLabelLineHeight: landUseLegendLabel ? Number.parseFloat(style(landUseLegendLabel)?.lineHeight ?? "0") : 0,
        legendLabelWhiteSpace: style(legendLabel)?.whiteSpace,
        legendLabelLineHeight: legendLabel ? Number.parseFloat(style(legendLabel)?.lineHeight ?? "0") : 0,
      };
    });
    expect(report.docScrollWidth, `${suburb}: document horizontal overflow`).toBeLessThanOrEqual(
      report.docClientWidth + 1,
    );
    expect(report.container, `${suburb}: panel/sheet present`).not.toBeNull();
    expect(report.container?.scrollWidth ?? 9999, `${suburb}: panel/sheet horizontal scroll`).toBeLessThanOrEqual(
      (report.container?.clientWidth ?? 0) + 1,
    );
    // Profile row, stars and grade fully inside the panel/sheet bounds.
    for (const part of [report.profile, report.title, report.stars, report.grade, report.landUse, report.landUseTitle, report.landUseGrade, report.landUseBar, report.landUseParts, report.walkability, report.walkTitle, report.walkGrade]) {
      if (!part || !report.container?.box) continue;
      expect(part.left).toBeGreaterThanOrEqual(report.container.box.left - 1);
      expect(part.right).toBeLessThanOrEqual(report.container.box.right + 1);
    }
    // Legend: socio-economic switch label on one line, inside the legend.
    if (report.legend && report.legendLabel && report.legend.width > 120) {
      expect(report.legendLabelWhiteSpace).toBe("nowrap");
      expect(report.legendLabel.height).toBeLessThanOrEqual(report.legendLabelLineHeight * 1.6);
      expect(report.legendLabel.right).toBeLessThanOrEqual(report.legend.right + 1);
      expect(report.landUseLegendLabelWhiteSpace).toBe("nowrap");
      expect(report.landUseLegendLabel?.height ?? 999).toBeLessThanOrEqual(report.landUseLegendLabelLineHeight * 1.6);
      expect(report.landUseLegendLabel?.right ?? 9999).toBeLessThanOrEqual(report.legend.right + 1);
      expect(report.walkLegendLabelWhiteSpace).toBe("nowrap");
      expect(report.walkLegendLabel?.height ?? 999).toBeLessThanOrEqual(report.walkLegendLabelLineHeight * 1.6);
      expect(report.walkLegendLabel?.right ?? 9999).toBeLessThanOrEqual(report.legend.right + 1);
    }
  }
});

test("walkability: stars row, layer off by default, one choropleth at a time", async ({ page }) => {
  // Three choropleth switches with map-layer waits: slow on WebKit CI.
  test.setTimeout(120_000);
  await page.goto("/");
  await waitForMap(page);
  await searchSuburb(page, "carlton");
  await expandSheet(page);
  const row = page.getByTestId("walkability").filter({ visible: true }).first();
  await expect(row).toContainText("Walkability");
  await expect(row).toContainText("Exceptionally walkable");
  // Row is heading + stars + grade only: no numbers until the ⓘ opens.
  await expect(row).not.toContainText("/ 100");
  await expect(row).not.toContainText("Daily destinations");
  const title = row.locator(".u-walk-title");
  const titleBox = await title.boundingBox();
  const titleFont = await title.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(titleBox).not.toBeNull();
  expect(titleBox?.height ?? 999).toBeLessThan(titleFont * 2.2);
  expect(await title.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("nowrap");
  await row.getByRole("button", { name: "About walkability" }).click();
  await expect(row).toContainText("800 m");
  await expect(row).toContainText("Daily destinations");
  await expect(row).toContainText("measures access, not safety");
  const sheet = page.getByTestId("bottom-sheet");
  if (await sheet.isVisible().catch(() => false)) {
    const sheetToggle = sheet.locator("button[aria-expanded]").first();
    if ((await sheetToggle.getAttribute("aria-expanded")) === "true") await sheetToggle.click();
  }
  const legend = page.getByTestId("map-legend");
  if ((await legend.getAttribute("data-open")) !== "true") {
    await legend.getByRole("button", { name: /Map key/ }).click();
  }
  const walkToggle = page.getByTestId("walkability-switch");
  const seifaToggle = page.getByTestId("seifa-switch");
  const landUseToggle = page.getByTestId("land-use-switch");
  await expect(walkToggle).not.toBeChecked();
  await expect(legend).not.toContainText("Exceptionally walkable");
  await walkToggle.check();
  await expect(legend).toContainText("Exceptionally walkable");
  await expect(legend).toContainText("Car-reliant");
  await expect(legend).toContainText("Not rated — few residents");
  await expect(legend).toContainText("Daily needs within 800 m");
  // Legend grade labels stay on one line inside the legend.
  const gradeLabel = legend.locator('[data-entry="walkability-exceptionally"] > span:last-child');
  const gradeBox = await gradeLabel.boundingBox();
  const gradeLineHeight = await gradeLabel.evaluate((el) =>
    Number.parseFloat(getComputedStyle(el).lineHeight),
  );
  expect(gradeBox).not.toBeNull();
  expect(gradeBox?.height ?? 999).toBeLessThanOrEqual(gradeLineHeight * 1.6);
  await page.waitForFunction(() => {
    const map = (window as unknown as { __urbanicaMap?: { getLayer(id: string): unknown } }).__urbanicaMap;
    return Boolean(map?.getLayer("walkability-fill"));
  });
  // Switching choropleths swaps the legend and the map layer (three ways).
  await seifaToggle.check();
  await expect(walkToggle).not.toBeChecked();
  await expect(legend).not.toContainText("Exceptionally walkable");
  await page.waitForFunction(() => {
    const map = (window as unknown as { __urbanicaMap?: { getLayer(id: string): unknown } }).__urbanicaMap;
    return Boolean(map?.getLayer("socio-economic-profile-fill")) && !map?.getLayer("walkability-fill");
  });
  await walkToggle.check();
  await expect(seifaToggle).not.toBeChecked();
  await landUseToggle.check();
  await expect(walkToggle).not.toBeChecked();
  await page.waitForFunction(() => {
    const map = (window as unknown as { __urbanicaMap?: { getLayer(id: string): unknown } }).__urbanicaMap;
    return Boolean(map?.getLayer("land-use-character-fill")) && !map?.getLayer("walkability-fill");
  });
});

test("Melbourne boundary overlays: off by default, the switches draw and hide the boundary layers", async ({ page }) => {
  await page.goto("/");
  await waitForMap(page);
  const legend = page.getByTestId("map-legend");
  if ((await legend.getAttribute("data-open")) !== "true") {
    await legend.getByRole("button", { name: /Map key/ }).click();
  }
  /* the two switches sit in their own group under the detail rows, off
     by default (the owner's "off - on by toggle"): the calm map opens
     clean, and neither note row is rendered */
  const city = page.getByTestId("overlay-melbourne-city");
  const greater = page.getByTestId("overlay-greater-melbourne");
  await expect(legend).toContainText("Melbourne boundaries");
  await expect(city).not.toBeChecked();
  await expect(greater).not.toBeChecked();
  await expect(legend).not.toContainText("The City of Melbourne council boundary");

  /* the layers' runtime visibility follows the switches through the
     rebuilt style (the §9 mechanism), and the base map's own outlines —
     the always-drawn perimeter and the central-city grid — never move */
  const visibility = (ids: string[]) =>
    page.evaluate((layerIds) => {
      const map = (window as unknown as { __urbanicaMap: { getLayoutProperty(id: string, prop: string): string | undefined } }).__urbanicaMap;
      const out: Record<string, string> = {};
      for (const id of layerIds) out[id] = map.getLayoutProperty(id, "visibility") ?? "visible";
      return out;
    }, ids);
  const boundaryIds = [
    "melbourne-boundary-fill",
    "melbourne-boundary-casing",
    "melbourne-boundary-outline",
    "metro-emphasis-fill",
    "metro-emphasis-outline",
  ];
  const base = ["metro-perimeter", "central-city-outline"];
  expect(await visibility(boundaryIds)).toEqual({
    "melbourne-boundary-fill": "none",
    "melbourne-boundary-casing": "none",
    "melbourne-boundary-outline": "none",
    "metro-emphasis-fill": "none",
    "metro-emphasis-outline": "none",
  });

  /* switching the City of Melbourne on draws exactly its boundary — the
     official lga-343 polygon, never its neighbours — and its note */
  await city.check();
  await expect(legend).toContainText("The City of Melbourne council boundary");
  const cityOn = await visibility([...boundaryIds, ...base]);
  expect(cityOn["melbourne-boundary-fill"]).toBe("visible");
  expect(cityOn["melbourne-boundary-outline"]).toBe("visible");
  expect(cityOn["metro-emphasis-fill"]).toBe("none");
  /* Greater Melbourne is independent: the heavier perimeter and the
     metropolitan tint, the base perimeter untouched beneath them */
  await greater.check();
  const bothOn = await visibility([...boundaryIds, ...base]);
  expect(bothOn["metro-emphasis-fill"]).toBe("visible");
  expect(bothOn["metro-emphasis-outline"]).toBe("visible");
  expect(bothOn["metro-perimeter"]).toBe("visible");
  expect(bothOn["central-city-outline"]).toBe("visible");

  /* switching both off hides exactly the five overlay layers again */
  await city.uncheck();
  await greater.uncheck();
  await expect(legend).not.toContainText("The City of Melbourne council boundary");
  expect(await visibility(boundaryIds)).toEqual({
    "melbourne-boundary-fill": "none",
    "melbourne-boundary-casing": "none",
    "melbourne-boundary-outline": "none",
    "metro-emphasis-fill": "none",
    "metro-emphasis-outline": "none",
  });
  expect(await visibility(base)).toEqual({ "metro-perimeter": "visible", "central-city-outline": "visible" });
});
