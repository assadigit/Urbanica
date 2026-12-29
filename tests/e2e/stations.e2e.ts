/**
 * Station-name gate for the map-detail round (orchestrator/CONTRACTS-DETAIL.md
 * §6, §12, §13): stations are the `stops` features of kind `station` in the
 * detail tiles — a dot from zoom 14, the name label from 15.5. It replaces
 * the nine-station GeoJSON gate of the CBD-only data set, which the map no
 * longer reads (§1), and keeps its intent: a station name is visible at zoom
 * 15.5 or higher in the CBD.
 *
 * Through the contract's test hook (`window.__urbanicaMap`, §6.1) the gate
 * jumps to the CBD at zoom 15.5 — no search flight, zoom clicks or drag —
 * and asks MapLibre what it rendered: a `stops`/`station` feature whose
 * label is on screen; or, while Agent B keeps the DOM labels of the earlier
 * rounds, a visible `.station-label`. `queryRenderedFeatures` returns a
 * symbol only when its glyphs meet the query, and honours the label
 * layer's zoom range, so a hit is the end-to-end proof: data, layer, zoom
 * gate and placement.
 *
 * Station names are DOM overlays (§6.1): a `.station-label` is shown when
 * its `style.display` is not "none", placed by Agent B's pass once the
 * camera settles, so the gate polls for it after the jump.
 */
import { expect, test, type Page } from "@playwright/test";
import { consoleErrors, detailSourceIds, layersOfSourceLayer, mapHookPresent, rendered, setView, skipWithoutMapHook, trackRequests, waitForMap } from "./helpers";

/** The CBD grid at zoom 15.5: Southern Cross 0.5 km south of the centre, Parliament 0.3 km north — both inside the phone viewport too. */
const CBD: [number, number] = [144.952, -37.814];
/** CONTRACTS-DETAIL §13: Southern Cross Station is in the fixture, named; the published set carries it too. */
const NAMED_IN_THE_FIXTURE = "Southern Cross";

/** Station names on screen: rendered `stops`/`station` symbols through the hook, and the DOM labels of the earlier rounds. */
const visibleStationNames = async (page: Page) => {
  const names = new Set<string>();
  const source = (await detailSourceIds(page)).detail;
  if (source) {
    const symbols = (await layersOfSourceLayer(page, "stops")).symbol;
    for (const feature of await rendered(page, { source, sourceLayer: "stops", kind: "station", layers: symbols })) {
      if (typeof feature.properties.name === "string" && feature.properties.name !== "") names.add(feature.properties.name);
    }
  }
  for (const name of await page.evaluate(() =>
    [...document.querySelectorAll(".station-label")].filter((e) => e.style.display !== "none").map((e) => (e.textContent ?? "").trim()),
  )) {
    if (name !== "") names.add(name);
  }
  return [...names];
};

test("a station name is visible at zoom 15.5 or higher in the CBD", async ({ page }) => {
  trackRequests(page);
  consoleErrors(page);
  await page.goto("/");
  await waitForMap(page);
  await expect
    .poll(() => mapHookPresent(page), { timeout: 15_000, intervals: [250, 500, 1000], message: "the hook appears once the map has loaded" })
    .toBe(true);
  await skipWithoutMapHook(page);

  await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 15.5 });
  await expect.poll(() => visibleStationNames(page), { message: "a station name at zoom 15.5 in the CBD" }).not.toEqual([]);

  const names = await visibleStationNames(page);
  console.log(`[stations] names on screen at zoom 15.5: ${names.join(", ")}`);
  // the phone viewport (390 px) shows the one name; the desktop shows several
  expect(names, `station names on screen: ${names.join(", ")}`).toContain(NAMED_IN_THE_FIXTURE);
  expect(consoleErrors(page)).toEqual([]);
});
