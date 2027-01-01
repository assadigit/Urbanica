#!/usr/bin/env node
/**
 * Visual baseline — decision D7 of the Urbanica Refactor Sprint
 * (refactor/SPRINT-KIT.md §9). Captures the docs/UI-UX-LAWS.md §8 views
 * on the six Playwright projects of playwright.config.ts and persists them
 * under tests/e2e/visual-baseline/ with a manifest, so every "no visual
 * change" claim of a refactor PR can be checked against pictures of the
 * application as it is today (A9 compares before/after).
 *
 * A review reference, not a gate: nothing here runs in `npm run e2e` or in
 * CI, and no spec gained a toHaveScreenshot assertion (ruling R10). Opt-in:
 *
 *   node scripts/e2e/visual-baseline.mjs                     # build, then capture everything
 *   node scripts/e2e/visual-baseline.mjs --skip-build        # serve the existing dist/
 *   node scripts/e2e/visual-baseline.mjs --out /tmp/after    # capture elsewhere for a comparison
 *   node scripts/e2e/visual-baseline.mjs --projects chromium-desktop --views desktop-overview,legend-open
 *   node scripts/e2e/visual-baseline.mjs --compare tests/e2e/visual-baseline /tmp/after
 *
 * How it stays deterministic:
 *  - the six projects (engine, viewport, device scale, user agent, the
 *    Firefox WebGL prefs) are read from playwright.config.ts, never from a
 *    parallel list, so the baseline is captured on exactly the gates'
 *    browsers;
 *  - the build is served by scripts/e2e/serve.mjs with the committed detail
 *    tile fixture, as the gates' webServer serves it;
 *  - every view starts from a fresh browser context (no storage, focus or
 *    pointer state carried over) and a fresh load of "/";
 *  - the camera is placed through the committed camera helpers
 *    (scripts/e2e/lib/camera.mjs): the app's own opening camera, the zoom
 *    buttons, the fly-to-centre event, the map key, the phone sheet;
 *  - a view is captured only once the page has settled — data-map-ready,
 *    the map loaded and idle, fonts and images done, no animation running,
 *    no request in flight — and two screenshots taken a quiet period apart
 *    are byte-identical. A view that never settles fails the run instead of
 *    persisting a frame that cannot be reproduced;
 *  - motion is NOT emulated: every shot is the normal-motion end state (the
 *    manifest records reducedMotion "no-preference"); colour scheme and
 *    time zone are pinned and recorded.
 *  - the manifest is written in the repository's Biome format (biome.jsonc
 *    formats the JSON under tests/ with tabs): the CI format ratchet checks
 *    the committed file, so a regeneration must produce the same layout.
 *
 * The views (docs/UI-UX-LAWS.md §8), each at the project's own viewport
 * unless stated:
 *   desktop-overview   desktop projects — the opening view
 *   narrow-desktop     desktop projects — the opening view at 1024×768
 *   mobile-overview    phone projects — the opening view
 *   transition-zoom    the zoom buttons from the opening until data-zoom-band
 *                      reads "transition" (council names fade, big localities enter)
 *   locality-inner     fly-to-centre Melbourne central city — zoom 12
 *   locality-fringe    fly-to-centre Frankston — zoom 12
 *   legend-open        the information card ("Councils & centres") and the map
 *                      key open — both by default on desktop; on phones the
 *                      information card is the expanded bottom sheet
 *   map-key-open       phone projects — the map key over the collapsed sheet
 *                      (the expanded sheet covers it in legend-open)
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
	expandLayerControl,
	flyToCentre,
	stepZoom,
	waitReady,
} from "./lib/camera.mjs";
import { overlaySnapshot, zoomBand } from "./lib/dom.mjs";

const ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
);
const require = createRequire(import.meta.url);
const { chromium, firefox, webkit } = require("@playwright/test");
const ENGINES = { chromium, firefox, webkit };

const args = process.argv.slice(2);
const arg = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i !== -1 ? args[i + 1] : fallback;
};
const flag = (name) => args.includes(`--${name}`);
/** comma list from the CLI; [] means "all" */
const list = (name) => arg(name, "").split(",").filter(Boolean);

const OUT = path.resolve(ROOT, arg("out", "tests/e2e/visual-baseline"));
// 4181: free of the WHATWG bad-port list and of the 4173/4174 the gates use
const PORT = Number.parseInt(arg("port", "4181"), 10);
const FIXTURE = path.resolve(
	ROOT,
	arg("fixture", "tests/fixtures/detail-tiles"),
);
const PROJECTS = list("projects");
const VIEW_FILTER = list("views");
const SKIP_BUILD = flag("skip-build") || process.env.E2E_SKIP_BUILD === "1";
const compareAt = args.indexOf("--compare");
const COMPARE =
	compareAt === -1
		? null
		: [path.resolve(args[compareAt + 1]), path.resolve(args[compareAt + 2])];

/** pinned context options; recorded in the manifest */
const CONTEXT = {
	reducedMotion: "no-preference",
	colorScheme: "light",
	timezoneId: "UTC",
};
/** the screenshot contract: one image pixel per CSS pixel, no caret, animations left alone */
const SCREENSHOT = {
	type: "png",
	scale: "css",
	caret: "hide",
	animations: "allow",
};
const QUIET_MS = 500; // a settled page shows the same frame twice this far apart
const STABLE_ATTEMPTS = 12;
const READY_TIMEOUT = 60_000;
const NARROW_DESKTOP = { width: 1024, height: 768 };

const sha256 = (buffer) => createHash("sha256").update(buffer).digest("hex");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const git = (command) => {
	const result = spawnSync("git", command.split(" "), {
		cwd: ROOT,
		encoding: "utf8",
	});
	return result.status === 0 ? result.stdout.trim() : null;
};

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

/**
 * The settled-state probe, serialised into the page: everything that can
 * still change a pixel. The map hook (loaded, not moving, style loaded),
 * the font set, every image, and the animations still running — MapLibre's
 * own 0.01 ms reflow transitions are not motion and are ignored.
 */
function settleProbe() {
	const map = window.__urbanicaMap;
	const significant = (animation) => {
		if (animation.playState !== "running") return false;
		const duration = animation.effect?.getTiming?.().duration;
		return typeof duration !== "number" || duration > 50;
	};
	return {
		hook: Boolean(map),
		mapReady:
			document.querySelector(".map-shell")?.getAttribute("data-map-ready") ===
			"true",
		mapLoaded: Boolean(map) && map.loaded(),
		mapMoving: Boolean(map) && map.isMoving(),
		styleLoaded: Boolean(map) && map.isStyleLoaded(),
		fonts: document.fonts.status,
		// a lazy image outside the viewport (an off-screen landmark) never loads and paints nothing
		imagesPending: [...document.images].filter((img) => {
			if (img.complete) return false;
			const rect = img.getBoundingClientRect();
			return (
				rect.width > 0 &&
				rect.height > 0 &&
				rect.bottom > 0 &&
				rect.right > 0 &&
				rect.top < innerHeight &&
				rect.left < innerWidth
			);
		}).length,
		animations: document.getAnimations().filter(significant).length,
	};
}

/** The camera as the map hook reports it (MapLibre zoom, 512-px world) and the zoom band the shell publishes. */
function cameraState() {
	const map = window.__urbanicaMap;
	if (!map) return null;
	const centre = map.getCenter();
	return {
		lng: Math.round(centre.lng * 1e6) / 1e6,
		lat: Math.round(centre.lat * 1e6) / 1e6,
		zoom: Math.round(map.getZoom() * 1e4) / 1e4,
		bearing: Math.round(map.getBearing() * 1e2) / 1e2,
		pitch: Math.round(map.getPitch() * 1e2) / 1e2,
		band:
			document
				.querySelector('[data-testid="map"]')
				?.getAttribute("data-zoom-band") ?? null,
	};
}

/** The WebGL renderer behind the map canvas — the environment a screenshot depends on most. */
function glRenderer() {
	const canvas = document.querySelector(".maplibregl-canvas");
	const gl = canvas?.getContext("webgl2") ?? canvas?.getContext("webgl");
	const ext = gl?.getExtension("WEBGL_debug_renderer_info");
	return gl && ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
}

/** Expands the phone bottom sheet when it is collapsed (tests/e2e/helpers.ts expandSheet). */
async function expandSheet(page) {
	const sheet = page.getByTestId("bottom-sheet");
	if (!(await sheet.isVisible().catch(() => false))) return;
	const toggle = sheet.locator("button[aria-expanded]").first();
	if ((await toggle.getAttribute("aria-expanded")) === "false") {
		await toggle.click();
		await until(
			async () => (await toggle.getAttribute("aria-expanded")) === "true",
			5_000,
		);
	}
}

/** Opens the information card's own disclosure when it is collapsed (tests/e2e/helpers.ts openSurface, scope-card only). */
async function openScopeCard(page) {
	const card = page.getByTestId("scope-card").filter({ visible: true }).first();
	await card.waitFor({ state: "visible", timeout: 10_000 });
	const toggle = card.locator("button[aria-expanded]").first();
	if (
		(await toggle.count()) > 0 &&
		(await toggle.getAttribute("aria-expanded")) === "false"
	) {
		await toggle.click();
		await until(
			async () => (await toggle.getAttribute("aria-expanded")) === "true",
			5_000,
		);
	}
}

/** The opening camera: nothing to place — the app fits the metropolis itself. */
async function openingView() {}

/** Zoom buttons from the opening until the shell reports the transition band. */
async function transitionZoom(page) {
	for (let clicks = 0; clicks < 6; clicks++) {
		if ((await page.evaluate(zoomBand)) === "transition") return;
		await stepZoom(page, 1);
	}
	throw new Error(
		`the zoom buttons did not reach the transition band (data-zoom-band reads ${await page.evaluate(zoomBand)})`,
	);
}

const VIEWS = [
	{
		id: "desktop-overview",
		sizes: "desktop",
		title: "Desktop overview",
		place: openingView,
	},
	{
		id: "narrow-desktop",
		sizes: "desktop",
		title: "Narrow desktop",
		viewport: NARROW_DESKTOP,
		place: openingView,
	},
	{
		id: "mobile-overview",
		sizes: "phone",
		title: "Mobile overview",
		place: openingView,
	},
	{
		id: "transition-zoom",
		sizes: "all",
		title: "Transition zoom",
		place: transitionZoom,
	},
	{
		id: "locality-inner",
		sizes: "all",
		title: "Inner-city locality zoom",
		target: { centreId: "melbourne-central-city" },
		place: (page) => flyToCentre(page, "melbourne-central-city"),
	},
	{
		id: "locality-fringe",
		sizes: "all",
		title: "Outer-fringe locality zoom",
		target: { centreId: "frankston" },
		place: (page) => flyToCentre(page, "frankston"),
	},
	{
		id: "legend-open",
		sizes: "all",
		title: "Information card and map key open",
		place: async (page, phone) => {
			if (phone) await expandSheet(page); // the information card lives in the phone's bottom sheet
			await openScopeCard(page);
			// the expanded sheet covers the key on phones; map-key-open has it
			if (!phone) await expandLayerControl(page);
		},
	},
	{
		id: "map-key-open",
		sizes: "phone",
		title: "Map key open over the collapsed sheet",
		place: (page) => expandLayerControl(page),
	},
];

/**
 * Raster normalisation, serialised into the page. The app's labels and
 * markers are composited layers (will-change: transform) that the camera
 * moves; Chromium keeps the raster it took while they were moving, so the
 * glyph raster phase of a settled label depends on how the camera arrived
 * — six fresh sessions of the same view produced six different frames,
 * with identical label transforms. Dropping will-change on every
 * composited overlay of the map shell for two frames makes the engine
 * rasterise each one at its final position: the canonical frame any later
 * repaint (a hover, a resize) shows, and the same one in every session.
 */
async function normaliseRaster() {
	const composited = [...document.querySelectorAll(".map-shell *")].filter(
		(element) => getComputedStyle(element).willChange.includes("transform"),
	);
	for (const element of composited)
		element.setAttribute("data-visual-baseline-raster", "");
	const style = document.createElement("style");
	style.textContent =
		"[data-visual-baseline-raster] { will-change: auto !important; }";
	document.head.appendChild(style);
	await new Promise((resolve) =>
		requestAnimationFrame(() => requestAnimationFrame(resolve)),
	);
	style.remove();
	for (const element of composited)
		element.removeAttribute("data-visual-baseline-raster");
	return composited.length;
}

/**
 * Waits for the settled end state, normalises the overlay rasters, then
 * waits for a frame that repeats: two screenshots QUIET_MS apart must be
 * byte-identical. Returns the PNG, how many attempts it took and how many
 * overlays were re-rastered.
 */
async function stableScreenshot(page, inFlight) {
	const conditionsMet = async () => {
		const probe = await page.evaluate(settleProbe);
		return (
			probe.hook &&
			probe.mapReady &&
			probe.mapLoaded &&
			!probe.mapMoving &&
			probe.styleLoaded &&
			probe.fonts === "loaded" &&
			probe.imagesPending === 0 &&
			probe.animations === 0 &&
			inFlight.count === 0
		);
	};
	const settled = async () => {
		if (!(await until(conditionsMet, READY_TIMEOUT))) {
			const probe = await page.evaluate(settleProbe);
			throw new Error(
				`the page did not settle within ${READY_TIMEOUT} ms: ${JSON.stringify({ ...probe, requestsInFlight: inFlight.count })}`,
			);
		}
	};
	await settled();
	const rasterised = await page.evaluate(normaliseRaster);
	await settled();
	let previous = null;
	for (let attempt = 1; attempt <= STABLE_ATTEMPTS; attempt++) {
		const png = await page.screenshot(SCREENSHOT);
		await sleep(QUIET_MS);
		const again = await page.screenshot(SCREENSHOT);
		if (previous?.equals(png) && png.equals(again))
			return { png, attempt, rasterised };
		previous = png;
	}
	throw new Error(
		`the frame kept changing: no two screenshots ${QUIET_MS} ms apart were identical in ${STABLE_ATTEMPTS} attempts`,
	);
}

/** Captures one view on one project in a fresh context; throws when the view cannot be captured as specified. */
async function captureView(browser, project, view, baseURL) {
	const phone = project.name.endsWith("-phone");
	const use = {
		...project.use,
		...(view.viewport ? { viewport: view.viewport } : {}),
		baseURL,
		...CONTEXT,
	};
	const context = await browser.newContext(use);
	// requests still in flight. A worker's script (MapLibre's) never reports
	// its body to Playwright, but its worker existing proves it was delivered.
	const pending = new Map(); // Request → url (the same url can be in flight twice: a preload and its fetch)
	const workerScripts = new Set();
	const inFlight = {
		get count() {
			return [...pending.values()].filter((url) => !workerScripts.has(url))
				.length;
		},
	};
	const pageErrors = [];
	const consoleErrors = [];
	const external = [];
	try {
		await context.route("**/*", (route) => {
			const url = route.request().url();
			if (url.startsWith(baseURL) || /^(data|blob|about):/.test(url))
				return route.continue();
			external.push(url);
			return route.abort(); // nothing off-origin may paint a pixel
		});
		const page = await context.newPage();
		page.on("pageerror", (error) =>
			pageErrors.push(String(error.message).split("\n")[0]),
		);
		page.on("console", (message) => {
			if (message.type() === "error")
				consoleErrors.push(message.text().slice(0, 200));
		});
		page.on("request", (request) => {
			pending.set(request, request.url());
		});
		const done = (request) => {
			pending.delete(request);
		};
		page.on("requestfinished", done);
		page.on("requestfailed", done);
		page.on("worker", (worker) => {
			workerScripts.add(worker.url());
		});
		const started = Date.now();
		await page.goto("/");
		await page.waitForSelector('.map-shell[data-map-ready="true"]', {
			timeout: READY_TIMEOUT,
		});
		await waitReady(page);
		await view.place(page, phone);
		const placedAt = Date.now();
		const { png, attempt, rasterised } = await stableScreenshot(page, inFlight);
		if (pageErrors.length > 0)
			throw new Error(`page error(s): ${pageErrors.join(" | ")}`);
		const camera = await page.evaluate(cameraState);
		const gl = await page.evaluate(glRenderer);
		const file = path.join(OUT, project.name, `${view.id}.png`);
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(file, png);
		const viewport = page.viewportSize();
		return {
			view: view.id,
			title: view.title,
			project: project.name,
			viewport: { width: viewport.width, height: viewport.height },
			deviceScaleFactor: use.deviceScaleFactor ?? 1,
			image: { width: png.readUInt32BE(16), height: png.readUInt32BE(20) },
			camera,
			...(view.target ? { target: view.target } : {}),
			overlay: await page.evaluate(overlaySnapshot),
			gl,
			file: path.relative(OUT, file).split(path.sep).join("/"),
			bytes: png.length,
			sha256: sha256(png),
			settle: {
				attempts: attempt,
				placementMs: placedAt - started,
				rasterisedOverlays: rasterised,
			},
			consoleErrors,
			externalRequests: external,
		};
	} finally {
		await context.close();
	}
}

async function startServer() {
	const baseURL = `http://127.0.0.1:${PORT}`;
	const server = spawn(
		process.execPath,
		[
			path.join(ROOT, "scripts/e2e/serve.mjs"),
			"--dir",
			path.join(ROOT, "dist"),
			"--port",
			String(PORT),
			"--fixture",
			FIXTURE,
		],
		{ cwd: ROOT, stdio: "ignore" },
	);
	const up = await until(async () => {
		try {
			return (await fetch(baseURL)).ok;
		} catch {
			return false;
		}
	}, 20_000);
	if (!up) {
		server.kill();
		throw new Error(
			`the test server did not come up on port ${PORT} (is another server holding it? use --port)`,
		);
	}
	return { server, baseURL };
}

/** Loads playwright.config.ts for its projects — Node 24 strips the types itself. */
async function loadProjects() {
	const config = (
		await import(new URL("../../playwright.config.ts", import.meta.url))
	).default;
	const projects = (config.projects ?? []).filter(
		(project) => PROJECTS.length === 0 || PROJECTS.includes(project.name),
	);
	for (const name of PROJECTS) {
		if (!projects.some((project) => project.name === name))
			throw new Error(`no project "${name}" in playwright.config.ts`);
	}
	return projects;
}

/** Removes the PNGs and manifest of an earlier run, keeping everything else in OUT (the README). */
function clearOutputs() {
	if (!existsSync(OUT)) return;
	for (const entry of readdirSync(OUT, { withFileTypes: true })) {
		const full = path.join(OUT, entry.name);
		if (entry.isDirectory()) {
			for (const file of readdirSync(full)) {
				if (file.endsWith(".png")) rmSync(path.join(full, file));
			}
			if (readdirSync(full).length === 0) rmSync(full, { recursive: true });
		} else if (entry.name.endsWith(".png") || entry.name === "manifest.json") {
			rmSync(full);
		}
	}
}

/** The committed manifest, relative to the repository root: the path whose Biome rules apply to it. */
const MANIFEST = "tests/e2e/visual-baseline/manifest.json";

/**
 * Writes the manifest in the repository's Biome format. biome.jsonc formats
 * the JSON under tests/ with tabs and the CI format ratchet (biome format
 * --changed --since=<base>) rejects a regenerated manifest written any other
 * way, so the two-space JSON of JSON.stringify is only the input: Biome — an
 * existing devDependency, run through its own launcher — formats it from
 * stdin, which gives the same bytes for an --out directory outside the
 * repository (a path Biome would not touch in place). Fails closed: the
 * formatted text must parse back to the captured readings, or nothing is
 * written.
 */
function writeManifest(file, manifest) {
	const json = `${JSON.stringify(manifest, null, 2)}\n`;
	let biome;
	try {
		biome = require.resolve("@biomejs/biome/bin/biome");
	} catch {
		throw new Error(
			"cannot write the manifest in Biome's format: @biomejs/biome is not installed (run npm ci)",
		);
	}
	const result = spawnSync(
		process.execPath,
		[biome, "format", `--stdin-file-path=${MANIFEST}`],
		{ cwd: ROOT, input: json, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
	);
	if (result.error || result.status !== 0)
		throw new Error(
			`biome format failed on the manifest: ${result.error?.message ?? result.stderr}`,
		);
	if (!isDeepStrictEqual(JSON.parse(result.stdout), manifest))
		throw new Error(
			"the Biome-formatted manifest does not read back as the captured readings; nothing was written",
		);
	writeFileSync(file, result.stdout);
}

function loadSharp() {
	try {
		return require("sharp");
	} catch {
		return null;
	}
}

/** The pixel difference between two same-sized PNGs: count and bounding box, or null when the pixels match. */
async function pixelDifference(sharp, bytesA, bytesB) {
	const { data: a, info } = await sharp(bytesA)
		.ensureAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	const b = await sharp(bytesB).ensureAlpha().raw().toBuffer();
	if (a.length !== b.length) return { error: "different dimensions" };
	let count = 0;
	let x1 = Infinity;
	let y1 = Infinity;
	let x2 = -1;
	let y2 = -1;
	for (let i = 0; i < a.length; i += 4) {
		if (
			a[i] === b[i] &&
			a[i + 1] === b[i + 1] &&
			a[i + 2] === b[i + 2] &&
			a[i + 3] === b[i + 3]
		)
			continue;
		count += 1;
		const x = (i / 4) % info.width;
		const y = Math.floor(i / 4 / info.width);
		if (x < x1) x1 = x;
		if (y < y1) y1 = y;
		if (x > x2) x2 = x;
		if (y > y2) y2 = y;
	}
	return count === 0
		? null
		: {
				count,
				share: count / (info.width * info.height),
				box: [x1, y1, x2, y2],
			};
}

/**
 * Compares two capture directories file by file: byte-identical PNGs are
 * the same pixels; otherwise (sharp present) the count and bounding box of
 * the differing pixels. The per-view camera, viewport and overlay readings
 * of the two manifests are compared too. Exits 1 on any difference.
 */
async function compareDirectories([before, after]) {
	const pngs = (dir) =>
		readdirSync(dir, { recursive: true })
			.map(String)
			.filter((file) => file.endsWith(".png"))
			.sort();
	const manifestOf = (dir) => {
		const file = path.join(dir, "manifest.json");
		return existsSync(file)
			? JSON.parse(readFileSync(file, "utf8"))
			: { views: [] };
	};
	const readings = (manifest) =>
		new Map(
			(manifest.views ?? []).map((v) => [
				`${v.project}/${v.view}`,
				JSON.stringify({
					camera: v.camera,
					viewport: v.viewport,
					image: v.image,
					overlay: v.overlay,
					target: v.target,
				}),
			]),
		);
	const filesA = pngs(before);
	const filesB = pngs(after);
	const readingsA = readings(manifestOf(before));
	const readingsB = readings(manifestOf(after));
	const sharp = loadSharp();
	const differences = [];
	console.log(`comparing ${before}\n     with ${after}`);
	for (const file of filesA) {
		if (!filesB.includes(file)) {
			differences.push(`${file}: missing from the second capture`);
			continue;
		}
		const bytesA = readFileSync(path.join(before, file));
		const bytesB = readFileSync(path.join(after, file));
		if (bytesA.equals(bytesB)) {
			console.log(`  = ${file} — byte-identical (${bytesA.length} B)`);
			continue;
		}
		if (!sharp) {
			differences.push(
				`${file}: ${bytesA.length} B vs ${bytesB.length} B (sharp is needed for a pixel diff)`,
			);
			continue;
		}
		const diff = await pixelDifference(sharp, bytesA, bytesB);
		if (!diff)
			console.log(`  = ${file} — pixel-identical (the PNG encodings differ)`);
		else if (diff.error) differences.push(`${file}: ${diff.error}`);
		else {
			differences.push(
				`${file}: ${diff.count} differing pixels (${(diff.share * 100).toFixed(3)} %) in x ${diff.box[0]}–${diff.box[2]}, y ${diff.box[1]}–${diff.box[3]}`,
			);
		}
	}
	for (const file of filesB)
		if (!filesA.includes(file))
			differences.push(`${file}: only in the second capture`);
	for (const [key, value] of readingsA) {
		if (!readingsB.has(key))
			differences.push(`${key}: missing from the second manifest`);
		else if (readingsB.get(key) !== value) {
			differences.push(
				`${key}: camera, viewport or overlay readings differ\n      ${value}\n      ${readingsB.get(key)}`,
			);
		}
	}
	for (const key of readingsB.keys())
		if (!readingsA.has(key))
			differences.push(`${key}: only in the second manifest`);
	if (differences.length > 0) {
		console.error(
			`\n${differences.length} difference(s):\n - ${differences.join("\n - ")}`,
		);
		process.exit(1);
	}
	console.log(
		`\n${filesA.length} PNG(s) and their manifest readings are identical.`,
	);
}

async function main() {
	if (COMPARE) return compareDirectories(COMPARE);

	if (SKIP_BUILD) console.log("serving the existing dist/ (--skip-build)");
	else {
		console.log("building (npm run build)…");
		const build = spawnSync("npm", ["run", "build"], {
			cwd: ROOT,
			stdio: "inherit",
		});
		if (build.status !== 0) throw new Error("the build failed");
	}

	const projects = await loadProjects();
	for (const id of VIEW_FILTER) {
		if (!VIEWS.some((view) => view.id === id))
			throw new Error(
				`no view "${id}" (known: ${VIEWS.map((view) => view.id).join(", ")})`,
			);
	}
	const views = VIEWS.filter(
		(view) => VIEW_FILTER.length === 0 || VIEW_FILTER.includes(view.id),
	);
	const source = {
		commit: git("rev-parse HEAD"),
		branch: git("rev-parse --abbrev-ref HEAD"),
		dirty: Boolean(git("status --porcelain --untracked-files=no")), // the tracked tree; capture outputs are untracked
		applicationTrees: {
			src: git("rev-parse HEAD:src"),
			"index.html": git("rev-parse HEAD:index.html"),
			public: git("rev-parse HEAD:public"),
		},
	};
	clearOutputs();
	mkdirSync(OUT, { recursive: true });

	const { server, baseURL } = await startServer();
	const captured = [];
	const failures = [];
	const environment = {};
	try {
		for (const project of projects) {
			const engine =
				project.use.defaultBrowserType ?? project.name.split("-")[0];
			if (!ENGINES[engine])
				throw new Error(`project ${project.name}: unknown engine "${engine}"`);
			const browser = await ENGINES[engine].launch({
				...(project.use.launchOptions ?? {}),
			});
			try {
				for (const view of views) {
					if (view.sizes === "desktop" && !project.name.endsWith("-desktop"))
						continue;
					if (view.sizes === "phone" && !project.name.endsWith("-phone"))
						continue;
					const label = `${project.name}/${view.id}`;
					const started = Date.now();
					process.stdout.write(`• ${label} … `);
					try {
						const shot = await captureView(browser, project, view, baseURL);
						environment[project.name] ??= {
							browser: browser.version(),
							gl: shot.gl,
						};
						captured.push(shot);
						const seconds = ((Date.now() - started) / 1000).toFixed(1);
						process.stdout.write(
							`${(shot.bytes / 1024).toFixed(0)} KB, ${shot.image.width}×${shot.image.height}, zoom ${shot.camera.zoom}, ${seconds} s\n`,
						);
					} catch (error) {
						failures.push(`${label}: ${error.message}`);
						process.stdout.write(`FAILED — ${error.message}\n`);
					}
				}
			} finally {
				await browser.close();
			}
		}
	} finally {
		server.kill();
	}

	const totalBytes = captured.reduce((sum, shot) => sum + shot.bytes, 0);
	const manifest = {
		schema: "urbanica/visual-baseline/1",
		capturedAt: new Date().toISOString(),
		source,
		environment: {
			node: process.version,
			playwright: require("@playwright/test/package.json").version,
			platform: `${process.platform} ${process.arch}`,
			projects: environment,
		},
		fixture: path.relative(ROOT, FIXTURE),
		build: SKIP_BUILD
			? "skipped — the existing dist/ was served"
			: "npm run build",
		context: { ...CONTEXT, locale: "Playwright default (en-US)" },
		screenshot: SCREENSHOT,
		settle: {
			quietMs: QUIET_MS,
			stableAttempts: STABLE_ATTEMPTS,
			readyTimeoutMs: READY_TIMEOUT,
			rasterNormalisation:
				"will-change dropped on every composited map overlay for two frames once the page settled (normaliseRaster)",
		},
		views: captured,
		totals: {
			files: captured.length,
			bytes: totalBytes,
			failures: failures.length,
		},
	};
	writeManifest(path.join(OUT, "manifest.json"), manifest);
	console.log(
		`\n${captured.length} captured, ${failures.length} failed — ${(totalBytes / 1024 / 1024).toFixed(2)} MB in ${OUT} (commit ${source.commit}${source.dirty ? ", dirty tree" : ""})`,
	);
	for (const shot of captured) {
		if (shot.consoleErrors.length > 0)
			console.log(
				`  console errors in ${shot.project}/${shot.view}: ${shot.consoleErrors.length}`,
			);
		if (shot.externalRequests.length > 0)
			console.log(
				`  blocked off-origin requests in ${shot.project}/${shot.view}: ${shot.externalRequests.join(", ")}`,
			);
	}
	if (failures.length > 0) {
		console.error(`\nfailed views:\n - ${failures.join("\n - ")}`);
		process.exit(1);
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
