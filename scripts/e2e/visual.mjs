#!/usr/bin/env node
/**
 * Visual harness — captures the states of orchestrator/CONTRACTS.md §7
 * and docs/UI-UX-LAWS.md §8 (overview, transition, inner-city locality,
 * outer-fringe locality, selected suburb, legend/scope card open, council
 * index, key centres; plus the overview and inner-city locality under
 * prefers-reduced-motion) at 1280×800, 1024×768 and 390×844 into
 * docs/qa/, with a manifest that records the commit, the environment and
 * the contract hooks observed in every shot.
 *
 * Opt-in by design (it writes PNGs): it is not part of `npm run e2e`.
 *   npm run build
 *   node scripts/e2e/visual.mjs [--port 4180] [--out docs/qa] [--skip-serve]
 *                               [--only overview,transition] [--viewports desktop,phone]
 *
 * States are reached through public interfaces only — the zoom buttons,
 * the search box, deep links, the shell's test ids — so the shots show
 * what a visitor gets. A surface that the build does not render yet (a
 * lane not merged) is recorded as "unavailable" in the manifest instead
 * of being faked. Every PNG must stay under 400 KB and the set under
 * 10 MB (orchestrator/AGENT-RULES.md §4). An over-budget shot is re-encoded
 * as a ≤256-colour palette PNG (see fitFileBudget below); the manifest
 * records both the raw and final byte counts (`quantizedFrom`).
 */
import { spawn, execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { mapReady, markerAnchors, overlaySnapshot, samplePatches, setCanvasOnly, zoomBand } from "./lib/dom.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("@playwright/test");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const args = process.argv.slice(2);
const arg = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i !== -1 ? args[i + 1] : fallback;
};
const PORT = Number.parseInt(arg("port", "4180"), 10); // 4180: free of the WHATWG bad-port list and of the 4173/4174 other lanes use
const OUT = path.resolve(ROOT, arg("out", "docs/qa"));
const SKIP_SERVE = args.includes("--skip-serve");
/** comma lists from the CLI; an absent or empty list means "all" */
const list = (name) => {
	const value = arg(name, "").split(",").filter(Boolean);
	return value.length > 0 ? value : null;
};
const ONLY = list("only");
const VIEWPORT_FILTER = list("viewports");

const MAX_FILE_BYTES = 400 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;

const VIEWPORTS = [
	{ label: "desktop", width: 1280, height: 800 },
	{ label: "narrow-desktop", width: 1024, height: 768 },
	{ label: "phone", width: 390, height: 844, mobile: true },
].filter((v) => !VIEWPORT_FILTER || VIEWPORT_FILTER.includes(v.label));

const STATES = ["overview", "transition", "locality-inner", "locality-fringe", "selected", "legend-open", "council-index", "key-centres"];
const REDUCED_MOTION_STATES = ["overview", "locality-inner"];
/** the fringe localities tried in order (spec.md §6.2; Warburton and Flinders are the named cases) */
const FRINGE = ["warburton", "flinders", "sorrento"];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const git = (command) => {
	try {
		return execSync(`git ${command}`, { cwd: ROOT, encoding: "utf8" }).trim();
	} catch {
		return null;
	}
};

/**
 * The optional sharp re-encoder (a declared devDependency; also present via
 * wrangler). Loaded lazily so a tree without it still runs the harness and
 * reports the over-budget file honestly instead of crashing at import.
 */
const createSharp = () => {
	try {
		return require("sharp");
	} catch {
		return null;
	}
};

/**
 * Keeps a captured shot inside the per-file budget. An over-budget PNG is
 * re-encoded as a ≤256-colour palette PNG (pngquant-style, sharp): visually
 * lossless for this map's flat fills, outlines and labels — the only
 * smooth ramp is the white fade, which dithers cleanly — and far smaller
 * (the known case, the 2× phone transition shot: 416 KB raw → ~181 KB).
 * In-budget shots are left byte-exact as captured. The orchestrator's
 * call on the round-3 REQUEST: keep the 400 KB rule and the 2× phone
 * captures, compress the one offender at the source. Returns the final
 * byte count and the raw count when a re-encode happened.
 */
async function fitFileBudget(file) {
	const raw = statSync(file).size;
	if (raw <= MAX_FILE_BYTES) return { bytes: raw, quantizedFrom: null };
	const reencode = createSharp();
	if (!reencode) return { bytes: raw, quantizedFrom: null };
	const buffer = await reencode(file)
		.png({ palette: true, colors: 256 })
		.toBuffer();
	writeFileSync(file, buffer);
	return { bytes: statSync(file).size, quantizedFrom: raw };
}

/** poll until fn returns a truthy value or the timeout passes */
async function until(fn, timeout, step = 200) {
	const end = Date.now() + timeout;
	for (;;) {
		const value = await fn();
		if (value) return value;
		if (Date.now() > end) return null;
		await sleep(step);
	}
}

const bands = ["overview", "transition", "locality", "detail"];
/** waits until the zoom band and the selected label's transform read the same twice (a flight has landed) */
async function settleCamera(page, timeout = 20_000) {
	let previous = "";
	const end = Date.now() + timeout;
	for (;;) {
		const state = await page.evaluate(() => {
			const band = document.querySelector('[data-testid="map"]')?.getAttribute("data-zoom-band") ?? "";
			const selected = document.querySelector(".suburb-label.is-selected");
			return `${band}|${selected instanceof HTMLElement ? selected.style.transform : ""}`;
		});
		if (state !== "" && state === previous) return state;
		if (Date.now() > end) return state;
		previous = state;
		await sleep(300);
	}
}
async function zoomToBand(page, target) {
	const targetIndex = bands.indexOf(target);
	await settleCamera(page);
	for (let i = 0; i < 6; i++) {
		const current = await page.evaluate(zoomBand);
		if (current === target) return current;
		if (current === null) {
			// no contract hook yet: one step from the opening reaches the transition band
			await page.getByRole("button", { name: target === "transition" ? "Zoom in" : "Zoom out" }).click();
			await sleep(500);
			return null;
		}
		const index = bands.indexOf(current);
		await page.getByRole("button", { name: index < targetIndex ? "Zoom in" : "Zoom out" }).click();
		await sleep(400);
		await settleCamera(page, 5_000);
	}
	return page.evaluate(zoomBand);
}

async function search(page, query) {
	const input = page.getByTestId("search-box").locator("input");
	await input.click();
	await input.fill(query);
	await page.keyboard.press("Enter");
}

const labelSelected = (page, name) =>
	page.locator(".suburb-label.is-selected").filter({ hasText: new RegExp(`^${name}$`) }).count();

async function openOverview(page) {
	await page.goto("/");
	await until(() => page.evaluate(mapReady), 30_000);
	await sleep(2_500); // let the first placement passes and the detail layers settle
}

/**
 * Scenery readings for the overview — the sample points and colour
 * classes of tests/e2e/scenery.e2e.ts: the view's projection fitted from
 * the centre markers, a canvas-only capture (DOM overlays hidden) and the
 * colour classes of the four sample patches. Recorded in the manifest so
 * the before/after evidence of the round-2 regression carries numbers,
 * not only pictures. Also writes the canvas-only capture next to the
 * normal shot.
 */
async function sceneryReadings(page, id) {
	const read = (file) => JSON.parse(readFileSync(path.join(ROOT, "public/data", file), "utf8"));
	const centres = read("strategic-centres.geojson");
	const parks = read("parks.geojson");
	const byId = new Map(centres.features.map((f) => [f.properties.centreId, f.geometry.coordinates]));
	const anchors = (await page.evaluate(markerAnchors)).filter((a) => byId.has(a.id));
	if (anchors.length < 3) return { status: "unavailable", note: `${anchors.length} marker anchors on screen` };
	const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
	const fitLine = (xs, ys) => {
		const n = xs.length;
		const mx = xs.reduce((a, b) => a + b, 0) / n;
		const my = ys.reduce((a, b) => a + b, 0) / n;
		let num = 0;
		let den = 0;
		for (let i = 0; i < n; i++) {
			num += (xs[i] - mx) * (ys[i] - my);
			den += (xs[i] - mx) ** 2;
		}
		const slope = num / den;
		return { slope, intercept: my - slope * mx, residual: Math.max(...xs.map((x, i) => Math.abs(slope * x + my - slope * mx - ys[i]))) };
	};
	const coords = anchors.map((a) => byId.get(a.id));
	const fx = fitLine(coords.map((c) => c[0]), anchors.map((a) => a.x));
	const fy = fitLine(coords.map((c) => merc(c[1])), anchors.map((a) => a.y));
	const project = ([lng, lat]) => ({ x: fx.slope * lng + fx.intercept, y: fy.slope * merc(lat) + fy.intercept });
	const royal = parks.features.find((f) => f.properties.name === "ROYAL PARK");
	if (!royal) return { status: "unavailable", note: "ROYAL PARK missing from parks.geojson" };
	const ring = (g) => {
		const out = [];
		const walk = (c) => (typeof c[0] === "number" ? out.push(c) : c.forEach(walk));
		walk(g.coordinates);
		return out;
	};
	const vertices = ring(royal.geometry);
	const parkBox = [Math.min(...vertices.map((v) => v[0])), Math.min(...vertices.map((v) => v[1])), Math.max(...vertices.map((v) => v[0])), Math.max(...vertices.map((v) => v[1]))];
	const a = project([parkBox[0], parkBox[1]]);
	const b = project([parkBox[2], parkBox[3]]);
	const around = (centre) => ({ x1: Math.floor(centre.x - 4), y1: Math.floor(centre.y - 4), x2: Math.ceil(centre.x + 4), y2: Math.ceil(centre.y + 4) });
	const patches = [
		{ id: "bay", ...around(project([144.95, -38.3])) },
		{ id: "park-window", x1: Math.floor(Math.min(a.x, b.x) - 1), y1: Math.floor(Math.min(a.y, b.y) - 1), x2: Math.ceil(Math.max(a.x, b.x) + 1), y2: Math.ceil(Math.max(a.y, b.y) + 1) },
		{ id: "regional", ...around(project([144.72, -37.4])) },
		{ id: "land", ...around(project([144.75, -37.55])) },
	];
	await page.evaluate(setCanvasOnly, true);
	try {
		await sleep(150);
		const canvasFile = path.join(OUT, id);
		const png = await page.screenshot({ path: canvasFile, type: "png" });
		const sampled = await page.evaluate(samplePatches, { b64: png.toString("base64"), patches });
		// the budget re-encode happens after the in-page sampling, which
		// read the raw capture, so the pixel classes are unchanged
		const fitCanvas = await fitFileBudget(canvasFile);
		const sum = (classes) => Object.values(classes).reduce((x, y) => x + y, 0);
		return {
			status: "captured",
			canvasOnlyFile: id,
			canvasOnlyBytes: fitCanvas.bytes,
			canvasOnlyQuantizedFrom: fitCanvas.quantizedFrom,
			zoom: Math.log2((fx.slope * 360) / 256),
			markers: anchors.length,
			maxResidualPx: Math.max(fx.residual, fy.residual),
			patches: Object.fromEntries(
				sampled.patches.map((p) => [
					p.id,
					{
						median: `#${p.median.map((c) => c.toString(16).padStart(2, "0")).join("")}`,
						blue: Math.round((p.classes.blue / sum(p.classes)) * 1000) / 1000,
						green: Math.round((p.classes.green / sum(p.classes)) * 1000) / 1000,
						white: Math.round((p.classes.white / sum(p.classes)) * 1000) / 1000,
						belowWhite: 255 - Math.min(...p.median),
					},
				]),
			),
		};
	} finally {
		await page.evaluate(setCanvasOnly, false);
	}
}

async function openSurface(page, testId) {
	// the panel and the sheet both carry the test id; the visible copy is the visitor's
	const surface = page.getByTestId(testId).filter({ visible: true }).first();
	const visible = async (locator) => locator.isVisible().then((v) => v, () => false);
	if (!(await visible(surface))) {
		const sheet = page.getByTestId("bottom-sheet");
		if (await visible(sheet)) {
			const toggle = sheet.locator("button[aria-expanded]").first();
			if ((await toggle.getAttribute("aria-expanded")) === "false") {
				await toggle.click();
				await sleep(600);
			}
		}
	}
	if (!(await visible(surface))) return false;
	const toggle = surface.locator("button[aria-expanded]").first();
	if ((await toggle.count()) > 0 && (await toggle.getAttribute("aria-expanded")) === "false") {
		await toggle.click();
		await sleep(500);
	}
	return true;
}

/** flies to a locality through the search box and stops in the locality band */
async function localityAt(page, query, displayName) {
	await search(page, query);
	const landed = await until(() => labelSelected(page, displayName).then((n) => n > 0), 12_000);
	if (!landed) return false;
	await sleep(800);
	await zoomToBand(page, "locality");
	await sleep(1_500);
	return true;
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);

async function captureState(page, state) {
	const note = {};
	switch (state) {
		case "overview":
			await openOverview(page);
			break;
		case "transition":
			await openOverview(page);
			await zoomToBand(page, "transition");
			await sleep(1_500);
			break;
		case "locality-inner":
			await openOverview(page);
			if (!(await localityAt(page, "carlton", "Carlton"))) return { status: "unavailable", note: "Carlton could not be reached through the search box" };
			break;
		case "locality-fringe": {
			await openOverview(page);
			let reached = null;
			for (const id of FRINGE) {
				const name = id.split("-").map(cap).join(" ");
				if (await localityAt(page, id, name)) {
					reached = name;
					break;
				}
			}
			if (!reached) return { status: "unavailable", note: `none of ${FRINGE.join(", ")} could be reached` };
			note.locality = reached;
			break;
		}
		case "selected":
			// select through the search box: Carlton's deep link is its content page, not the map
			await openOverview(page);
			await search(page, "carlton");
			if (!(await until(() => labelSelected(page, "Carlton").then((n) => n > 0), 15_000))) {
				return { status: "unavailable", note: "Carlton could not be selected through the search box" };
			}
			await sleep(1_500);
			break;
		case "legend-open":
			await openOverview(page);
			if (!(await openSurface(page, "scope-card"))) return { status: "unavailable", note: "scope-card (Agent C's legend / scope card) is not rendered by this build" };
			break;
		case "council-index":
			await openOverview(page);
			if (!(await openSurface(page, "council-index"))) return { status: "unavailable", note: "council-index (Agent C) is not rendered by this build" };
			break;
		case "key-centres":
			await openOverview(page);
			if (!(await openSurface(page, "key-centres"))) return { status: "unavailable", note: "key-centres (Agent C) is not rendered by this build" };
			break;
		default:
			throw new Error(`unknown state ${state}`);
	}
	return { status: "captured", note };
}

async function main() {
	if (!existsSync(path.join(ROOT, "dist", "index.html"))) {
		console.error("no build in dist/ — run `npm run build` first");
		process.exit(1);
	}
	const baseURL = `http://127.0.0.1:${PORT}`;
	let server = null;
	if (!SKIP_SERVE) {
		server = spawn(process.execPath, [path.join(ROOT, "scripts/e2e/serve.mjs"), "--dir", path.join(ROOT, "dist"), "--port", String(PORT)], {
			cwd: ROOT,
			stdio: "ignore",
		});
		const up = await until(async () => {
			try {
				const response = await fetch(baseURL);
				return response.ok;
			} catch {
				return false;
			}
		}, 20_000);
		if (!up) {
			server.kill();
			throw new Error(`the test server did not come up on port ${PORT} (is another server holding it? use --port)`);
		}
	}

	rmSync(OUT, { recursive: true, force: true });
	mkdirSync(OUT, { recursive: true });

	const browser = await chromium.launch();
	const chromiumVersion = browser.version();
	const shots = [];
	const failures = [];
	try {
		for (const viewport of VIEWPORTS) {
			for (const reducedMotion of [false, true]) {
				if (reducedMotion && viewport.label === "narrow-desktop") continue; // desktop + phone carry the reduced-motion pair
				const states = (reducedMotion ? REDUCED_MOTION_STATES : STATES).filter((s) => !ONLY || ONLY.includes(s));
				if (states.length === 0) continue;
				const context = await browser.newContext({
					baseURL,
					viewport: { width: viewport.width, height: viewport.height },
					isMobile: Boolean(viewport.mobile),
					hasTouch: Boolean(viewport.mobile),
					deviceScaleFactor: viewport.mobile ? 2 : 1,
					reducedMotion: reducedMotion ? "reduce" : "no-preference",
				});
				const page = await context.newPage();
				const pageErrors = [];
				page.on("pageerror", (error) => pageErrors.push(error.message));
				for (const state of states) {
					const id = `${state}${reducedMotion ? "-reduced-motion" : ""}-${viewport.width}x${viewport.height}`;
					console.log(`• ${id}`);
					let result;
					try {
						result = await captureState(page, state);
					} catch (error) {
						result = { status: "error", note: String(error?.message ?? error) };
					}
					const shot = {
						state,
						viewport: viewport.label,
						width: viewport.width,
						height: viewport.height,
						reducedMotion,
						file: `${id}.png`,
						status: result.status,
						note: result.note,
						pageErrors,
					};
					if (result.status === "captured") {
						const file = path.join(OUT, shot.file);
						await page.screenshot({ path: file, type: "png" });
						const fit = await fitFileBudget(file);
						const bytes = fit.bytes;
						shot.bytes = bytes;
						if (fit.quantizedFrom !== null) shot.quantizedFrom = fit.quantizedFrom;
						shot.hooks = await page.evaluate(overlaySnapshot);
						if (bytes > MAX_FILE_BYTES) failures.push(`${shot.file} is ${bytes} bytes (limit ${MAX_FILE_BYTES})`);
						// the scenery readings (water / park / regional / land) go with the
						// overview captures; the canvas-only capture is written beside the
						// normal-motion one (reduced motion paints the same picture)
						if (state === "overview" && !reducedMotion) {
							try {
								shot.scenery = await sceneryReadings(page, `overview-canvas-${viewport.width}x${viewport.height}.png`);
								if (shot.scenery.status !== "captured") console.log(`  scenery ${shot.scenery.status}: ${shot.scenery.note}`);
								else if (shot.scenery.canvasOnlyBytes > MAX_FILE_BYTES) failures.push(`${shot.scenery.canvasOnlyFile} is ${shot.scenery.canvasOnlyBytes} bytes (limit ${MAX_FILE_BYTES})`);
							} catch (error) {
								shot.scenery = { status: "error", note: String(error?.message ?? error) };
							}
						}
					}
					shots.push(shot);
					if (result.status !== "captured") console.log(`  ${result.status}: ${JSON.stringify(result.note)}`);
				}
				await context.close();
			}
		}
	} finally {
		await browser.close();
		server?.kill();
	}

	const files = readdirSync(OUT).filter((f) => f.endsWith(".png"));
	const totalBytes = files.reduce((sum, f) => sum + statSync(path.join(OUT, f)).size, 0);
	if (totalBytes > MAX_TOTAL_BYTES) failures.push(`the set is ${totalBytes} bytes (limit ${MAX_TOTAL_BYTES})`);

	const manifest = {
		schema: "urbanica/qa-visual/1",
		generatedAt: new Date().toISOString(),
		commit: git("rev-parse HEAD"),
		branch: git("rev-parse --abbrev-ref HEAD"),
		baseURL,
		environment: {
			node: process.version,
			playwright: require("@playwright/test/package.json").version,
			chromium: chromiumVersion,
		},
		limits: { maxFileBytes: MAX_FILE_BYTES, maxTotalBytes: MAX_TOTAL_BYTES },
		viewports: VIEWPORTS,
		shots,
		totals: { files: files.length, bytes: totalBytes, captured: shots.filter((s) => s.status === "captured").length, unavailable: shots.filter((s) => s.status === "unavailable").length, errors: shots.filter((s) => s.status === "error").length },
	};
	writeFileSync(path.join(OUT, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
	console.log(`\n${manifest.totals.captured} captured, ${manifest.totals.unavailable} unavailable, ${manifest.totals.errors} errors — ${files.length} files, ${(totalBytes / 1024 / 1024).toFixed(2)} MB in ${OUT} (commit ${manifest.commit})`);
	if (failures.length > 0) {
		console.error(`\nvisual budget failures:\n - ${failures.join("\n - ")}`);
		process.exit(1);
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
