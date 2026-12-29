/**
 * Label-overlap measurement (spec-map-detail.md §7 "Labels", AGENT-E-QA
 * item 6): measures the rectangles of the round's NATIVE labels (MapLibre
 * symbol layers — road names, station/tram-stop names, landmark and
 * shopping names: ink on the canvas) and the HTML overlay labels (suburb,
 * council and water names: DOM boxes) per place and zoom, and reports the
 * overlaps. Thresholds: no landmark, station or shopping label on an
 * overlay label; street names on overlay labels at most twice per screen.
 *
 * How, through public interfaces only (the map instance is not exposed to
 * the page): DOM overlay rects come from getBoundingClientRect on the
 * contract's overlay hooks (.suburb-label, .lga-label, .water-caption);
 * native label rects are measured from a canvas-only screenshot — text
 * ink is dark (< 120 per channel with a light halo, CONTRACTS-DETAIL §7
 * label colours are #1d1d1f/#3f4247/#7a7a78/#8b8b89 families), clustered
 * into boxes, and each overlapping ink box is classified by its distance
 * to the nearest projected station / landmark / shopping anchor from the
 * committed fixture (within 40 px → that label kind; else a street name).
 *
 * Station dots are 5 px — smaller than a text cluster — and shopping dots
 * are coloured, not dark, so neither pollutes the ink set. Road lines are
 * light (#c3cbd8 and whites), excluded by the dark threshold.
 *
 * At this commit (no native labels yet) the measurement reports zeros and
 * the machinery is proven by --self-test (a synthetic overlapping pair
 * must be detected, a disjoint pair must not). After lane B's merge the
 * same run binds the thresholds.
 *
 * Usage: node scripts/e2e/label-overlap.mjs [--base http://127.0.0.1:4184] [--self-test]
 */
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fixturePois, fixtureShopping } from "../../tests/lib/fixtureTiles.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 ? args[i + 1] : fallback;
};
const BASE = arg("base", "http://127.0.0.1:4184");

const LANDING_ZOOM = 12;
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

const landingCamera = (point, canvas, phone) => {
  const anchor = phone
    ? { x: canvas.width / 2, y: (110 + canvas.height - 120) / 2 }
    : { x: (380 + canvas.width) / 2, y: (70 + canvas.height) / 2 };
  const world = 512 * 2 ** LANDING_ZOOM;
  const project = ([lng, lat]) => ({
    x: anchor.x + ((lng - point[0]) * world) / 360,
    y: anchor.y - ((mercY(lat) - mercY(point[1])) * world) / (2 * Math.PI),
  });
  const zoomTo = (zoom) => {
    const k = 2 ** (zoom - LANDING_ZOOM);
    return ([lng, lat]) => {
      const p = project([lng, lat]);
      return { x: canvas.width / 2 + (p.x - canvas.width / 2) * k, y: canvas.height / 2 + (p.y - canvas.height / 2) * k };
    };
  };
  return { project, zoomTo };
};

const overlap = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

/** clusters dark pixels of an RGBA buffer into ink boxes (text-sized only) */
const inkBoxes = (width, height, data, scale) => {
  const dark = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    if (data[i] < 120 && data[i + 1] < 120 && data[i + 2] < 120) dark[p] = 1;
  }
  const labels = new Int32Array(width * height).fill(-1);
  const boxes = [];
  let nextLabel = 0;
  for (let p = 0; p < dark.length; p++) {
    if (!dark[p] || labels[p] !== -1) continue;
    const stack = [p];
    labels[p] = nextLabel;
    let x1 = p % width, x2 = x1, y1 = Math.floor(p / width), y2 = y1;
    while (stack.length) {
      const q = stack.pop();
      const qx = q % width;
      const qy = Math.floor(q / width);
      if (qx < x1) x1 = qx;
      if (qx > x2) x2 = qx;
      if (qy < y1) y1 = qy;
      if (qy > y2) y2 = qy;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = qx + dx;
        const ny = qy + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const n = ny * width + nx;
        if (dark[n] && labels[n] === -1) {
          labels[n] = nextLabel;
          stack.push(n);
        }
      }
    }
    nextLabel++;
    // text-sized in device px (a 10–12 px label at scale 1–2): drop dots
    const w = (x2 - x1 + 1) / scale;
    const h = (y2 - y1 + 1) / scale;
    if (w >= 14 && h >= 6 && h <= 30 && w <= 300)
      boxes.push({ x1: x1 / scale, y1: y1 / scale, x2: (x2 + 1) / scale, y2: (y2 + 1) / scale });
  }
  return boxes;
};

const ANCHOR_KINDS = new Set(["station", "tram_stop", "museum", "library", "gallery", "theatre", "arts_centre", "stadium", "university", "college", "hospital", "townhall", "attraction", "memorial", "monument", "marketplace", "market", "greengrocer", "supermarket", "wholesale", "variety_store", "department_store"]);

const classifyInk = (box, project) => {
  // nearest station/landmark/shopping anchor within 40 px names the label kind
  const cx = (box.x1 + box.x2) / 2;
  const cy = (box.y1 + box.y2) / 2;
  let best = null;
  for (const poi of fixturePois()) {
    if (!poi.name || !ANCHOR_KINDS.has(poi.kind)) continue;
    const at = project([poi.point[0], poi.point[1]]);
    const d = Math.hypot(at.x - cx, at.y - cy);
    if (d < 48 && (!best || d < best.d)) best = { d, kind: poi.kind, name: poi.name };
  }
  if (best) return `native:${best.kind}`;
  for (const store of fixtureShopping().stores) {
    const at = project([store.lng, store.lat]);
    const d = Math.hypot(at.x - cx, at.y - cy);
    if (d < 40 && (!best || d < best.d)) best = { d, kind: `shop:${store.category}`, name: store.name };
  }
  return best ? `native:${best.kind}` : "street-name";
};

const selfTest = () => {
  const dom = [{ id: "suburb", x1: 100, y1: 100, x2: 200, y2: 120 }];
  const inks = [
    { x1: 150, y1: 105, x2: 260, y2: 118 }, // overlaps the DOM label
    { x1: 400, y1: 300, x2: 500, y2: 312 }, // disjoint
  ];
  const hits = inks.filter((ink) => dom.some((d) => overlap(ink, d)));
  if (hits.length !== 1 || hits[0] !== inks[0]) {
    console.error("self-test FAILED: the overlap detector did not flag exactly the overlapping pair");
    process.exit(1);
  }
  console.log("self-test OK: the overlap detector flags the overlapping native label and passes the disjoint one");
};

if (args.includes("--self-test")) {
  selfTest();
  process.exit(0);
}

const waitReady = async (page) => {
  await page.waitForFunction(() => {
    const canvas = document.querySelector(".maplibregl-canvas");
    return canvas && canvas.width > 0 && document.querySelector(".map-loading") === null;
  }, null, { timeout: 30_000 });
  await page.waitForFunction(() => document.querySelectorAll(".centre-marker[data-centre-id]").length > 0, null, { timeout: 30_000 });
};

const PLACES = [
  { slug: "cbd", centreId: "melbourne-central-city", point: [144.9643, -37.81329] },
  { slug: "footscray", centreId: "footscray", point: [144.90286, -37.80277] },
];
const ZOOMS = [12.5, 14, 15, 16];

const browser = await chromium.launch();
const report = { round: "map-detail", measuredAt: new Date().toISOString(), thresholds: { namedLabelOverlaps: 0, streetNameOverlaps: 2 }, screens: [] };

for (const place of PLACES) {
  for (const zoom of ZOOMS) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    try {
      await page.goto(`${BASE}/`);
      await waitReady(page);
      await page.evaluate((id) => window.dispatchEvent(new CustomEvent("urbanica:fly-to-centre", { detail: { centreId: id } })), place.centreId);
      await page.waitForTimeout(4200);
      const canvas = await page.evaluate(() => {
        const c = document.querySelector(".maplibregl-canvas");
        return { width: c.clientWidth, height: c.clientHeight };
      });
      const camera = landingCamera(place.point, canvas, false);
      const name = zoom === 12.5 ? "Zoom in" : "Zoom in";
      const clicks = Math.round(zoom - LANDING_ZOOM);
      for (let i = 0; i < clicks; i++) {
        await page.getByRole("button", { name }).click();
        await page.waitForTimeout(550);
      }
      if (zoom === 12.5) {
        await page.mouse.move(canvas.width / 2, canvas.height / 2);
        await page.mouse.wheel(0, -225);
        await page.waitForTimeout(900);
      }
      await page.waitForTimeout(700);

      const domLabels = await page.evaluate(() => {
        const out = [];
        for (const selector of [".suburb-label", ".lga-label", ".water-caption"]) {
          for (const element of document.querySelectorAll(selector)) {
            const style = getComputedStyle(element);
            if (style.display === "none" || style.visibility === "hidden") continue;
            const rect = element.getBoundingClientRect();
            if (rect.width <= 0) continue;
            out.push({ selector, text: (element.textContent ?? "").trim(), x1: rect.x, y1: rect.y, x2: rect.x + rect.width, y2: rect.y + rect.height });
          }
        }
        return out;
      });

      // canvas-only capture → ink boxes (hide the map overlays AND the app
      // shell: panel and header text are dark ink too)
      await page.evaluate(() => {
        const canvas = document.querySelector(".maplibregl-canvas");
        if (!canvas) return;
        const keep = new Set();
        for (let node = canvas; node; node = node.parentElement) keep.add(node);
        for (const element of document.querySelectorAll("body *")) {
          if (keep.has(element) || canvas.contains(element)) continue;
          element.setAttribute("data-e2e-canvas-only-deep", "1");
          element.style.visibility = "hidden";
        }
      });
      await page.waitForTimeout(150);
      const png = await page.screenshot({ type: "png" });
      const analysed = await page.evaluate(async ({ b64 }) => {
        const image = new Image();
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = () => reject(new Error("decode failed"));
          image.src = `data:image/png;base64,${b64}`;
        });
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        return { data: context.getImageData(0, 0, image.width, image.height).data, width: image.width, height: image.height, scale: image.width / window.innerWidth };
      }, { b64: png.toString("base64") });
      await page.evaluate(() => {
        for (const element of document.querySelectorAll("[data-e2e-canvas-only-deep='1']")) {
          element.style.visibility = "";
          element.removeAttribute("data-e2e-canvas-only-deep");
        }
      });

      const inks = inkBoxes(analysed.width, analysed.height, analysed.data, analysed.scale);
      const project = camera.zoomTo(clicks + (zoom === 12.5 ? 0.5 : 0));
      const overlaps = [];
      for (const ink of inks) {
        for (const dom of domLabels) {
          if (!overlap(ink, dom)) continue;
          overlaps.push({ kind: classifyInk(ink, project), domLabel: `${dom.selector} "${dom.text}"`, ink: { x1: Math.round(ink.x1), y1: Math.round(ink.y1), x2: Math.round(ink.x2), y2: Math.round(ink.y2) } });
        }
      }
      const named = overlaps.filter((o) => o.kind !== "street-name");
      const street = overlaps.filter((o) => o.kind === "street-name");
      report.screens.push({
        place: place.slug,
        zoom,
        domLabels: domLabels.length,
        nativeInkBoxes: inks.length,
        namedLabelOverlaps: named.length,
        streetNameOverlaps: street.length,
        overlaps,
      });
      console.log(`${place.slug} z${zoom}: ${domLabels.length} DOM labels, ${inks.length} native ink boxes, ${named.length} named overlaps, ${street.length} street-name overlaps`);
    } finally {
      await page.close();
    }
  }
}
await browser.close();

const failures = report.screens.filter((s) => s.namedLabelOverlaps > 0 || s.streetNameOverlaps > 2);
report.status = failures.length === 0 ? "pass" : "fail";
writeFileSync(path.join(ROOT, "docs", "qa", "label-overlap.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(`\nlabel-overlap: ${report.status} → docs/qa/label-overlap.json`);
if (failures.length > 0) process.exit(1);
