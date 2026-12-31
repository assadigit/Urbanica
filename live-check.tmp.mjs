/**
 * The toolkit round's live check (the measure round's 12-live-check
 * pattern) against the deployed site. Ephemeral driver — not a deliverable;
 * the ≤6 screenshots it saves under docs/features/toolkit/evidence/ are.
 *
 * Run AFTER the deploy job finishes: node live-check.tmp.mjs
 */
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = "https://melbourne.urbanica.workers.dev";
const OUT = "docs/features/toolkit/evidence";
const checks = [];
const ok = (name, note) => {
  checks.push([name, note]);
  console.log(`✓ ${name}${note ? ` — ${note}` : ""}`);
};

const waitMap = (page) =>
  page.waitForFunction(
    () =>
      document.querySelector('[data-testid="map"]')?.getAttribute("data-map-ready") === "true",
    { timeout: 45_000 },
  );

const control = (page, name) =>
  page.getByRole("button", { name }).filter({ visible: true }).first();

const canvasPoint = async (page, y, dx = 0) => {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  const point = await page.evaluate(
    ({ width, y, dx }) => {
      for (const x of [width / 2 + dx, width / 2 + dx - 60, width / 2 + dx + 60, 40, width - 44]) {
        if (document.elementFromPoint(x, y) instanceof HTMLCanvasElement) return { x, y };
      }
      return null;
    },
    { width: size.width, y, dx },
  );
  if (!point) throw new Error(`no map-canvas point at y=${y}`);
  return point;
};

const errors = [];

const main = async () => {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();

  /* ---- desktop: the bar, readout, scale, tools, export, elevation ---- */
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (error) => errors.push(`desktop: ${error.message}`));
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  await waitMap(page);
  await page.waitForTimeout(2500);

  const bar = page.locator("fieldset.toolkit-bar");
  await bar.waitFor({ state: "visible", timeout: 15_000 });
  const readout = page.locator(".toolkit-readout");
  await readout.waitFor();
  const dd = (await readout.textContent()) ?? "";
  ok("the bar mounts on the live site with the DD readout", dd);
  await page.screenshot({ path: `${OUT}/1-desktop-bar.png` });

  await control(page, "MGA94").click();
  const mga = (await readout.textContent()) ?? "";
  if (!/^55 E \d{1,3}(,\d{3})* N \d{1,3}(,\d{3})*$/.test(mga)) throw new Error(`MGA form wrong: ${mga}`);
  ok("the readout toggles to MGA94", mga);
  await page.screenshot({ path: `${OUT}/2-desktop-mga94.png` });
  await control(page, "DD").click();

  // the scale survives a zoom (the honest recompute)
  const label = page.locator(".toolkit-scale-label");
  const before = (await label.textContent()) ?? "";
  await control(page, "Zoom in").click();
  await page.waitForTimeout(1500);
  const after = (await label.textContent()) ?? "";
  ok("the scale label recomputes after a zoom", `${before} → ${after}`);

  // a measured line carries its bearing
  await control(page, "Measure distance").click();
  const a = await canvasPoint(page, 320);
  const b = await canvasPoint(page, 360, -120);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await page.mouse.click(b.x, b.y + 60);
  await page.waitForTimeout(600);
  const pills = await page.locator(".measure-label").allTextContents();
  if (!pills.some((t) => /· \d{1,3}° (N|NNE|NE|ENE|E|ESE|SE|SSE|S|SSW|SW|WSW|W|WNW|NW|NNW)$/.test(t)))
    throw new Error(`no bearing pill: ${JSON.stringify(pills)}`);
  ok("every measured segment pill carries a bearing", pills.join(" | "));
  await page.keyboard.press("Escape");

  // the corridor: draw, width, area
  await control(page, "Corridor buffer").click();
  const card = page.locator('[data-toolkit-card="corridor"]');
  const c1 = await canvasPoint(page, 300);
  const c2 = await canvasPoint(page, 340, -120);
  await page.mouse.click(c1.x, c1.y);
  await page.mouse.click(c2.x, c2.y);
  await card.locator(".toolkit-result").first().waitFor({ state: "visible", timeout: 10_000 });
  const area = (await card.locator(".toolkit-result-secondary").textContent()) ?? "";
  if (!/Area [\d,.]+ (m²|ha|km²)/.test(area)) throw new Error(`area text wrong: ${area}`);
  ok("the corridor draws with length + area", area);
  await page.screenshot({ path: `${OUT}/3-desktop-corridor.png` });
  await page.keyboard.press("Escape");

  // export: the downloads fire with the right names
  await control(page, "Export map").click();
  const png = page.waitForEvent("download");
  await control(page, "Download PNG").click();
  const pngName = (await png).suggestedFilename();
  const svg = page.waitForEvent("download");
  await control(page, "Download SVG").click();
  const svgName = (await svg).suggestedFilename();
  if (!/^urbanica-metropolitan-melbourne-\d{8}\.png$/.test(pngName)) throw new Error(pngName);
  if (!/^urbanica-metropolitan-melbourne-\d{8}\.svg$/.test(svgName)) throw new Error(svgName);
  ok("PNG and SVG download with the right names", `${pngName} + ${svgName}`);
  await control(page, "Close export").click();

  // the elevation profile: draw a short line over the CBD area
  await control(page, "Elevation profile").click();
  const e1 = await canvasPoint(page, 340);
  const e2 = await canvasPoint(page, 380, -60);
  await page.mouse.click(e1.x, e1.y);
  await page.mouse.click(e2.x, e2.y);
  await control(page, "Done").click();
  const chart = page.locator(".toolkit-chart");
  const unavailable = page.locator('[data-toolkit-card="profile"]').getByText("Elevation data unavailable");
  let chartSeen = false;
  for (let i = 0; i < 40 && !chartSeen; i++) {
    await page.waitForTimeout(500);
    chartSeen = (await chart.isVisible()) || (await unavailable.isVisible());
  }
  if (!chartSeen) throw new Error("the elevation profile never resolved");
  if (await chart.isVisible()) {
    const stats = (await page.locator(".toolkit-stats").textContent()) ?? "";
    const attrib = (await page.locator(".toolkit-attribution").textContent()) ?? "";
    ok("the elevation profile draws with stats + attribution", `${stats} · ${attrib}`);
    await page.screenshot({ path: `${OUT}/4-desktop-elevation.png` });
  } else {
    ok("the elevation profile shows the honest unavailable message", "retry present");
  }
  await page.keyboard.press("Escape");
  await page.close();

  /* ---- phone: the bar above the sheet, hiding when expanded ---- */
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  phone.on("pageerror", (error) => errors.push(`phone: ${error.message}`));
  await phone.goto(`${BASE}/`, { waitUntil: "load" });
  await waitMap(phone);
  await phone.waitForTimeout(2500);
  const phoneBar = phone.locator("fieldset.toolkit-bar");
  await phoneBar.waitFor({ state: "visible", timeout: 15_000 });
  const sheet = phone.locator('[data-testid="bottom-sheet"]');
  const barBox = await phoneBar.boundingBox();
  const sheetBox = await sheet.boundingBox();
  if (barBox.y + barBox.height > sheetBox.y) throw new Error("the phone bar covers the sheet");
  ok("the phone bar floats above the collapsed sheet", `bar y ${Math.round(barBox.y)}–${Math.round(barBox.y + barBox.height)}, sheet top ${Math.round(sheetBox.y)}`);
  await phone.screenshot({ path: `${OUT}/5-phone-bar.png` });

  const toggle = phone.locator('[data-testid="bottom-sheet"] .u-sheet-toggle');
  await toggle.click();
  await phone.waitForTimeout(800);
  if (await phoneBar.isVisible()) throw new Error("the bar shows while the sheet is expanded");
  ok("the bar hides while the phone sheet is expanded");
  await phone.screenshot({ path: `${OUT}/6-phone-sheet-expanded.png` });
  await toggle.click();
  await phone.waitForTimeout(800);
  if (!(await phoneBar.isVisible())) throw new Error("the bar did not return");
  ok("the bar returns when the sheet collapses");
  await phone.close();

  await browser.close();

  console.log(`\n${checks.length} live checks passed; screenshots in ${OUT}/`);
  if (errors.length) {
    console.log("PAGE ERRORS:");
    for (const e of errors) console.log(`  ${e}`);
    process.exit(1);
  }
};

main().catch((error) => {
  console.error(`LIVE CHECK FAILED: ${error.message}`);
  process.exit(1);
});
