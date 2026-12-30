/**
 * Visual captures for the map-detail round (spec-map-detail.md §7.9):
 * zoom 11, 12.5, 14, 15 and 16 at 1280×800 and 390×844 for the six test
 * places (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal
 * screen), filed under docs/qa/ with docs/qa/manifest.json — taken with
 * the OVERLAY CONTROL OPEN (spec §7.9), on the release-candidate tree.
 *
 * Camera: the drag-centre model of scripts/e2e/lib/camera.mjs (the
 * Session-3 fix, twin of the gate-canonical tests/e2e/detail.ts): the
 * fly-to-centre landing, then a real drag that moves the place onto the
 * CANVAS centre, then the zoom ladder — the place stays centred and on
 * screen at every zoom (the Session-1 set was taken with the landing
 * model alone, which pushes the target ×2 per zoom step off-screen: the
 * pre-recapture frames show the drifted views; they remain in git history
 * as the round's "before" record).
 *
 * The frames are the RELEASE CANDIDATE: the real published detail set
 * (public/data/detail — 12,446 tiles, the whole metropolis, so Box Hill,
 * Frankston and the coast carry their real tiles, which the 24-tile
 * fixture cannot show), the real shopping index with the shipped brand
 * logos (Agent A's sprite rebuild), the real transit files. The server
 * runs WITHOUT --fixture: /data serves the build output, as the deploy
 * does. The committed fixture's own copy of the sprite is still the
 * Session-0 stub — a two-file refresh the orchestrator owns (REQUEST in
 * docs/progress/E-QA.md) — which is why the e2e GATES stay on the fixture
 * while the CAPTURES ride the real set.
 *
 * Usage: node scripts/e2e/detail-captures.mjs [--base http://127.0.0.1:4184]
 *        (the server must run WITHOUT --fixture, serving the built dist/)
 */

import { mkdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import {
	centreCamera,
	expandLayerControl,
	LANDING_ZOOM,
	stepZoom,
	wheelHalf,
} from "./lib/camera.mjs";

const ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
);
const OUT = path.join(ROOT, "docs", "qa");

const args = process.argv.slice(2);
const arg = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i !== -1 ? args[i + 1] : fallback;
};
const BASE = arg("base", "http://127.0.0.1:4184");

const ZOOMS = [11, 12.5, 14, 15, 16];

const PLACES = [
	{
		slug: "cbd",
		centreId: "melbourne-central-city",
		point: [144.9643, -37.81329],
	},
	{ slug: "footscray", centreId: "footscray", point: [144.90286, -37.80277] },
	{
		// the pan places reach their own point through the CBD fly-to:
		// `point` is the FLY-TO TARGET's coordinates (what the event
		// actually centres), `centreOn` the place the drag then brings
		// onto the canvas centre
		slug: "st-kilda",
		centreId: "melbourne-central-city",
		point: [144.9643, -37.81329],
		centreOn: [144.9726, -37.8678],
	},
	{ slug: "box-hill", centreId: "box-hill", point: [145.12406, -37.82129] },
	{ slug: "frankston", centreId: "frankston", point: [145.12307, -38.14449] },
	{
		slug: "coast",
		centreId: "melbourne-central-city",
		point: [144.9643, -37.81329],
		centreOn: [144.98108, -37.9312],
	},
];

const SIZES = [
	{
		name: "1280x800",
		viewport: { width: 1280, height: 800 },
		phone: false,
		dsf: 1,
	},
	{
		name: "390x844",
		viewport: { width: 390, height: 844 },
		phone: true,
		dsf: 1,
	},
];

mkdirSync(OUT, { recursive: true });
const manifest = {
	round: "map-detail",
	capturedWith: "scripts/e2e/detail-captures.mjs",
	server:
		"scripts/e2e/serve.mjs WITHOUT --fixture — /data serves the built dist/ (the real published set: 12,446 detail tiles, the transit GeoJSONs, the shopping index and the shipped brand-logo sprite), as the deploy does",
	places: PLACES.map((p) => p.slug),
	zooms: ZOOMS,
	sizes: SIZES.map((s) => s.name),
	note: "Release-candidate set (spec §7.9): the overlay control OPEN in every frame (the disclosure defaults collapsed on the compact panel and phone; opened through its 'Map layers' button before the shot), the drag-centre camera (scripts/e2e/lib/camera.mjs — the place stays on the canvas centre at every zoom), the real published detail set — Box Hill, Frankston and the coast carry their real tiles, which the 24-tile fixture cannot show. The Session-1 'before' set (commit b26a9bef, the base map at the drifted landing views, control absent) is preserved in git history; this set replaces those files in place.",
	captures: [],
};

const browser = await chromium.launch();
for (const size of SIZES) {
	for (const place of PLACES) {
		for (const zoom of ZOOMS) {
			const page = await browser.newPage({
				viewport: size.viewport,
				deviceScaleFactor: size.dsf,
			});
			try {
				await page.goto(`${BASE}/`);
				const base = await centreCamera(page, {
					centreId: place.centreId,
					point: place.point,
					phone: size.phone,
					centreOn: place.centreOn,
				});
				// the ladder from the centred landing — the place stays at the
				// canvas centre through every step
				if (zoom === 11) await stepZoom(page, -1);
				else if (zoom === 12.5) await wheelHalf(page, base.canvas);
				else await stepZoom(page, zoom - LANDING_ZOOM);
				// the lazily loaded detail set settles deterministically: every
				// page is its own context (no shared cache), so wait for the
				// tile and transit requests to drain, then for the paint
				await page.waitForLoadState("networkidle");
				await page.waitForTimeout(600);
				await expandLayerControl(page); // spec §7.9: the control open in every frame
				await page.waitForTimeout(150);
				const file = `${place.slug}-z${zoom}-${size.name}.png`;
				await page.screenshot({ path: path.join(OUT, file), type: "png" });
				// the capture budget (the round-4 rule the orchestrator
				// accepted): an over-400 KB frame is re-encoded as a
				// ≤256-colour palette PNG (sharp) — visually lossless for
				// this map's flat fills; the manifest records quantizedFrom
				let quantizedFrom = null;
				const rawBytes = statSync(path.join(OUT, file)).size;
				if (rawBytes > 409600) {
					// the round-4 re-encode (≤256-colour palette PNG, sharp);
					// loaded through createRequire — the .mjs module has no
					// bare require, and a tree without sharp still captures
					// (the frame ships unquantized, quantizedFrom null)
					try {
						const { createRequire } = await import("node:module");
						const sharp = createRequire(import.meta.url)("sharp");
						const buffer = await sharp(path.join(OUT, file))
							.png({ palette: true, colors: 256 })
							.toBuffer();
						writeFileSync(path.join(OUT, file), buffer);
						quantizedFrom = rawBytes;
					} catch {
						// no sharp — the frame stays as captured
					}
				}
				manifest.captures.push({
					file,
					place: place.slug,
					zoom,
					size: size.name,
					...(quantizedFrom ? { quantizedFrom } : {}),
				});
				console.log(`captured ${file}`);
			} finally {
				await page.close();
			}
		}
	}
}
await browser.close();

manifest.capturedAt = new Date().toISOString();
manifest.commit = (
	await (
		await import("node:child_process")
	).execSync("git rev-parse HEAD", { cwd: ROOT })
)
	.toString()
	.trim();
const bytes = manifest.captures.reduce((sum, capture) => {
	try {
		return sum + statSync(path.join(OUT, capture.file)).size;
	} catch {
		return sum;
	}
}, 0);
manifest.totalBytes = bytes;
writeFileSync(
	path.join(OUT, "manifest.json"),
	`${JSON.stringify(manifest, null, 2)}\n`,
);
console.log(
	`\n${manifest.captures.length} captures, ${(bytes / 1024 / 1024).toFixed(1)} MB → docs/qa/`,
);
