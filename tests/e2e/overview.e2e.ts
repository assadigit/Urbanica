/**
 * Map UX gates for the geographic-integrity contract
 * (orchestrator/CONTRACTS.md §5.2 DOM hooks, §5.3 zoom bands, §6
 * interface, §7 test contracts), driven only through public interfaces:
 * the zoom buttons, the search box, deep links, the contract's DOM
 * hooks and visible text. No canvas clicks and no imports from
 * src/map/** — so the same test runs on every engine.
 *
 * Floors are the contract's: they may be exceeded, never undercut
 * without a contract change (CONTRACTS §7).
 */
import { expect, test } from "@playwright/test";
import {
  around,
  countVisible,
  failOnPageError,
  fetchData,
  flyToLocalityBand,
  isPhone,
  listVisible,
  openSurface,
  OVERVIEW_FLOORS,
  project,
  sampleCanvas,
  searchSuburb,
  snapshot,
  waitForBand,
  waitForMap,
  zoomToBand,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
});

type LgaFile = { features: { properties: { lgaId: string; name: string } }[] };
type ContextFile = { features: { properties: { name: string; geometryStatus: string } }[] };
type CentresFile = { features: { properties: { centreId: string; name: string; status: string; placeType: string } }[] };

/** Opens the app on the metropolitan overview and waits for the council-label floor. */
const openOverview = async (page: import("@playwright/test").Page) => {
  await page.goto("/");
  await waitForMap(page);
  await waitForBand(page, "overview");
  const floors = isPhone(page) ? OVERVIEW_FLOORS.phone : OVERVIEW_FLOORS.desktop;
  await expect
    .poll(async () => (await snapshot(page)).lgaLabels, { timeout: 30_000, message: "council labels at the opening view" })
    .toBeGreaterThanOrEqual(floors.lgaLabels);
  await page.waitForTimeout(800); // let the first placement pass settle
};

test.describe("opening view — the metropolitan overview (CONTRACTS §5.3, §7)", () => {
  test("opens in the overview band: council labels, no locality labels, the CBD callout and centre markers", async ({ page }) => {
    await openOverview(page);
    const floors = isPhone(page) ? OVERVIEW_FLOORS.phone : OVERVIEW_FLOORS.desktop;
    const snap = await snapshot(page);
    expect(snap.band).toBe("overview");
    expect(snap.lgaLabels, "visible .lga-label[data-lga-id]").toBeGreaterThanOrEqual(floors.lgaLabels);
    expect(snap.suburbLabels, "visible .suburb-label at the overview (must be 0)").toBe(0);
    expect(snap.centresExisting, "visible .centre-marker[data-status=\"existing\"]").toBeGreaterThanOrEqual(floors.centresExisting);
    expect(snap.callout, "the .cbd-callout is visible").not.toBeNull();
    expect(snap.callout?.text, "the callout has text").not.toBe("");
  });

  test("labels, callout and markers carry the shipped data's identity (CONTRACTS §5.2)", async ({ page }) => {
    const [lgas, centres] = await Promise.all([
      fetchData<LgaFile>(page, "/data/lgas.geojson"),
      fetchData<CentresFile>(page, "/data/strategic-centres.geojson"),
    ]);
    const lgaById = new Map(lgas.features.map((f) => [f.properties.lgaId, f.properties.name]));
    await openOverview(page);

    const labels = await listVisible(page, ".lga-label[data-lga-id]", ["data-lga-id"]);
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) {
      const id = label.attrs["data-lga-id"] ?? "";
      expect(lgaById.has(id), `.lga-label data-lga-id "${id}" is an LgaProps.lgaId`).toBe(true);
      expect(label.text, `.lga-label[${id}] text is LgaProps.name`).toBe(lgaById.get(id));
    }

    const callout = await listVisible(page, ".cbd-callout", ["data-geometry-status", "data-geometry-kind"]);
    expect(callout, "exactly one visible callout").toHaveLength(1);
    // central-city-context.geojson is optional this round (CONTRACTS §5.2): a
    // polygon callout when it ships, otherwise the point anchored to the
    // strategic-centres feature with placeType "central_city"
    // the Workers SPA fallback (and scripts/e2e/serve.mjs) answers a missing file
    // with the page and 200: shipped means a JSON answer, as the app's loader reads it
    const contextResponse = await page.request.get("/data/central-city-context.geojson");
    if (contextResponse.status() === 200 && /json/.test(contextResponse.headers()["content-type"] ?? "")) {
      const context = (await contextResponse.json()) as ContextFile;
      const names = context.features.map((f) => f.properties.name);
      expect(names, "the callout text is the displayed feature's name").toContain(callout[0].text);
      const shownFeature = context.features.find((f) => f.properties.name === callout[0].text);
      expect(callout[0].attrs["data-geometry-status"], "data-geometry-status mirrors the data").toBe(shownFeature?.properties.geometryStatus);
      expect(callout[0].attrs["data-geometry-kind"], "a polygon callout").toBe("polygon");
    } else {
      const anchors = centres.features.filter((f) => f.properties.placeType === "central_city");
      expect(anchors, "the fallback needs exactly one central_city feature").toHaveLength(1);
      expect(callout[0].text, "the callout names the central-city anchor").toBe(anchors[0].properties.name);
      expect(callout[0].attrs["data-geometry-kind"], "the fallback callout is a point anchor").toBe("point");
      expect(callout[0].attrs["data-geometry-status"], "a sourced locality anchor is official source geometry").toBe("official_source");
    }

    const byId = new Map(centres.features.map((f) => [f.properties.centreId, f.properties]));
    const markers = await listVisible(page, ".centre-marker[data-centre-id]", ["data-centre-id", "data-status"]);
    expect(markers.length).toBeGreaterThan(0);
    for (const marker of markers) {
      const id = marker.attrs["data-centre-id"] ?? "";
      expect(byId.has(id), `.centre-marker data-centre-id "${id}" exists in strategic-centres.geojson`).toBe(true);
      expect(marker.attrs["data-status"], `.centre-marker[${id}] data-status mirrors the data`).toBe(byId.get(id)?.status);
    }
    const labelled = await listVisible(page, ".centre-label[data-centre-id]", ["data-centre-id"]);
    for (const label of labelled) expect(byId.has(label.attrs["data-centre-id"] ?? ""), `.centre-label id "${label.attrs["data-centre-id"]}"`).toBe(true);
  });

  test("future centres are hidden or visibly distinct from existing ones (spec §8.6B)", async ({ page }) => {
    await openOverview(page);
    // computed-style signatures of every visible marker, by status
    const signatures = await page.evaluate(() => {
      const shown = (element: Element) => {
        const style = getComputedStyle(element);
        if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };
      const out: Record<string, Set<string>> = { existing: new Set(), future: new Set() };
      for (const marker of document.querySelectorAll<HTMLElement>(".centre-marker[data-centre-id]")) {
        if (!shown(marker)) continue;
        // the marker box and its dot child (B draws the future ring on the dot)
        const styleOf = (el: Element) => {
          const cs = getComputedStyle(el);
          const before = getComputedStyle(el, "::before");
          const after = getComputedStyle(el, "::after");
          return [cs.borderStyle, cs.borderTopStyle, cs.borderColor, cs.backgroundColor, cs.opacity, cs.backgroundImage, before.borderStyle, before.borderColor, after.borderStyle, after.borderColor].join("|");
        };
        const dot = marker.querySelector(".centre-marker-dot");
        const signature = [styleOf(marker), dot ? styleOf(dot) : "no-dot"].join("||");
        out[(marker.getAttribute("data-status") as "existing" | "future") ?? "existing"].add(signature);
      }
      return { existing: [...out.existing], future: [...out.future] };
    });
    if (signatures.future.length === 0) return; // hidden by default — allowed
    expect(signatures.existing.length).toBeGreaterThan(0);
    for (const signature of signatures.future) {
      expect(signatures.existing, "a visible future centre must not share an existing centre's marker style").not.toContain(signature);
    }
  });
});

test.describe("collision avoidance (spec §8.1, §8.3: no label overlap)", () => {
  /** pairs of visible overlay boxes that intersect by more than `tolerance` px on both axes */
  const overlaps = async (page: import("@playwright/test").Page, selectors: string[], tolerance = 1) => {
    const items = (
      await Promise.all(selectors.map(async (selector) => (await listVisible(page, selector, ["data-testid"])).map((item) => ({ selector, ...item }))))
    ).flat();
    const pairs: string[] = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i].box;
        const b = items[j].box;
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (overlapX > tolerance && overlapY > tolerance) pairs.push(`${items[i].selector}"${items[i].text.slice(0, 20)}" × ${items[j].selector}"${items[j].text.slice(0, 20)}" (${overlapX.toFixed(0)}×${overlapY.toFixed(0)} px)`);
      }
    }
    return { items: items.length, pairs };
  };

  test("at the overview no council label, callout, centre label or marker dot overlaps another", async ({ page }, testInfo) => {
    await openOverview(page, 1_000);
    // the marker's visible symbol (its dot child), not the 44 px tap target around it
    const result = await overlaps(page, ['.lga-label[data-lga-id]', ".cbd-callout", ".centre-label[data-centre-id]", ".centre-marker-dot"]);
    testInfo.annotations.push({ type: "overlap", description: `${result.items} visible overlays, ${result.pairs.length} overlapping pairs` });
    expect(result.items, "overlays to compare").toBeGreaterThan(0);
    expect(result.pairs, "overlapping overlay boxes at the overview").toEqual([]);
  });

  test("in the locality band no two locality labels overlap", async ({ page }, testInfo) => {
    await openOverview(page);
    await flyToLocalityBand(page, "carlton");
    await page.waitForTimeout(500);
    const result = await overlaps(page, [".suburb-label"]);
    testInfo.annotations.push({ type: "overlap", description: `${result.items} locality labels, ${result.pairs.length} overlapping pairs` });
    expect(result.items).toBeGreaterThan(0);
    expect(result.pairs, "overlapping locality labels in inner Melbourne").toEqual([]);
  });

  test("a selected locality's bold label never overlaps a centre label (round 4: the centre name yields to the selection)", async ({ page }, testInfo) => {
    await openOverview(page);
    // Melbourne's locality anchor and the central-city marker sit at almost the
    // same point — the state that produced the round-3 collision
    await flyToLocalityBand(page, "melbourne");
    await page.waitForTimeout(600);
    await expect(
      page.locator(".suburb-label.is-selected").filter({ hasText: /^Melbourne$/ }),
      "the suburb Melbourne is selected and its bold label shows",
    ).toBeVisible();
    const result = await overlaps(page, ['.suburb-label.is-selected', '.centre-label[data-centre-id]']);
    testInfo.annotations.push({ type: "overlap", description: `${result.items} selected label + centre labels, ${result.pairs.length} overlapping pairs` });
    // the bold label is the user's locked focus: a centre name moves to
    // another slot of its marker or hides under it (never the reverse)
    expect(result.pairs, "the selected locality label overlaps a centre label").toEqual([]);
  });
});

test.describe("zoom bands (CONTRACTS §5.3)", () => {
  test("zooming in crosses the transition band, where council labels are still present and fading", async ({ page }) => {
    await openOverview(page);
    await zoomToBand(page, "transition");
    const snap = await snapshot(page);
    expect(snap.band).toBe("transition");
    if (!isPhone(page)) expect(snap.lgaLabels, "council names fade progressively, not instantly").toBeGreaterThanOrEqual(1);
    // locality names begin to enter: nothing is forced either way at this band
    expect(snap.suburbLabels).toBeGreaterThanOrEqual(0);
  });

  test("in the locality band of inner Melbourne locality names are primary and council names hide or fade", async ({ page }) => {
    await openOverview(page);
    await flyToLocalityBand(page, "carlton");
    const snap = await snapshot(page);
    expect(snap.band).toBe("locality");
    if (!isPhone(page)) expect(snap.suburbLabels, "visible .suburb-label in inner Melbourne (desktop floor 20)").toBeGreaterThanOrEqual(20);
    else expect(snap.suburbLabels, "visible .suburb-label in inner Melbourne on a phone").toBeGreaterThanOrEqual(1);

    // council labels: hidden (count 0) or faint (every visible one de-emphasised)
    const council = await listVisible(page, ".lga-label[data-lga-id]", ["data-lga-id"]);
    for (const label of council) {
      const deEmphasised = label.opacity < 1 || (await page.locator(`.lga-label[data-lga-id="${label.attrs["data-lga-id"]}"]`).evaluate((el) => el.classList.contains("is-dim")));
      expect(deEmphasised, `council label ${label.attrs["data-lga-id"]} is hidden or faint in the locality band`).toBe(true);
    }
  });

  test("a deep link opens on the suburb, not on the overview (CONTRACTS §5.4)", async ({ page }) => {
    // Pakenham is a map-only suburb: its deep link redirects home with the
    // selection set (Carlton's deep link is its full content page)
    await page.goto("/suburbs/pakenham");
    await waitForMap(page);
    await expect
      .poll(async () => (await snapshot(page)).band, { timeout: 20_000 })
      .not.toBe("overview");
    await expect(page.locator(".suburb-label.is-selected")).toHaveText("Pakenham");
    await zoomToBand(page, "locality");
    expect(await countVisible(page, ".suburb-label.is-selected")).toBe(1);
  });

  test("Escape clears a selection made from the keyboard list (search combobox)", async ({ page }) => {
    await page.goto("/");
    await waitForMap(page);
    const combobox = page.getByRole("combobox", { name: "Search the map" });
    await combobox.focus();
    await page.keyboard.type("carlton");
    await expect(page.getByRole("listbox")).toBeVisible();
    // move the active option to Carlton itself ("Carlton North" also matches)
    // (the option's name span — the search-polish round put an icon slot
    // before it, so "the first span" is no longer the name)
    const activeName = page.getByRole("option", { selected: true }).locator(".u-option-name");
    for (let step = 0; step < 6; step++) {
      if ((await activeName.textContent())?.trim() === "Carlton") break;
      await page.keyboard.press("ArrowDown");
    }
    await expect(activeName).toHaveText("Carlton");
    await page.keyboard.press("Enter");
    await expect(page.locator(".suburb-label.is-selected")).toHaveText("Carlton");
    await page.keyboard.press("Escape");
    await expect(page.locator(".suburb-label.is-selected")).toHaveCount(0);
  });
});

test.describe("interface contract (CONTRACTS §6)", () => {
  test("the scope card lists councils/centres without legend coverage rows; legend floats bottom-right", async ({ page }) => {
    await openOverview(page);
    const card = await openSurface(page, "scope-card");
    const text = (await card.textContent()) ?? "";
    expect(text).toContain("31 council areas");
    expect(text).not.toContain("Coverage and centres");
    expect(text).not.toContain("Outside MVP coverage");
    expect(text).not.toContain("Metropolitan Activity Centre — strategic place marker");
    expect(text, "no Urban Growth Boundary entry").not.toMatch(/Urban Growth Boundary/i);
    const legend = page.getByTestId("map-legend");
    await expect(legend).toBeVisible();
    const box = await legend.boundingBox(); const size = page.viewportSize();
    expect(box).not.toBeNull();
    if (box && size) { expect(box.x + box.width).toBeGreaterThan(size.width - 120); expect(box.y + box.height).toBeGreaterThan(size.height - 220); }
    await expect(page.locator(".lga-leader-line")).toHaveCount(0);
  });

  test("choosing a council selects it, frames it and highlights its polygon in blue — the suburb selection untouched", async ({ page }) => {
    const lgas = await fetchData<LgaFile>(page, "/data/lgas.geojson");
    const yarraRanges = lgas.features.find((f) => f.properties.name === "Yarra Ranges");
    expect(yarraRanges, "Yarra Ranges in lgas.geojson").toBeDefined();
    if (!yarraRanges) return;
    await openOverview(page);
    // the council names never leave leader hairlines on the map (the
    // round-5 fix for the owner's stray-linework report)
    await expect(page.locator(".lga-leader-line")).toHaveCount(0);
    const before = (await snapshot(page)).lgaLabels;
    await openSurface(page, "council-index");
    const entry = page.getByRole("button", { name: "Show Yarra Ranges on the map" });
    await expect(entry, "council index entries are named buttons").toBeVisible();
    await entry.click();
    // the chosen row carries the selected state (a CSS locator: the
    // phone's sheet collapses after a pick, hiding the row from role
    // queries while the attribute stays on the element)
    await expect(
      page.locator('.u-list-item[data-lga-id="lga-377"]').first(),
      "the chosen row carries the selected state",
    ).toHaveAttribute("aria-current", "true");
    // the council is fitted into the interface-free area: its name shows
    // there and fewer councils remain in view than at the opening (a large
    // council such as Yarra Ranges can fit below the transition band, so
    // the band itself is not the observable)
    const label = page.locator('.lga-label[data-lga-id="lga-377"]');
    await expect(label, "Yarra Ranges is on screen").toBeVisible();
    await expect
      .poll(async () => (await snapshot(page)).lgaLabels, { timeout: 20_000, message: "the camera moved onto the council" })
      .toBeLessThan(before);
    const box = await label.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      const size = page.viewportSize();
      if (isPhone(page)) {
        expect(box.y).toBeGreaterThanOrEqual(110);
        expect(box.y + box.height).toBeLessThanOrEqual((size?.height ?? 844) - 120);
      } else {
        expect(box.x).toBeGreaterThanOrEqual(380);
        expect(box.y).toBeGreaterThanOrEqual(70);
      }
    }
    await expect(page.locator(".suburb-label.is-selected"), "a council pick does not touch the suburb selection").toHaveCount(0);
    await expect(label).toHaveClass(/is-selected/);
    const state = await page.evaluate(() => (window as unknown as { __urbanicaMap?: { getFeatureState: (t: unknown) => unknown } }).__urbanicaMap?.getFeatureState({ source: "lgas", id: "lga-377" }));
    expect(state).toMatchObject({ selected: true });
    // the boundary itself paints BLUE: a vertex of the council's own
    // outline, projected to screen, samples the selection's blue
    const ring = (yarraRanges.geometry as { coordinates: number[][][] }).coordinates[0];
    const vertex = ring[Math.floor(ring.length / 2)] as [number, number];
    const point = await project(page, vertex);
    const { patches } = await sampleCanvas(page, [around("selected-outline", point, 7)]);
    expect(
      patches[0].classes.blue + patches[0].classes.dark,
      `the selected council's boundary paints blue at its own vertex (${JSON.stringify(patches[0].top.slice(0, 3))})`,
    ).toBeGreaterThanOrEqual(2);
    // the finder selects the same way: choosing another council through
    // the filter transfers the selection and the row state (on a phone
    // the sheet collapsed after the pick — reopen the surface first)
    const cardinia = lgas.features.find((f) => f.properties.name === "Cardinia");
    expect(cardinia, "Cardinia in lgas.geojson").toBeDefined();
    if (cardinia) {
      await openSurface(page, "council-index");
      await page.getByRole("searchbox", { name: "Filter councils" }).fill("cardinia");
      await page.getByRole("button", { name: "Show Cardinia on the map" }).click();
      await expect(page.locator('.u-list-item[data-lga-id="lga-377"]').first()).not.toHaveAttribute("aria-current", "true");
      await expect(page.locator(`.u-list-item[data-lga-id="${cardinia.properties.lgaId}"]`).first()).toHaveAttribute("aria-current", "true");
      const transferred = await page.evaluate(
        (id: string) => (window as unknown as { __urbanicaMap?: { getFeatureState: (t: { source: string; id: string }) => unknown } }).__urbanicaMap?.getFeatureState({ source: "lgas", id }),
        cardinia.properties.lgaId,
      );
      expect(transferred, "the new council's feature-state is selected").toMatchObject({ selected: true });
      const cleared = await page.evaluate(
        (id: string) => (window as unknown as { __urbanicaMap?: { getFeatureState: (t: { source: string; id: string }) => unknown } }).__urbanicaMap?.getFeatureState({ source: "lgas", id }),
        "lga-377",
      );
      expect(cleared ?? {}, "the previous council's highlight is gone").not.toMatchObject({ selected: true });
    }
  });

  test("choosing a key centre flies to it (zoom ≈ 12) without changing the selection", async ({ page }) => {
    const centres = await fetchData<CentresFile>(page, "/data/strategic-centres.geojson");
    const target = centres.features.find((f) => f.properties.status === "existing" && f.properties.placeType === "metropolitan_activity_centre");
    expect(target, "an existing metropolitan activity centre").toBeDefined();
    if (!target) return;
    await openOverview(page);
    await openSurface(page, "key-centres");
    const entry = page.getByRole("button", { name: `Show ${target.properties.name} on the map` });
    await expect(entry, "key centre entries are named buttons").toBeVisible();
    await entry.click();
    await expect
      .poll(async () => (await snapshot(page)).band, { timeout: 20_000, message: "the camera left the overview for the centre" })
      .not.toBe("overview");
    await expect(page.locator(".suburb-label.is-selected"), "fly-to-centre does not touch the selection store").toHaveCount(0);
    const marker = page.locator(`.centre-marker[data-centre-id="${target.properties.centreId}"]`);
    await expect(marker).toBeVisible();
  });

  test("the map attribution names the Vicmap Admin LGA boundaries (CONTRACTS §5.7)", async ({ page }) => {
    await openOverview(page);
    // the control is collapsed to ⓘ at every viewport (Agent B, PR #42):
    // open it, then read the credit text
    const attribution = page.locator(".maplibregl-ctrl-attrib");
    const toggle = attribution.locator(".maplibregl-ctrl-attrib-button");
    if ((await toggle.count()) > 0) await toggle.click();
    // the credit wording is the orchestrator's splice of A's and D's rows
    // (public/data/SOURCES.md): Vicmap for the locality / council / perimeter
    // boundaries, the perimeter stated as a dissolve of the 31 councils, and
    // the context sources (CONTRACTS §4.4, §5.7)
    await expect(attribution).toContainText(/Vicmap/);
    await expect(attribution).toContainText(/council/i);
    await expect(attribution).toContainText(/derived by dissolving the boundaries of the 31/i);
    await expect(attribution).toContainText(/Plan for Victoria/);
  });

  test("search still finds a far suburb and its name lands in the free area", async ({ page }) => {
    await openOverview(page);
    await searchSuburb(page, "cranbourne");
    await expect(page.locator(".suburb-label.is-selected")).toHaveText("Cranbourne");
    const label = page.locator(".suburb-label").filter({ hasText: /^Cranbourne$/ });
    await expect(label).toBeVisible();
    const box = await label.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    const size = page.viewportSize();
    if (isPhone(page)) {
      expect(box.y).toBeGreaterThanOrEqual(110);
      expect(box.y + box.height).toBeLessThanOrEqual((size?.height ?? 844) - 120);
    } else {
      expect(box.x).toBeGreaterThanOrEqual(380);
      expect(box.y).toBeGreaterThanOrEqual(70);
    }
  });
});

