/**
 * The six places of the map-detail round — CBD, Footscray, St Kilda, Box
 * Hill, Frankston and a coastal screen — at zooms 11, 12.5, 14, 15 and 16
 * on desktop (1280×800) and phone (390×844), through the contract's test
 * hook (CONTRACTS-DETAIL §6.2):
 *
 *  - no console error and no page error anywhere (the collector filters
 *    nothing);
 *  - the label-overlap gate (§12 "Labels") at zooms 14, 15 and 16: a
 *    visible landmark, station or shopping label never overlaps another
 *    HTML overlay label — every label class the collision registry knows
 *    (src/map/overlay.ts and the passes using it) — and street names
 *    overlap other overlay labels at most twice per screen. The numbers
 *    are printed per screen and attached to the test;
 *  - on Chromium, the captures docs/qa/detail-<place>-z<zoom>-<desktop|phone>.png
 *    (each under 400 KB) with entries merged into docs/qa/manifest.json.
 *
 * Labels are DOM overlays placed after the camera settles, so every
 * screen waits for the shown label set to stop changing before it is read.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  consoleErrors,
  consoleMessages,
  detailLabelOverlaps,
  isPhone,
  labelTexts,
  mapHookPresent,
  OVERLAY_LABELS,
  snapshot,
  overlaps,
  requests,
  setView,
  skipWithoutMapHook,
  streetLabelOverlaps,
  trackRequests,
  waitForMap,
} from "./helpers";

test.setTimeout(240_000);

const PLACES: { id: string; name: string; at: [number, number] }[] = [
  { id: "cbd", name: "CBD", at: [144.9525, -37.8184] },
  { id: "footscray", name: "Footscray", at: [144.902, -37.8012] },
  { id: "st-kilda", name: "St Kilda", at: [144.978, -37.862] },
  { id: "box-hill", name: "Box Hill", at: [145.1205, -37.819] },
  { id: "frankston", name: "Frankston", at: [145.118, -38.138] },
  { id: "coastal", name: "a coastal screen", at: [144.98, -38.05] },
];
const ZOOMS = [11, 12.5, 14, 15, 16];
const OVERLAP_ZOOMS = [14, 15, 16];
/**
 * WebKit and Firefox run this subset (the full 60-screen matrix plus the
 * captures runs on the two Chromium projects): the detail band with and
 * without labels, the network view, and the coast — enough to catch an
 * engine-specific console error without pushing the six-project suite past
 * its 20-minute job limit (PR #61's first run timed out at 60 × 6 screens).
 */
const CROSS_BROWSER_SMOKE = new Set(["cbd@12.5", "cbd@14", "cbd@16", "coastal@14", "coastal@16"]);
const MAX_FILE_BYTES = 400 * 1024;
const QA_DIR = path.join(process.cwd(), "docs", "qa");

/** The manifest entries of this run, merged into docs/qa/manifest.json once per project. */
const captures: Record<string, unknown>[] = [];

const sizeOf = (page: Page) => (isPhone(page) ? "phone" : "desktop");

/** Waits until the shown overlay labels stop changing (two reads 400 ms apart). */
const settleLabels = async (page: Page) => {
  let previous = "";
  await expect
    .poll(
      async () => {
        const texts: string[] = [];
        for (const selector of OVERLAY_LABELS) texts.push(...(await labelTexts(page, selector)));
        const state = texts.sort().join("|");
        const settled = state === previous;
        previous = state;
        return settled;
      },
      { timeout: 15_000, intervals: [400, 400, 400], message: "the overlay labels settled" },
    )
    .toBe(true);
};

const openDetailMap = async (page: Page) => {
  await page.goto("/");
  await waitForMap(page);
  await expect.poll(() => mapHookPresent(page), { timeout: 15_000, intervals: [250, 500, 1000] }).toBe(true);
  await skipWithoutMapHook(page);
};

/**
 * Writes the screen as PNG under the 400 KB evidence budget. A 1280×800
 * screen of the detail set weighs 410–612 KB as a full-size PNG, so a
 * capture over the budget is resampled by Chromium's own canvas encoder
 * (PNG, faithful to the measured screen, at the first scale that fits:
 * 0.75, then 0.6, 0.5); the manifest records `storedScale`.
 */
const capture = async (page: Page, target: string) => {
  let png: Buffer = await page.screenshot({ type: "png" });
  let scale = 1;
  for (const candidate of [0.75, 0.6, 0.5]) {
    if (png.length <= MAX_FILE_BYTES) break;
    const b64: string = await page.evaluate(
      async ({ source, factor }) => {
        const image = new Image();
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = () => reject(new Error("the screenshot could not be decoded"));
          image.src = `data:image/png;base64,${source}`;
        });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * factor);
        canvas.height = Math.round(image.height * factor);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("no 2D context");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/png").split(",")[1];
      },
      { source: png.toString("base64"), factor: candidate },
    );
    png = Buffer.from(b64, "base64");
    scale = candidate;
  }
  expect(png.length, `${path.basename(target)} under 400 KB (stored at scale ${scale})`).toBeLessThanOrEqual(MAX_FILE_BYTES);
  writeFileSync(target, png);
  return { bytes: png.length, scale };
};

test.describe("map detail at the six places (CONTRACTS-DETAIL §12)", () => {
  test.beforeEach(async ({ page }) => {
    trackRequests(page);
    consoleErrors(page);
  });

  for (const place of PLACES) {
    for (const zoom of ZOOMS) {
      test(`${place.name} at zoom ${zoom}: no console or page error${OVERLAP_ZOOMS.includes(zoom) ? "; labels never overlap" : ""}`, async ({ page }, testInfo) => {
        test.skip(!testInfo.project.name.startsWith("chromium") && !CROSS_BROWSER_SMOKE.has(`${place.id}@${zoom}`), "the full matrix runs on Chromium; WebKit and Firefox run the cross-browser smoke subset");
        await openDetailMap(page);
        await setView(page, { lng: place.at[0], lat: place.at[1], zoom });
        await settleLabels(page);

        const errors = consoleErrors(page);
        expect(errors, `console and page errors at ${place.name} zoom ${zoom}`).toEqual([]);

        const counts = Object.fromEntries(await Promise.all(OVERLAY_LABELS.map(async (selector) => [selector.slice(1), (await labelTexts(page, selector)).length])));
        let detailOverlaps = 0;
        let streetOverlaps = 0;
        if (OVERLAP_ZOOMS.includes(zoom)) {
          const all = await overlaps(page);
          detailOverlaps = detailLabelOverlaps(all).length;
          streetOverlaps = streetLabelOverlaps(all).length;
          expect(detailLabelOverlaps(all), `a landmark, station or shopping label overlaps another overlay label at ${place.name} zoom ${zoom}: ${JSON.stringify(detailLabelOverlaps(all))}`).toEqual([]);
          expect(streetOverlaps, `street labels overlapping other overlay labels at ${place.name} zoom ${zoom} (limit 2): ${JSON.stringify(streetLabelOverlaps(all))}`).toBeLessThanOrEqual(2);
        }
        const line = `[labels] ${place.id} z${zoom} ${sizeOf(page)}: ${JSON.stringify(counts)} detail-overlaps=${detailOverlaps} street-overlaps=${streetOverlaps}`;
        console.log(line);
        await testInfo.attach("labels", { body: line, contentType: "text/plain" });

        if (!testInfo.project.name.startsWith("chromium")) return;
        // the capture: what a visitor sees, overlays included
        const size = sizeOf(page);
        const file = `detail-${place.id}-z${zoom}-${size}.png`;
        mkdirSync(QA_DIR, { recursive: true });
        const target = path.join(QA_DIR, file);
        const shot = await capture(page, target);
        const viewport = page.viewportSize();
        captures.push({
          state: `detail-${place.id}`,
          place: place.name,
          lng: place.at[0],
          lat: place.at[1],
          zoom,
          viewport: size,
          width: viewport?.width,
          height: viewport?.height,
          reducedMotion: false,
          file,
          status: "captured",
          note: { labels: counts, detailOverlaps, streetOverlaps, consoleErrors: errors.length, requests: requests(page).length },
          pageErrors: consoleMessages(page).filter((entry) => entry.kind === "pageerror").map((entry) => entry.text),
          bytes: shot.bytes,
          storedScale: shot.scale,
          hooks: await snapshot(page),
        });
      });
    }
  }

  test.afterAll(async ({ browser }, testInfo) => {
    if (captures.length === 0) return;
    // merge this project's entries into the visual manifest, replacing the detail entries of the same size
    const manifestPath = path.join(QA_DIR, "manifest.json");
    const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { schema: "urbanica/qa-visual/1", viewports: [], shots: [] };
    const size = isPhone({ viewportSize: () => testInfo.project.use.viewport } as never) ? "phone" : "desktop";
    const shots = [...(manifest.shots ?? []).filter((shot: { file?: string; viewport?: string }) => !(String(shot.file).startsWith("detail-") && shot.viewport === size)), ...captures];
    captures.length = 0;
    const files = readdirSync(QA_DIR).filter((name) => name.endsWith(".png"));
    const bytes = files.reduce((sum, name) => sum + statSync(path.join(QA_DIR, name)).size, 0);
    writeFileSync(
      manifestPath,
      `${JSON.stringify(
        {
          ...manifest,
          detailRound: { generatedAt: new Date().toISOString(), project: testInfo.project.name, engine: browser.version(), places: PLACES.map((p) => p.id), zooms: ZOOMS },
          shots,
          totals: { files: files.length, bytes, captured: shots.filter((s: { status: string }) => s.status === "captured").length, unavailable: shots.filter((s: { status: string }) => s.status === "unavailable").length, errors: shots.filter((s: { status: string }) => s.status === "error").length },
        },
        null,
        2,
      )}\n`,
    );
  });
});
