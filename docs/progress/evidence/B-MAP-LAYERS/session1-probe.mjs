// Session 1 fixture probe for Agent B: drives the built app through its
// public UI (search box, zoom buttons) against the committed fixture
// mounted under dist/data, and records screenshots + console errors.
import { createRequire } from "node:module";
const { chromium } = createRequire("/home/z/projects/draft-51f2fd8d-b21e-4613-8d0d-76bc63615246/Urbanica/worktrees/b-map-layers/package.json")("@playwright/test");
import { mkdirSync } from "node:fs";

const BASE = "http://127.0.0.1:4174";
const EVIDENCE = process.argv[2] ?? "/tmp/b-vis/shots";
mkdirSync(EVIDENCE, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(BASE);
await page.waitForSelector('[data-testid="map"] .maplibregl-canvas', { timeout: 30000 });
await page.waitForTimeout(4500); // opening view: no tiles should load yet
await page.screenshot({ path: `${EVIDENCE}/01-opening-z9.png` });
const openingBand = await page.evaluate(() =>
  document.querySelector('[data-testid="map"]')?.getAttribute("data-zoom-band"));

// search a CBD-adjacent suburb to get a detail-band camera, then zoom in
const input = page.getByTestId("search-box").locator("input");
await input.click();
await input.fill("West Melbourne");
await page.keyboard.press("Enter");
await page.waitForTimeout(4500); // let the flight land
await page.screenshot({ path: `${EVIDENCE}/02-selection.png` });

// step the camera in with the zoom buttons until deep in the detail band
for (let i = 0; i < 5; i++) {
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.waitForTimeout(900);
}
await page.waitForTimeout(2500); // let the z15 tiles arrive and paint
await page.screenshot({ path: `${EVIDENCE}/03-cbd-z15.png` });
const band15 = await page.evaluate(() =>
  document.querySelector('[data-testid="map"]')?.getAttribute("data-zoom-band"));

// zoom 16 (overzoom of z15)
await page.getByRole("button", { name: "Zoom in" }).click();
await page.waitForTimeout(2200);
await page.screenshot({ path: `${EVIDENCE}/04-cbd-z16.png` });

// drag south-west across the bay tiles (missing/zero-byte tile path):
// 300px of real mouse drag
await page.mouse.move(640, 400);
await page.mouse.down();
for (let y = 400; y <= 640; y += 16) await page.mouse.move(640, y, { steps: 1 });
await page.mouse.up();
await page.waitForTimeout(2200);
await page.screenshot({ path: `${EVIDENCE}/05-after-drag.png` });

const summary = await page.evaluate(() => ({
  band: document.querySelector('[data-testid="map"]')?.getAttribute("data-zoom-band"),
  canvas: !!document.querySelector(".maplibregl-canvas"),
}));
console.log(JSON.stringify({ openingBand, band15, summary, consoleErrors: errors }, null, 1));
await browser.close();
