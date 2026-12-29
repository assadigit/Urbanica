/**
 * Visual captures for the map-detail round (spec-map-detail.md §7.9):
 * zoom 11, 12.5, 14, 15 and 16 at 1280×800 and 390×844 for the six test
 * places (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal
 * screen), filed under docs/qa/ with docs/qa/manifest.json.
 *
 * Camera: the public `urbanica:fly-to-centre` event lands MapLibre zoom
 * 12 (measured; the same landing every run), the zoom buttons step ±1,
 * and a single half-zoom wheel notch (deltaY −225 at the canvas centre,
 * MapLibre wheelZoomRate 1/450) reaches 12.5. Places without a strategic
 * centre (St Kilda, the coastal screen) are reached by a real drag-pan
 * from the CBD landing — the camera stays fully driven by public input.
 *
 * The captures at this commit show the BASE MAP only (the detail layers
 * arrive with lane B's merge): they are the round's "before" record and
 * the harness proof; the manifest names the commit, and the release-
 * candidate capture rerun is Session 3/4 work (spec §7.9 also wants the
 * overlay control open — lane C's control is not merged yet either).
 *
 * Usage: node scripts/e2e/detail-captures.mjs [--base http://127.0.0.1:4184]
 *        (the server must run with --fixture tests/fixtures/detail-tiles)
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.join(ROOT, "docs", "qa");

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 ? args[i + 1] : fallback;
};
const BASE = arg("base", "http://127.0.0.1:4184");

/** MapLibre zoom of the fly-to-centre landing (measured 12.0000). */
const LANDING_ZOOM = 12;
const ZOOMS = [11, 12.5, 14, 15, 16];

const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/** the analytic landing projection: centre point at the interface-free centre, MapLibre zoom 12 */
const landingCamera = (point, canvas, phone) => {
  const anchor = phone
    ? { x: canvas.width / 2, y: (110 + canvas.height - 120) / 2 }
    : { x: (380 + canvas.width) / 2, y: (70 + canvas.height) / 2 };
  const world = 512 * 2 ** LANDING_ZOOM;
  return {
    zoom: LANDING_ZOOM,
    canvas,
    project: ([lng, lat]) => ({
      x: anchor.x + ((lng - point[0]) * world) / 360,
      y: anchor.y - ((mercY(lat) - mercY(point[1])) * world) / (2 * Math.PI),
    }),
  };
};

const waitReady = async (page) => {
  await page.waitForFunction(() => {
    const canvas = document.querySelector(".maplibregl-canvas");
    return canvas && canvas.width > 0 && document.querySelector(".map-loading") === null;
  }, null, { timeout: 30_000 });
  await page.waitForFunction(() => document.querySelectorAll(".centre-marker[data-centre-id]").length > 0, null, { timeout: 30_000 });
};

const flyToCentre = async (page, centreId) => {
  await page.evaluate((id) => window.dispatchEvent(new CustomEvent("urbanica:fly-to-centre", { detail: { centreId: id } })), centreId);
  await page.waitForTimeout(4200);
  let previous = "";
  for (let i = 0; i < 20; i++) {
    const state = await page.evaluate(() => {
      const marker = document.querySelector('.centre-marker[data-centre-id]:not([style*="display: none"])');
      return marker instanceof HTMLElement ? marker.style.transform : "";
    });
    if (state !== "" && state === previous) break;
    previous = state;
    await page.waitForTimeout(400);
  }
};

/** one wheel notch of deltaY at the canvas centre: zoom +delta/450 (MapLibre wheelZoomRate) */
const wheelHalf = async (page, canvas) => {
  await page.mouse.move(canvas.width / 2, canvas.height / 2);
  await page.mouse.wheel(0, -225);
  await page.waitForTimeout(900);
};

const clickZoom = async (page, clicks) => {
  const name = clicks >= 0 ? "Zoom in" : "Zoom out";
  for (let i = 0; i < Math.abs(clicks); i++) {
    await page.getByRole("button", { name }).click();
    await page.waitForTimeout(600);
  }
  await page.waitForTimeout(300);
};

/** real drag-pan in ≤300 px chunks until the target sits at the canvas centre */
const panTo = async (page, camera, target) => {
  for (let iteration = 0; iteration < 8; iteration++) {
    const at = camera.project(target);
    const dx = camera.canvas.width / 2 - at.x;
    const dy = camera.canvas.height / 2 - at.y;
    if (Math.hypot(dx, dy) < 10) break;
    const sx = camera.canvas.width / 2;
    const sy = camera.canvas.height / 2;
    const stepX = Math.max(-300, Math.min(300, dx));
    const stepY = Math.max(-300, Math.min(300, dy));
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) {
      await page.mouse.move(sx + (stepX * i) / 6, sy + (stepY * i) / 6, { steps: 2 });
      await page.waitForTimeout(30);
    }
    await page.mouse.up();
    await page.waitForTimeout(600);
    const previous = camera;
    camera = { ...camera, project: (p) => ({ x: previous.project(p).x + stepX, y: previous.project(p).y + stepY }) };
  }
  return camera;
};

const PLACES = [
  { slug: "cbd", centreId: "melbourne-central-city", point: [144.9643, -37.81329] },
  { slug: "footscray", centreId: "footscray", point: [144.90286, -37.80277] },
  { slug: "st-kilda", centreId: "melbourne-central-city", point: [144.9726, -37.8678], pan: true },
  { slug: "box-hill", centreId: "box-hill", point: [145.12406, -37.82129] },
  { slug: "frankston", centreId: "frankston", point: [145.12307, -38.14449] },
  { slug: "coast", centreId: "melbourne-central-city", point: [144.98108, -37.9312], pan: true },
];

const SIZES = [
  { name: "1280x800", viewport: { width: 1280, height: 800 }, phone: false, dsf: 1 },
  { name: "390x844", viewport: { width: 390, height: 844 }, phone: true, dsf: 1 },
];

mkdirSync(OUT, { recursive: true });
const manifest = {
  round: "map-detail",
  capturedWith: "scripts/e2e/detail-captures.mjs",
  server: "scripts/e2e/serve.mjs --fixture tests/fixtures/detail-tiles (the committed 24-tile fixture)",
  places: PLACES.map((p) => p.slug),
  zooms: ZOOMS,
  sizes: SIZES.map((s) => s.name),
  note:
    "Captured before the Session 3 merges: the detail layers (lane B) and the overlay control (lane C) are not on this branch, so the frames show the base map — the round's 'before' record. Recapture on the release candidate with the overlay control open (spec §7.9); the harness is this script.",
  captures: [],
};

const browser = await chromium.launch();
for (const size of SIZES) {
  for (const place of PLACES) {
    for (const zoom of ZOOMS) {
      const page = await browser.newPage({ viewport: size.viewport, deviceScaleFactor: size.dsf });
      try {
        await page.goto(`${BASE}/`);
        await waitReady(page);
        await flyToCentre(page, place.centreId);
        const canvas = await page.evaluate(() => {
          const c = document.querySelector(".maplibregl-canvas");
          return { width: c.clientWidth, height: c.clientHeight };
        });
        let camera = landingCamera(
          PLACES.find((p) => p.centreId === place.centreId).point,
          canvas,
          size.phone,
        );
        if (place.pan) camera = await panTo(page, camera, place.point);
        // the ladder from the landing (or the panned view, same zoom 12)
        if (zoom === 11) await clickZoom(page, -1);
        else if (zoom === 12.5) await wheelHalf(page, canvas);
        else await clickZoom(page, zoom - LANDING_ZOOM);
        await page.waitForTimeout(700);
        const file = `${place.slug}-z${zoom}-${size.name}.png`;
        await page.screenshot({ path: path.join(OUT, file), type: "png" });
        manifest.captures.push({ file, place: place.slug, zoom, size: size.name });
        console.log(`captured ${file}`);
      } finally {
        await page.close();
      }
    }
  }
}
await browser.close();

manifest.capturedAt = new Date().toISOString();
manifest.commit = (await (await import("node:child_process")).execSync("git rev-parse HEAD", { cwd: ROOT })).toString().trim();
const bytes = manifest.captures.reduce((sum, capture) => {
  try {
    return sum + statSync(path.join(OUT, capture.file)).size;
  } catch {
    return sum;
  }
}, 0);
manifest.totalBytes = bytes;
writeFileSync(path.join(OUT, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\n${manifest.captures.length} captures, ${(bytes / 1024 / 1024).toFixed(1)} MB → docs/qa/`);
