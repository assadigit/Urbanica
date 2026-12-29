import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.argv[2] ?? "http://127.0.0.1:4173";
const SHOTS = process.argv[3] ?? "/tmp/b-cal";
mkdirSync(SHOTS, { recursive: true });

const errors = [];
const browser = await chromium.launch();

async function capture(page, name) {
	await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function openOverlayControls(page) {
	// the layer control sits inside the scope card's disclosure, which
	// collapses to its title row once a suburb is selected: open the card
	// (the .u-scope-toggle) before the control's own head
	const scopeToggle = page.locator('.u-scope[data-testid="scope-card"] .u-scope-toggle');
	if ((await scopeToggle.count()) > 0) {
		const expanded = await scopeToggle.first().getAttribute("aria-expanded");
		if (expanded !== "true") {
			await scopeToggle.first().click({ timeout: 8000 });
			await page.waitForTimeout(500);
		}
	}
	const head = page.locator('[data-testid="layer-control"] .u-layer-head');
	if ((await head.count()) > 0) {
		await head.first().scrollIntoViewIfNeeded();
		const expanded = await head.first().getAttribute("aria-expanded");
		if (expanded !== "true") {
			await head.first().click({ timeout: 8000 });
			await page.waitForTimeout(600);
		}
		const expandedNow = await head.first().getAttribute("aria-expanded");
		return expandedNow === "true";
	}
	return false;
}

async function toggle(page, id, on) {
	// the control exists in both the panel and the phone sheet; use the
	// first VISIBLE instance (the compact panel)
	const boxes = page.locator(`input[data-testid="overlay-${id}"]`);
	for (let i = 0; i < (await boxes.count()); i++) {
		const box = boxes.nth(i);
		if (!(await box.isVisible())) continue;
		await box.scrollIntoViewIfNeeded();
		const checked = await box.isChecked();
		if (on !== checked) {
			await box.click({ timeout: 8000 });
			await page.waitForTimeout(350);
		}
		return true;
	}
	return false;
}

for (const viewport of [
	{ width: 1280, height: 800, tag: "desktop" },
	{ width: 390, height: 844, tag: "phone" },
]) {
	const page = await browser.newPage({ viewport });
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(`${viewport.tag}: ${m.text().slice(0, 160)}`);
	});
	page.on("pageerror", (e) => errors.push(`${viewport.tag} pageerror: ${String(e).slice(0, 160)}`));
	await page.goto(BASE, { waitUntil: "load", timeout: 30000 });
	await page.waitForTimeout(4500);
	await capture(page, `${viewport.tag}-opening`);

	const input = page.getByTestId("search-box").locator("input");
	const zoomOut = page.getByRole("button", { name: "Zoom out" });
	const zoomIn = page.getByRole("button", { name: "Zoom in" });

	// the network band: search East Melbourne, zoom out into the locality band
	await input.click();
	await input.fill("east-melbourne");
	await page.keyboard.press("Enter");
	await page.waitForTimeout(5000);
	for (let i = 0; i < 3; i++) { await zoomOut.click(); await page.waitForTimeout(900); }
	await page.waitForTimeout(1500);
	await capture(page, `${viewport.tag}-z11`);
	await zoomIn.click();
	await page.waitForTimeout(1500);
	await capture(page, `${viewport.tag}-z12.5`);

	// the detail band in Footscray (taxi ranks + greengrocers there)
	await input.click();
	await input.fill("footscray");
	await page.keyboard.press("Enter");
	await page.waitForTimeout(5000);
	await capture(page, `${viewport.tag}-footscray-fit`);
	await zoomIn.click();
	await page.waitForTimeout(2500);
	await capture(page, `${viewport.tag}-footscray-z15`);
	await zoomIn.click();
	await page.waitForTimeout(2500);
	await capture(page, `${viewport.tag}-footscray-z16`);

	// overlay toggles at z15: the layer control is Agent C's, still on its own
	// PR (#69) — it is not in this worktree, so the toggle check waits for the
	// merge; the visibility wiring itself is unit-tested (overlayGroups.test)
	if (false && (await openOverlayControls(page))) {
		const ids = ["streets", "transit", "shopping", "landmarks", "parks", "taxi"];
		for (const id of ids) await toggle(page, id, false);
		await page.waitForTimeout(900);
		await capture(page, `${viewport.tag}-footscray-all-off`);
		for (const id of ids) await toggle(page, id, true);
		await page.waitForTimeout(600);
		await capture(page, `${viewport.tag}-footscray-restored`);
	} else {
		// the control is not on this page build; record it
		errors.push(`${viewport.tag}: layer control not found`);
	}
	await page.close();
}

await browser.close();
console.log("errors:", errors.length ? errors.join("\n") : "(none)");
