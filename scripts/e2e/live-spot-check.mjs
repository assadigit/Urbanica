/**
 * The live-site spot-check (Round 3, Session 6 — the round's close-out
 * verification): the round's zoom hierarchy at the six test places and the
 * overlay controls, checked against the DEPLOYED worker
 * (https://urbanica.urbanica.workers.dev), the environment
 * docs/qa/manifest.json's release-candidate set describes.
 *
 * Why this script exists: the QA sandbox's DNS cannot resolve
 * *.workers.dev (the recycled sandbox's resolver answers no A record), so
 * the hostname is pinned to the Cloudflare edge IP resolved beforehand via
 * DNS-over-HTTPS (curl https://dns.google/resolve?name=…) and passed to
 * Chromium through --host-resolver-rules. Everything else is the round's
 * own public-interface camera model (scripts/e2e/lib/camera.mjs — the
 * fly-to-centre landing, the drag-centre pan, the ±1 zoom buttons, the
 * half wheel notch), so the screens are the manifest's screens.
 *
 * What it checks, per place (cbd, footscray, st-kilda, box-hill, frankston,
 * coast) at the manifest's zoom ladder (11, 12.5, 14, 15, 16), 1280×800:
 *  - the zoom hierarchy (CONTRACTS-DETAIL §4): train lines at z11 with NO
 *    detail-tile geometry, tram lines + the network view at z12.5, the
 *    detail tiles from z14 (roads), the §2 thresholds at z15 (shopping
 *    pins, landmark dots, tram stops), z16 (taxi ranks, bus stops, street
 *    names);
 *  - the overlay control (CONTRACTS-DETAIL §9): the map-legend disclosure
 *    opens, every group row is a real labelled checkbox, a toggle flips
 *    the group's MapLibre layer visibility and back;
 *  - console/page errors: none on any screen (the orchestrator's
 *    Session-6 live bar).
 * The coast screen is the negative control: water only, no detail
 * geometry at any zoom.
 *
 * Output: docs/qa/live-spot-check.json (the machine-readable report this
 * session's records quote) and ≤ 10 evidence frames under
 * docs/qa/live-*.png (each under the 400 KB capture budget, like the
 * manifest's own frames — an over-budget frame is palette-quantized
 * exactly like detail-captures.mjs does, with quantizedFrom recorded).
 * The frames live beside their index in docs/qa/ rather than under
 * docs/progress/evidence/E-QA/ because that evidence folder is at the
 * AGENT-RULES §4 ten-file cap with the earlier rounds' records.
 *
 * Usage: node scripts/e2e/live-spot-check.mjs \
 *          [--base https://melbourne.urbanica.workers.dev] \
 *          [--edge-ip 172.67.196.126]
 *        (the default edge IP is the workers.dev A record of the day;
 *        re-resolve via DNS-over-HTTPS if it stops answering)
 *
 * Hostname note (2026-12-31): the Worker was renamed urbanica → melbourne
 * (a0479ee6), so the CURRENT deploy answers at melbourne.urbanica.workers.dev
 * — verified to serve main tip ccd89c84's exact bundle names
 * (index-CLp0aON8.js). The pre-rename hostname urbanica.urbanica.workers.dev
 * still answers but serves the FROZEN pre-rename deployment
 * (index-DAZDqkTw.js) — never spot-check there.
 */

import { execSync } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import {
	centreCamera,
	expandLayerControl,
	LANDING_ZOOM,
	stepZoom,
} from "./lib/camera.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.join(ROOT, "docs", "qa");
const REPORT = path.join(OUT, "live-spot-check.json");

const args = process.argv.slice(2);
const arg = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i !== -1 ? args[i + 1] : fallback;
};
const BASE = arg("base", "https://melbourne.urbanica.workers.dev");
const EDGE_IP = arg("edge-ip", "172.67.196.126");
const HOST = new URL(BASE).host;

/** The manifest's six test places (docs/qa/manifest.json + detail-captures.mjs). */
const PLACES = [
	{ slug: "cbd", centreId: "melbourne-central-city", point: [144.9643, -37.81329] },
	{ slug: "footscray", centreId: "footscray", point: [144.90286, -37.80277] },
	{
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
const ZOOMS = [11, 12.5, 14, 15, 16];

/**
 * N synthetic wheel notches of deltaY −225 at the canvas centre (in-page
 * dispatchEvent — the same event class the camera model's dragBy uses).
 *
 * Why synthetic: after centreCamera's synthetic drag, a TRUSTED wheel
 * through page.mouse is silently ignored by this maplibre/chromium build
 * (measured — see the Session-6 record's calibration note); the wheelHalf
 * helper in scripts/e2e/lib/camera.mjs therefore never moved the zoom after
 * a centred landing, and the manifest's own "z12.5" frames were captured
 * at zoom 12.0. The synthetic wheel works: one notch = +0.316 (measured;
 * the +0.5/notch assumption behind wheelHalf's comment is off for this
 * build), so TWO notches land at ≈12.63 — above the 12.5 tram threshold
 * this screen exists to verify.
 */
const wheelNotches = async (page, notches) => {
	await page.evaluate(
		(n) =>
			new Promise((resolve) => {
				const canvas = document.querySelector(".maplibregl-canvas");
				if (!(canvas instanceof HTMLCanvasElement)) throw new Error("no .maplibregl-canvas");
				const fire = () =>
					canvas.dispatchEvent(
						new WheelEvent("wheel", {
							deltaY: -225,
							clientX: canvas.clientWidth / 2,
							clientY: canvas.clientHeight / 2,
							bubbles: true,
							cancelable: true,
						}),
					);
				let i = 0;
				const next = () => {
					if (i >= n) {
						setTimeout(resolve, 900); // the last ease finishes
						return;
					}
					fire();
					i += 1;
					setTimeout(next, 900);
				};
				next();
			}),
		notches,
	);
};

/** The §9 overlay groups → the MapLibre layer ids the toggle owns (CONTRACTS-DETAIL §9). */
const GROUPS = {
	streets: [
		"detail-highway-casing", "detail-highway", "detail-major-casing", "detail-major",
		"detail-minor-casing", "detail-minor", "detail-lane", "detail-path",
		"detail-road-name-major", "detail-road-name-minor",
	],
	transit: [
		"detail-rail", "detail-tram-track", "transit-tram-line", "transit-train-casing",
		"transit-train-line", "transit-train-line-vline", "detail-stop-tram",
		"detail-stop-tram-label", "detail-stop-station", "transit-station-label",
	],
	bus: ["transit-bus-line", "detail-stop-bus"],
	shopping: ["detail-shopping-dot", "detail-shopping-label"],
	landmarks: ["detail-landmark-dot", "detail-landmark-label"],
	parks: ["detail-park"],
	taxi: ["detail-taxi", "detail-taxi-label"],
};

/** The §9 row labels (main's shipped wording — i18n en.ts). */
const ROW_LABELS = [
	"Streets & roads",
	"Public transport",
	"Bus routes",
	"Affordable shopping",
	"Landmarks",
	"Parks",
	"Taxi ranks",
];

/** In-page: rendered feature counts per group + the named canary layers. */
const countFeatures = (layersByGroup) => {
	const map = window.__urbanicaMap;
	if (!map) throw new Error("window.__urbanicaMap is not exposed on the live build");
	const out = { zoom: map.getZoom(), groups: {}, canaries: {}, centreBox: {} };
	const query = (layers, box) => {
		let n = 0;
		for (const layer of layers) {
			try {
				n += map.queryRenderedFeatures(box, { layers: [layer] }).length;
			} catch {
				// a layer absent from the style at this zoom contributes 0
			}
		}
		return n;
	};
	for (const [group, layers] of Object.entries(layersByGroup)) {
		out.groups[group] = query(layers);
	}
	for (const layer of [
		"transit-train-line", "transit-tram-line", "transit-station-label",
		"detail-minor", "detail-shopping-dot", "detail-landmark-dot",
		"detail-stop-tram", "detail-taxi", "detail-stop-bus",
		"detail-road-name-minor", "detail-water",
	]) {
		try {
			out.canaries[layer] = map.queryRenderedFeatures(undefined, { layers: [layer] }).length;
		} catch {
			out.canaries[layer] = 0;
		}
	}
	// the canvas-centre 31×31 box — the coast gate's own meaning: what the
	// screen CENTRE paints (the round's coast gate samples the centre patch)
	const c = map.getCanvas();
	const box = [
		[c.clientWidth / 2 - 16, c.clientHeight / 2 - 16],
		[c.clientWidth / 2 + 16, c.clientHeight / 2 + 16],
	];
	for (const [group, layers] of Object.entries(layersByGroup)) {
		out.centreBox[group] = query(layers, box);
	}
	out.centreBox.detailWater = query(["detail-water"], box);
	return out;
};

/** In-page: a layer's visibility (or "absent" when not in the style at all). */
const layerVisibility = (layerId) => {
	const map = window.__urbanicaMap;
	const layer = map.getStyle().layers.find((l) => l.id === layerId);
	if (!layer) return "absent";
	return map.getLayoutProperty(layerId, "visibility") ?? "visible";
};

const report = {
	round: "map-detail",
	check: "live-site spot-check (Session 6 — the round verified in main)",
	base: BASE,
	edgeIp: EDGE_IP,
	pinnedBecause: "the QA sandbox's DNS does not resolve *.workers.dev; the hostname is pinned to the edge IP via Chromium --host-resolver-rules (the IP resolved via DNS-over-HTTPS)",
	zoomHierarchy: CONTRACT_HIERARCHY(),
	screens: [],
	overlayControl: null,
	consoleErrors: [],
	pageErrors: [],
	verdict: null,
};

function CONTRACT_HIERARCHY() {
	return {
		z11: "train lines drawn; NO detail-tile geometry (the detail layers draw from z14)",
		z12_5: "tram lines drawn; the network view (station labels from z12)",
		z14: "the detail tiles begin — roads/parks/water/railways draw",
		z15: "full detail — shopping pins and headliner landmarks (dots from 14.6), tram stops (15.0)",
		z16: "street names, taxi ranks (15.6), bus stops (16.0)",
		coast: "the negative control — water only, no detail geometry at any zoom",
	};
}

/**
 * The zoom-hierarchy verdict for one screen, from the measured counts.
 *
 * Assertions are made only where the PLACE guarantees the geometry (the
 * contract's "draws from zoom z" semantics — a layer drawing from z does
 * not put its features in every view): tram lines are asserted at the
 * places whose z12.5 view holds the tram network (Frankston has none),
 * shopping pins at the round's two gated places (the CBD and Footscray —
 * the e2e shopping gates' own views), and the coast screen is the round's
 * negative control (water only). Threshold-only canaries (tram stops at
 * 15.0, taxi ranks at 15.6, bus stops at 16.0) are RECORDED, not asserted,
 * marked asserted: false — their counts are in the report and the §7 gates
 * own their thresholds.
 */
function hierarchyVerdict(place, zoom, counts) {
	const g = counts.groups;
	const c = counts.canaries;
	const checks = [];
	const assert_ = (check, ok, measured) => checks.push({ check, ok, asserted: true, measured });
	const record = (check, measured) => checks.push({ check, ok: true, asserted: false, measured });

	if (place === "coast") {
		// the negative control, at the coast gate's own meaning: the screen
		// CENTRE paints water — no detail geometry in the centre box (the
		// z14/z15 views legitimately hold shoreline streets at their eastern
		// edge, correctly drawn from the published tiles; the gate samples
		// the centre patch, and so does this check)
		const b = counts.centreBox;
		assert_("no detail geometry in the centre box over the bay", b.streets === 0 && b.shopping === 0 && b.landmarks === 0 && b.taxi === 0, b);
		record("whole-view streets (the shoreline edge at z14/z15)", g.streets);
		record("transit features in the bay view", g.transit);
		return checks;
	}

	if (zoom === 11) {
		assert_("train lines drawn (transit-train-line > 0)", c["transit-train-line"] > 0, c["transit-train-line"]);
		assert_("no detail-tile geometry at z11 (streets group = 0)", g.streets === 0, g.streets);
		assert_("no shopping pins at z11", g.shopping === 0, g.shopping);
	} else if (zoom === 12.5) {
		// two synthetic notches land at ≈12.63 — above the 12.5 tram
		// threshold (the manifest's own z12.5 frames sat at 12.0: the
		// trusted wheel is inert after the synthetic drag — Session-6's
		// calibration note)
		if (place === "cbd" || place === "st-kilda" || place === "footscray" || place === "box-hill") {
			assert_("tram lines drawn from zoom 12.5 (transit-tram-line > 0 at ≈12.63)", c["transit-tram-line"] > 0, c["transit-tram-line"]);
		} else {
			record("tram lines (Frankston has no tram network; the coast screen is over the bay)", c["transit-tram-line"]);
		}
		assert_("no detail-tile geometry below z14 (streets group = 0)", g.streets === 0, g.streets);
		record("station labels on the network view (from z12)", c["transit-station-label"]);
	} else if (zoom === 14) {
		assert_("detail roads draw (streets group > 0)", g.streets > 0, g.streets);
		assert_("no shopping pins before 14.6", g.shopping === 0, g.shopping);
	} else if (zoom === 15) {
		assert_("detail roads draw (streets group > 0)", g.streets > 0, g.streets);
		if (place === "cbd" || place === "footscray") {
			assert_("shopping pins from 14.6 (shopping > 0)", g.shopping > 0, g.shopping);
		} else {
			record("shopping pins (the round's gated places assert this; these views only record)", g.shopping);
		}
		record("tram-stop dots (threshold 15.0)", c["detail-stop-tram"]);
	} else if (zoom === 16) {
		assert_("street names drawn (detail-road-name-minor > 0)", c["detail-road-name-minor"] > 0, c["detail-road-name-minor"]);
		record("taxi-rank dots (threshold 15.6)", c["detail-taxi"]);
		record("bus-stop dots (threshold 16.0)", c["detail-stop-bus"]);
	}
	return checks;
}

/** The evidence frames this run files (≤ 10, the AGENT-RULES §4 budget). */
const EVIDENCE_FRAMES = new Set([
	"cbd-z11-1280x800", "cbd-z12.5-1280x800", "cbd-z14-1280x800", "cbd-z15-1280x800",
	"cbd-z16-1280x800", "footscray-z15-1280x800", "coast-z15-1280x800", "cbd-z15-390x844",
	"streets-off-cbd-z15-1280x800",
]);

const browser = await chromium.launch({
	args: [`--host-resolver-rules=MAP ${HOST} ${EDGE_IP}`],
});
const consoleErrors = [];
const pageErrors = [];

const screen = async ({ place, zoom, phone, centreId, point, centreOn }) => {
	const viewport = phone ? { width: 390, height: 844 } : { width: 1280, height: 800 };
	const page = await browser.newPage({ viewport, deviceScaleFactor: phone ? 2 : 1 });
	page.on("console", (msg) => {
		if (msg.type() === "error") consoleErrors.push({ screen: `${place}-z${zoom}`, text: msg.text() });
	});
	page.on("pageerror", (err) => pageErrors.push({ screen: `${place}-z${zoom}`, text: String(err) }));
	try {
		await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 45_000 });
		// the round's own camera: the fly-to-centre landing, then the
		// drag-centre pan — the place sits on the canvas centre through
		// every later step
		await centreCamera(page, {
			centreId,
			point,
			phone,
			centreOn,
		});
		if (zoom === 11) await stepZoom(page, -1);
		else if (zoom === 12.5) await wheelNotches(page, 2); // ≈12.63 — see wheelNotches' note
		else await stepZoom(page, zoom - LANDING_ZOOM);
		await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
		await page.waitForTimeout(600);
		await expandLayerControl(page); // the control open on every screen, as the manifest's set
		await page.waitForTimeout(150);

		const counts = await page.evaluate(countFeatures, GROUPS);
		const checks = hierarchyVerdict(place, zoom, counts);

		let evidence = null;
		const frame = `${place}-z${zoom}-${phone ? "390x844" : "1280x800"}`;
		if (EVIDENCE_FRAMES.has(frame)) {
			const file = `live-${frame}.png`;
			const full = path.join(OUT, file);
			await page.screenshot({ path: full, type: "png" });
			const rawBytes = statSync(full).size;
			let quantizedFrom = null;
			if (rawBytes > 409600) {
				try {
					const { createRequire } = await import("node:module");
					const sharp = createRequire(import.meta.url)("sharp");
					const buffer = await sharp(full).png({ palette: true, colors: 256 }).toBuffer();
					writeFileSync(full, buffer);
					quantizedFrom = rawBytes;
				} catch {
					// no sharp — the frame stays as captured
				}
			}
			evidence = { file, bytes: statSync(full).size, quantizedFrom };
		}

		const record = {
			screen: frame,
			measuredZoom: counts.zoom,
			groups: counts.groups,
			canaries: counts.canaries,
			centreBox: counts.centreBox,
			checks,
			evidence,
		};
		report.screens.push(record);
		const failed = checks.filter((c) => c.asserted && !c.ok);
		console.log(
			`${frame}: ${failed.length === 0 ? "OK" : "CHECK FAILED"} — ` +
			`streets ${counts.groups.streets}, transit ${counts.groups.transit}, shopping ${counts.groups.shopping}, landmarks ${counts.groups.landmarks}, taxi ${counts.groups.taxi}` +
			(failed.length ? ` — FAILED: ${failed.map((f) => f.check).join("; ")}` : ""),
		);
		return record;
	} finally {
		await page.close();
	}
};

mkdirSync(OUT, { recursive: true });

// the ladder at all six places, desktop (the manifest's primary size)
for (const place of PLACES) {
	for (const zoom of ZOOMS) {
		await screen({ place: place.slug, ...place, zoom, phone: false });
	}
}
// the phone spot-check at the flagship screen (the control's phone path —
// the collapsed disclosure opened through its own toggle)
await screen({ place: "cbd", centreId: "melbourne-central-city", point: [144.9643, -37.81329], zoom: 15, phone: true });

// ---- the overlay control (CONTRACTS-DETAIL §9) — one deep interaction pass ----
{
	const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
	page.on("console", (msg) => {
		if (msg.type() === "error") consoleErrors.push({ screen: "overlay-control", text: msg.text() });
	});
	page.on("pageerror", (err) => pageErrors.push({ screen: "overlay-control", text: String(err) }));
	try {
		await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 45_000 });
		await centreCamera(page, { centreId: "melbourne-central-city", point: [144.9643, -37.81329], phone: false });
		await stepZoom(page, 15 - LANDING_ZOOM);
		await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
		await page.waitForTimeout(600);
		await expandLayerControl(page);

		const rows = {};
		for (const label of ROW_LABELS) {
			const box = page.getByRole("checkbox", { name: label });
			rows[label] = await box.count();
		}
		const allRowsPresent = Object.values(rows).every((n) => n === 1);

		// the toggle flips the group's layers' visibility and back (streets)
		const streets = page.getByRole("checkbox", { name: "Streets & roads" });
		const before = await page.evaluate(layerVisibility, "detail-highway");
		await streets.uncheck();
		await page.waitForTimeout(400);
		const off = await page.evaluate(layerVisibility, "detail-highway");
		let streetsOffEvidence = null;
		{
			const file = "live-streets-off-cbd-z15-1280x800.png";
			const full = path.join(OUT, file);
			await page.screenshot({ path: full, type: "png" });
			const rawBytes = statSync(full).size;
			let quantizedFrom = null;
			if (rawBytes > 409600) {
				const { createRequire } = await import("node:module");
				const sharp = createRequire(import.meta.url)("sharp");
				const buffer = await sharp(full).png({ palette: true, colors: 256 }).toBuffer();
				writeFileSync(full, buffer);
				quantizedFrom = rawBytes;
			}
			streetsOffEvidence = { file, bytes: statSync(full).size, quantizedFrom };
		}
		const countsOff = await page.evaluate(countFeatures, GROUPS);
		await streets.check();
		await page.waitForTimeout(400);
		const back = await page.evaluate(layerVisibility, "detail-highway");
		const countsOn = await page.evaluate(countFeatures, GROUPS);

		report.overlayControl = {
			rows: ROW_LABELS.map((label) => ({ label, checkboxes: rows[label] })),
			allRowsPresent,
			streetsToggle: {
				before, off, back,
				streetsFeaturesOff: countsOff.groups.streets,
				streetsFeaturesOn: countsOn.groups.streets,
				pass: before === "visible" && off === "none" && back === "visible" &&
					countsOff.groups.streets === 0 && countsOn.groups.streets > 0,
			},
			evidence: streetsOffEvidence,
		};
		console.log(
			`overlay-control: rows ${allRowsPresent ? "all present" : "MISSING"}, streets toggle ${before}→${off}→${back} (features ${countsOn.groups.streets}→${countsOff.groups.streets}→${countsOn.groups.streets})`,
		);
	} finally {
		await page.close();
	}
}

await browser.close();

report.consoleErrors = consoleErrors;
report.pageErrors = pageErrors;
const failedChecks = report.screens.flatMap((s) =>
	s.checks.filter((c) => c.asserted && !c.ok).map((c) => ({ screen: s.screen, ...c })),
);
report.verdict = {
	failedChecks,
	overlayControl: report.overlayControl?.streetsToggle?.pass === true && report.overlayControl?.allRowsPresent === true,
	consoleErrors: consoleErrors.length,
	pageErrors: pageErrors.length,
	status: failedChecks.length === 0 && report.overlayControl?.streetsToggle?.pass === true && report.overlayControl?.allRowsPresent === true && consoleErrors.length === 0 && pageErrors.length === 0 ? "pass" : "fail",
};
report.capturedAt = new Date().toISOString();
try {
	report.commit = execSync("git rev-parse HEAD", { cwd: ROOT }).toString().trim();
	report.baseNote = "the deployed worker at the check time; main carries the round plus the Round-4 work merged after it (the landmarks layer's zoom behaviour is the Round-4 owner correction: none at overview, first at 12.5)";
} catch {
	report.commit = null;
}
writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\nlive-spot-check: ${report.verdict.status} → ${path.relative(ROOT, REPORT)}`);
process.exitCode = report.verdict.status === "pass" ? 0 : 1;
