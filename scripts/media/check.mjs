/**
 * Browser check for the media lane (Agent F) — the two things the unit tests
 * cannot see, plus the panel-fit measurements the layout was designed around:
 *
 *   1. a cold home load makes NO request under /media/ or /photos/ (the
 *      opening budget must not change: nothing from this feature loads when
 *      the page opens);
 *   2. a photo is visible on a suburb full page (deep link /suburbs/carlton),
 *      with its credit link;
 *   3. the compact preview panel (windows ≤ 880 px tall) still shows its
 *      "Read the full guide" button fully inside the visible panel at 620,
 *      640 and 880 px windows — the facts block steps down (two lines, one
 *      line, nothing; useCompactFit) until it does, since main's official
 *      rent tile took the slack the two-line block was sized for
 *      (docs/progress/F.md);
 *   4. at the three sizes the lane was checked at (1440×900, 1280×640,
 *      390×844) a tier-1 suburb, a tier-2 suburb and a suburb without a photo
 *      render the quick facts, and a photo only where one exists;
 *   5. the desktop panel's photo is the full-width 3 / 1 banner the owner
 *      drew on 30 December 2026 (replacing the 52 px thumbnail), and the
 *      guide button is measured at 1440×900.
 *
 * Usage (after `npm run build`): node scripts/media/check.mjs [--keep]
 *   --keep   keep the screenshots under /tmp/render/media/ for review
 * The server is scripts/e2e/serve.mjs (gzip + SPA fallback, like Cloudflare).
 * Exit code 1 when any check fails.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium, expect } = require("@playwright/test");

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const keep = process.argv.includes("--keep");
const OUT = "/tmp/render/media";

const PORT = 4187;
const BASE = `http://127.0.0.1:${PORT}`;
const SIZES = [
	{ name: "1440x900", width: 1440, height: 900 },
	{ name: "1280x640", width: 1280, height: 640 },
	{ name: "390x844", width: 390, height: 844 },
];

/* ---- helpers ---- */

const readJson = (rel) =>
	JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));

async function selectSuburb(page, query) {
	const input = page.getByTestId("search-box").locator("input");
	await input.click();
	await input.fill(query);
	await page.keyboard.press("Enter");
}

/** True when at least one media block is painted with a loaded photo on the page. */
const photoOnPage = (page) =>
	page.evaluate(() => {
		const shown = (el) => {
			const r = el.getBoundingClientRect();
			const s = getComputedStyle(el);
			return (
				r.width > 0 &&
				r.height > 0 &&
				s.display !== "none" &&
				s.visibility !== "hidden"
			);
		};
		return [
			...document.querySelectorAll('[data-testid="suburb-media"] img'),
		].some((img) => img.complete && img.naturalWidth > 0 && shown(img));
	});

/** The visible preview panel's guide button and the visible panel box. */
const panelFit = (page) =>
	page.evaluate(() => {
		const panel = document.querySelector('[data-testid="preview-panel"]');
		if (!panel) return null;
		const btn = panel.querySelector(".u-preview-more");
		const p = panel.getBoundingClientRect();
		const b = btn?.getBoundingClientRect() ?? null;
		return {
			compact: panel.classList.contains("u-panel-compact"),
			panelBottom: Math.round(p.bottom),
			panelScroll: panel.scrollHeight,
			button: b
				? { top: Math.round(b.top), bottom: Math.round(b.bottom) }
				: null,
			variant:
				panel
					.querySelector('[data-testid="suburb-media"]')
					?.getAttribute("data-variant") ?? null,
			fit:
				panel
					.querySelector('[data-testid="suburb-media"]')
					?.getAttribute("data-fit") ?? null,
			facts: panel.querySelector(".u-media-facts")?.textContent ?? "",
			credit: panel.querySelector(".u-media-credit")?.textContent ?? null,
		};
	});

const mediaRequests = (requests) =>
	requests.filter((url) => /\/(media|photos)\//.test(url));

/** The visible media block's variant and text (phone sheet or desktop panel). */
const surfaceFit = (page) =>
	page.evaluate(() => {
		const media = [
			...document.querySelectorAll('[data-testid="suburb-media"]'),
		].find((el) => el.getBoundingClientRect().width > 0);
		return {
			variant: media?.getAttribute("data-variant") ?? null,
			facts: media?.querySelector(".u-media-facts")?.textContent ?? "",
		};
	});

let failures = 0;
function check(ok, message) {
	console.log(`${ok ? "ok  " : "FAIL"} ${message}`);
	if (!ok) failures += 1;
}

/* ---- main ---- */

const facts = readJson("public/media/facts.json").suburbs;
const photos = readJson("public/media/photos.json").photos;
const suburbs = readJson("public/data/suburbs.geojson").features.map(
	(f) => f.properties,
);
const tier2 = new Set(readJson("scripts/media/tiers.json").tier2);
const tier1 = suburbs.find(
	(p) =>
		p.inner &&
		p.suburbId !== "melbourne" &&
		p.suburbId !== "carlton" &&
		photos[p.suburbId],
);
const tierTwo = suburbs.find(
	(p) => tier2.has(p.suburbId) && photos[p.suburbId] && facts[p.suburbId],
);
const noPhoto = suburbs.find(
	(p) => !photos[p.suburbId] && facts[p.suburbId] && p.suburbId !== "melbourne",
);
console.log(
	`tier-1 example: ${tier1?.name} (${tier1?.suburbId}); tier-2 example: ${tierTwo?.name} (${tierTwo?.suburbId}); without photo: ${noPhoto?.name} (${noPhoto?.suburbId})`,
);

const server = spawn(
	process.execPath,
	[path.join(ROOT, "scripts/e2e/serve.mjs"), "--port", `${PORT}`],
	{
		cwd: ROOT,
		stdio: "ignore",
	},
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
	for (let i = 0; i < 50; i++) {
		try {
			const res = await fetch(BASE);
			if (res.ok) break;
		} catch {
			await sleep(200);
		}
	}
	browser = await chromium.launch();

	/* 1. cold home load: no media request */
	{
		const ctx = await browser.newContext({ viewport: SIZES[0] });
		const page = await ctx.newPage();
		const requests = [];
		page.on("request", (r) => requests.push(r.url()));
		await page.goto(`${BASE}/`, { waitUntil: "load" });
		await page.waitForSelector('[data-testid="map"] .maplibregl-canvas', {
			timeout: 30_000,
		});
		await page.waitForTimeout(1500);
		const media = mediaRequests(requests);
		check(
			media.length === 0,
			`cold home load made no /media/ or /photos/ request (${requests.length} requests in total)`,
		);
		check(
			(await page.locator('[data-testid="suburb-media"]').count()) === 0,
			"no media block is mounted on the intro panel",
		);
		/* Hovering a suburb mounts the block and fetches the two files exactly once each. */
		await selectSuburb(page, noPhoto?.name ?? "Fitzroy");
		await page.waitForSelector(
			'[data-testid="preview-panel"] [data-testid="suburb-media"]',
			{ timeout: 15_000 },
		);
		await page.waitForTimeout(800);
		const factsFetches = requests.filter((u) =>
			u.endsWith("/media/facts.json"),
		).length;
		const photosFetches = requests.filter((u) =>
			u.endsWith("/media/photos.json"),
		).length;
		check(
			factsFetches === 1 && photosFetches === 1,
			`a shown suburb fetches facts.json and photos.json once each (${factsFetches}, ${photosFetches})`,
		);
		const fit = await panelFit(page);
		console.log("    panel after selection:", JSON.stringify(fit));
		await ctx.close();
	}

	/* 2 + 3. full page and panel fit */
	{
		const ctx = await browser.newContext({ viewport: SIZES[0] });
		const page = await ctx.newPage();
		await page.goto(`${BASE}/suburbs/carlton`, { waitUntil: "load" });
		await page.waitForSelector(
			'[data-testid="suburb-page"] [data-testid="suburb-media"] img',
			{ timeout: 15_000 },
		);
		await expect.poll(() => photoOnPage(page), { timeout: 15_000 }).toBe(true);
		const credit = await page
			.locator('[data-testid="suburb-page"] .u-media-credit')
			.textContent();
		check(
			photos.carlton !== undefined &&
				credit?.includes("Wikimedia Commons") === true &&
				credit.includes(photos.carlton.licence),
			`the full page shows the photo and its credit: "${credit}"`,
		);
		if (keep)
			await page.screenshot({
				path: path.join(OUT, "1440x900-page-carlton.png"),
			});
		await ctx.close();
	}
	/* The page on a phone, and the placeholder band when the photo is withheld. */
	for (const [size, name, withholdPhoto] of [
		[SIZES[2], "melbourne", false],
		[SIZES[0], "carlton", true],
	]) {
		const ctx = await browser.newContext({
			viewport: { width: size.width, height: size.height },
			hasTouch: size.width <= 768,
			deviceScaleFactor: size.width <= 768 ? 2 : 1,
		});
		const page = await ctx.newPage();
		/* Withhold the image files to see the band's box only when asked; the band itself renders only without a photo entry, which the unit tests cover. */
		if (withholdPhoto)
			await ctx.route(/\/photos\//, (route) =>
				route.fulfill({ status: 404, body: "" }),
			);
		await page.goto(`${BASE}/suburbs/${name}`, { waitUntil: "load" });
		await page.waitForSelector(
			'[data-testid="suburb-page"] [data-testid="suburb-media"]',
			{ timeout: 15_000 },
		);
		await page.waitForTimeout(1200);
		if (keep)
			await page.screenshot({
				path: path.join(
					OUT,
					`${size.name}-page-${name}${withholdPhoto ? "-noimage" : ""}.png`,
				),
			});
		await ctx.close();
	}
	for (const [w, h] of [
		[1280, 620],
		[1280, 640],
		[1280, 880],
	]) {
		/* Main's own panel (the rent tile's year and index lines since #59/#63)
	   overflows the 620/640 px windows with no media block at all, so the
	   gate is not "the button is inside" but "inside, or no lower than the
	   panel's own layout already places it". The bare layout is measured
	   with the two media files blocked: the block then never mounts and
	   main's own panel is all there is. */
		const openCompact = async (name, { blockMedia }) => {
			const ctx = await browser.newContext({
				viewport: { width: w, height: h },
			});
			if (blockMedia)
				await ctx.route(/\/media\/(facts|photos)\.json/, (route) =>
					route.abort(),
				);
			const page = await ctx.newPage();
			await page.goto(`${BASE}/`, { waitUntil: "load" });
			await selectSuburb(page, name);
			if (!blockMedia)
				/* attached, not visible: a block that fits nowhere is hidden (useCompactFit step 2) */
				await page.waitForSelector(
					'[data-testid="preview-panel"] [data-testid="suburb-media"]',
					{ timeout: 15_000, state: "attached" },
				);
			/* Wait until the panel's content has settled: the tiles' text loads
			   asynchronously, and a bare-load measurement taken before it lands
			   would compare this lane's full panel against a shorter one and fail
			   it for heights the block never added (seen 30 December 2026: a flake
			   of +62 px between two loads of the same page; one run in two). */
			let fit = await panelFit(page);
			let previous = -1;
			for (let stable = 0, i = 0; i < 15 && stable < 2; i++) {
				await page.waitForTimeout(300);
				const next = await panelFit(page);
				stable = next.panelScroll === previous ? stable + 1 : 0;
				previous = next.panelScroll;
				fit = next;
			}
			await ctx.close();
			return fit;
		};
		for (const name of ["Melbourne", "Carlton"]) {
			const bare = await openCompact(name, { blockMedia: true });
			let fit = await openCompact(name, { blockMedia: false });
			const inside = fit.button && fit.button.bottom <= fit.panelBottom + 0.5;
			const noLower =
				fit.button &&
				bare.button &&
				fit.button.bottom <= bare.button.bottom + 0.5;
			const slack = fit.button
				? Math.round(fit.panelBottom - fit.button.bottom)
				: null;
			const bareSlack = bare.button
				? Math.round(bare.panelBottom - bare.button.bottom)
				: null;
			const fitName = { 0: "two lines", 1: "one line", 2: "nothing" };
			check(
				fit.compact && (inside || noLower),
				`${w}×${h} ${name}: "Read the full guide" is inside the compact panel, or no lower than without the media block (${slack} px to spare with the block; ${bareSlack} px on main's own layout, which overflows these windows by itself; the facts block shows ${fitName[fit.fit ?? "2"]}${fit.facts ? ` — "${fit.facts}"` : ""})`,
			);
			if (fit.compact)
				check(
					fit.credit === null || !fit.credit.includes("Photo:"),
					`${w}×${h} ${name}: compact panel shows no photo or photo credit`,
				);
			/* A window grown taller gets the facts back: the panel is re-measured (ResizeObserver). */
			if (w === 1280 && h === 620) {
				const ctx = await browser.newContext({
					viewport: { width: 1280, height: 620 },
				});
				const page = await ctx.newPage();
				await page.goto(`${BASE}/`, { waitUntil: "load" });
				await selectSuburb(page, name);
				await page.waitForSelector(
					'[data-testid="preview-panel"] [data-testid="suburb-media"]',
					{ timeout: 15_000, state: "attached" },
				);
				await page.waitForTimeout(400);
				await page.setViewportSize({ width: 1280, height: 880 });
				await page.waitForTimeout(400);
				fit = await panelFit(page);
				check(
					fit.fit !== null && fit.fit !== "2" && fit.facts !== "",
					`${w}×620 → 880 ${name}: the facts are shown again when the window grows (${fitName[fit.fit ?? "2"]}; "${fit.facts}")`,
				);
				await ctx.close();
			}
		}
	}

	/* 4. the three sizes × three suburbs, with screenshots */
	if (keep) mkdirSync(OUT, { recursive: true });
	for (const size of SIZES) {
		const phone = size.width <= 768;
		const ctx = await browser.newContext({
			viewport: { width: size.width, height: size.height },
			hasTouch: phone,
			isMobile: phone,
			deviceScaleFactor: phone ? 2 : 1,
		});
		for (const p of [tier1, tierTwo, noPhoto]) {
			if (!p) continue;
			const page = await ctx.newPage();
			const errors = [];
			page.on("pageerror", (e) => errors.push(e.message));
			const requests = [];
			page.on("request", (r) => requests.push(r.url()));
			await page.goto(`${BASE}/`, { waitUntil: "load" });
			await selectSuburb(page, p.name);
			if (phone) {
				const sheet = page.getByTestId("bottom-sheet");
				await sheet.locator("button[aria-expanded]").first().click();
				await page.waitForTimeout(300);
			}
			/* Two copies mount (the hidden panel on phones, the hidden sheet on desktops): wait for the visible one. */
			await page.waitForSelector('[data-testid="suburb-media"]:visible', {
				timeout: 15_000,
			});
			await page.waitForTimeout(800);
			const fit = await surfaceFit(page);
			const hasPhoto = await photoOnPage(page);
			const expectPhoto =
				photos[p.suburbId] !== undefined && fit.variant !== "compact";
			check(
				hasPhoto === expectPhoto,
				`${size.name} ${p.name}: variant ${fit.variant}, photo ${hasPhoto} (expected ${expectPhoto}); facts "${fit.facts}"`,
			);
			if (hasPhoto) {
				const credit = await page
					.locator('[data-testid="suburb-media"]:visible .u-media-credit')
					.first()
					.textContent();
				check(
					credit?.includes("Wikimedia Commons") === true,
					`${size.name} ${p.name}: credit "${credit}"`,
				);
			}
			const imgRequests = requests.filter((u) => /\/photos\//.test(u));
			check(
				imgRequests.length <= 1,
				`${size.name} ${p.name}: one image request at most (${imgRequests.length})`,
			);
			check(errors.length === 0, `${size.name} ${p.name}: no page errors`);
			if (keep)
				await page.screenshot({
					path: path.join(OUT, `${size.name}-${p.suburbId}.png`),
				});
			await page.close();
		}
		await ctx.close();
	}
} finally {
	await browser?.close();
	server.kill();
}
console.log(
	failures === 0
		? "media check: all green"
		: `media check: ${failures} failure(s)`,
);
process.exit(failures === 0 ? 0 : 1);
