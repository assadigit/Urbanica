import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const reqs = { shopping: false, spriteJson: false, spritePng: false };
page.on("request", (r) => {
	if (r.url().includes("shopping.json")) reqs.shopping = true;
	if (r.url().includes("sprites/shopping.json")) reqs.spriteJson = true;
	if (r.url().includes("sprites/shopping.png")) reqs.spritePng = true;
});
await page.goto("http://127.0.0.1:4173/", { waitUntil: "load" });
await page.waitForTimeout(4500);
const input = page.getByTestId("search-box").locator("input");
await input.click(); await input.fill("footscray"); await page.keyboard.press("Enter");
await page.waitForTimeout(5000);
for (let i = 0; i < 3; i++) { await page.getByRole("button", { name: "Zoom in" }).click(); await page.waitForTimeout(1400); }
await page.waitForTimeout(2500);
console.log("requests:", JSON.stringify(reqs));
const zoomish = await page.evaluate(() => {
	const entries = performance.getEntriesByType("resource").filter((e) => e.name.includes("/data/detail/"));
	return entries.length;
});
console.log("tile requests:", zoomish);
await browser.close();
