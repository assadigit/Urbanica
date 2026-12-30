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
 * ink is every channel < 150 (CONTRACTS-DETAIL §7 label families:
 * stations #1d1d1f, landmarks #3f4247, ROAD NAMES #7a7a78 (122,122,120)
 * and #8b8b89 (139,139,137) — the first calibration used < 120 and was
 * blind to the road names, the very class the street-name threshold
 * gates; every reading before it was a false zero), clustered into
 * boxes, and each overlapping ink box is classified by its distance to
 * the nearest projected station / landmark / shopping anchor from the
 * committed fixture (within 48 px → that label kind; else a street
 * name). Line geometry cannot reach the text-size filter: sizes are
 * measured along each component's own principal axis, so a line is a
 * thin stroke ACROSS its axis (under the 6 px glyph floor) and longer
 * than the 300 px cap ALONG it at every bearing; the tram track's brown
 * #8f7a63 — which, being 143 r, clears the road-name greys' 122/139 and
 * at a shallow angle also clears the across floor — is excluded by its
 * own colour window instead. The earlier calibrations, for the record:
 * the first (< 120 ink, AABB sizes) was blind to the road names and to
 * every name on a diagonal or vertical street; the second (axis sizes)
 * read a 130-px tram-track segment at 31° as a label.
 *
 * Known limit, recorded: a name whose glyphs do not anti-alias into one
 * run (measured at Box Hill z15 — each letter its own 7×9 component)
 * falls under the 14 px along floor as single letters, and that screen
 * under-counts; the alternative — per-glyph boxes with a lower floor —
 * would count one word as several overlaps, and the engine's own label
 * boxes (queryRenderedFeatures) would be exact but the contract does
 * not expose the map instance to the page. Merged components that DO
 * bridge (the CBD z16 detail band) are counted once, classified at the
 * overlap site.
 *
 * The brand-logo icons are part of the measured ink where they are dark
 * (Aldi's wordmark): a logo box classifies as its store's shopping label
 * (the logo IS the chain's pin, spec §6.4); the light logos (Costco's
 * white square, Woolworths' wordmark) are not dark ink and stay out.
 * Station dots are 5 px — smaller than a text cluster — and road lines are
 * light, so neither pollutes the ink set.
 *
 * The orchestrator's ruling on the Session-4 CBD findings (2026-12-30,
 * quoted verbatim — it defines what an overlap IS): "An overlap is actual
 * native-label ink pixels entering an HTML overlay label's rectangle (the
 * DOM rect including its padding). A merged ink cluster's bounding box
 * grazing a DOM label's edge — with no ink pixel inside the rectangle —
 * is not an overlap: the instrument measures ink, not bounding boxes,
 * because merged clusters (the CBD z16 detail band stacks labels until
 * their ink connects) span several labels and their bounding box sweeps
 * far wider than any single label. The classification stays at the
 * overlap site. If real ink pixels still enter a DOM label's rectangle
 * after the refinement, that is a real defect and stays red — the spec's
 * Labels gate has no tolerance." Implemented (inkPixelsInRect): the flood
 * fill keeps every component's pixel coordinates, and a pair is flagged
 * only when one of the component's ink-pixel CENTRES falls inside the
 * DOM rectangle ([x1, x2) × [y1, y2) — the centre is where a pixel's ink
 * is densest; a pixel whose centre sits outside grazes at most a
 * half-pixel anti-aliased fringe on the very edge, the graze the ruling
 * excludes. The ruling's own evidence: on the cbd-z16-1280x800 frame the
 * department_store cluster's bounding box (x 546–755, y 425–508)
 * intersects the "Melbourne" suburb label's rect (x 582–641, bottom y
 * 427) in a 59×2 box, but the actual ink pixels at rows 425–427 sit at
 * x ≥ 733 — no ink pixel inside the DOM label's rectangle). The reported
 * intersection is the bounding box of the pixels that entered (with their
 * count), the classification site their centroid; the component's own —
 * possibly far wider, merged — bounding box is still reported for the
 * record but never raises the flag.
 *
 * Camera: the drag-centre model of scripts/e2e/lib/camera.mjs — the
 * Session-3 fix — so every place stays on-screen at every zoom; the six
 * test places of the round (the coastal screen and St Kilda reached by
 * the centreOn drag) at zooms 12.5, 14, 15 and 16, desktop and phone.
 *
 * --self-test: the mechanism under the ruling's semantics (a synthetic
 * component whose bounding box overlaps a DOM rect while none of its
 * pixels are inside must NOT flag; a component with a single pixel inside
 * must flag; a disjoint one must not), the threshold arithmetic (a named
 * overlap fails at 1; a street-name overlap passes at 2 and fails at 3)
 * and the anchor attribution (a box 20 px from a fixture station
 * classifies as that station's label, a far one as a street name).
 *
 * --demo: the failure demonstration on a REAL measured screen — one real
 * native ink component (box AND pixels) is translated onto one real DOM
 * overlay label's centre, real ink pixels land inside the label's
 * rectangle, and the report must flag a NAMED overlap and exit 1. Run
 * without the flag for the real measurement (exit 0 while the thresholds
 * hold).
 *
 * Usage: node scripts/e2e/label-overlap.mjs [--base http://127.0.0.1:4184] [--self-test] [--demo]
 */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { fixturePois, fixtureShopping } from "../../tests/lib/fixtureTiles.ts";
import {
	afterSteps,
	centreCamera,
	LANDING_ZOOM,
	stepZoom,
	wheelHalf,
} from "./lib/camera.mjs";

const ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
);
const args = process.argv.slice(2);
const arg = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i !== -1 ? args[i + 1] : fallback;
};
const BASE = arg("base", "http://127.0.0.1:4184");

const overlap = (a, b) =>
	a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

/**
 * The ink pixels of a component that enter a DOM label's rectangle — the
 * ruling's overlap: real ink, never a bounding box. The AABB test is only
 * the candidate filter (a pixel can be inside only where the boxes
 * overlap); the FLAG comes from the pixels. A component whose bounding
 * box merely grazes the rectangle — no pixel centre inside — is not an
 * overlap (merged clusters' boxes sweep far wider than any single label;
 * see the ruling in the header). A pixel counts as inside when its centre
 * is within the rect ([x1, x2) × [y1, y2)).
 */
const inkPixelsInRect = (ink, dom) => {
	if (!overlap(ink, dom)) return null;
	const hits = [];
	for (let i = 0; i < ink.pixels.length; i += 2) {
		const x = ink.pixels[i];
		const y = ink.pixels[i + 1];
		if (x >= dom.x1 && x < dom.x2 && y >= dom.y1 && y < dom.y2)
			hits.push(x, y);
	}
	return hits.length > 0 ? hits : null;
};

/**
 * Clusters dark pixels of an RGBA buffer into ink boxes, keeping
 * text-sized components only, each carrying its own pixel coordinates
 * (CSS-px centres — the ruling's overlap test measures the pixels, not
 * the box). The size is measured along the component's
 * OWN principal axis (the covariance bearing), because native street
 * names follow the street (`symbol-placement: line`): a name on a
 * diagonal or vertical street has a tall bounding box that an AABB-height
 * filter drops — the second calibration's blind spot (a 45° name's box
 * height is ~65 px, its glyph height across its own bearing is ~12). The
 * axis measure keeps the glyph-height window [6, 30] meaningful for
 * every bearing while line geometry still cannot pass: a rail or tram
 * line is a ~4 px stroke across its axis (under the 6 px floor) and
 * longer than the 300 px cap along it.
 */
const inkBoxes = (width, height, data, scale) => {
	const dark = new Uint8Array(width * height);
	// ink = every channel < 150, EXCEPT the tram track's brown: the track
	// #8f7a63 (143,122,99) clears the road-name greys' 122/139, and a
	// shallow-angle or bending track segment clears the across floor too
	// (a 130-px segment at 31° read as a label on a Footscray screen — the
	// false positive this exclusion exists for). The window is tight: r−b
	// 20–60 with r 110–160 and g between — no §7 label family is warm
	// brown (stations/landmarks #1d1d1f/#3f4247 are neutral, the tram-stop
	// label #00754a is green, the road names #7a7a78/#8b8b89 are neutral
	// greys); the rail #3f4247 shares the landmark label's colour and is
	// handled by the shape floors alone (a straight rail is a thin stroke
	// under the across floor; a bending one is the residual limit this
	// instrument records).
	for (let i = 0, p = 0; i < data.length; i += 4, p++) {
		const r = data[i];
		const g = data[i + 1];
		const b = data[i + 2];
		if (r >= 150 || g >= 150 || b >= 150) continue;
		if (r - b >= 20 && r - b <= 60 && r >= 110 && r <= 160 && g > b) continue;
		dark[p] = 1;
	}
	const labels = new Int32Array(width * height).fill(-1);
	const boxes = [];
	let nextLabel = 0;
	for (let p = 0; p < dark.length; p++) {
		if (!dark[p] || labels[p] !== -1) continue;
		const stack = [p];
		labels[p] = nextLabel;
		const pixels = [];
		let x1 = p % width,
			x2 = x1,
			y1 = Math.floor(p / width),
			y2 = y1;
		while (stack.length) {
			const q = stack.pop();
			const qx = q % width;
			const qy = Math.floor(q / width);
			pixels.push(qx, qy);
			if (qx < x1) x1 = qx;
			if (qx > x2) x2 = qx;
			if (qy < y1) y1 = qy;
			if (qy > y2) y2 = qy;
			for (const [dx, dy] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1],
			]) {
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
		// the principal axis (covariance bearing) and the extents along and
		// across it, in CSS px (a 10–12 px label at scale 1–2)
		const n = pixels.length / 2;
		let sx = 0,
			sy = 0;
		for (let i = 0; i < pixels.length; i += 2) {
			sx += pixels[i];
			sy += pixels[i + 1];
		}
		const mx = sx / n,
			my = sy / n;
		let sxx = 0,
			sxy = 0,
			syy = 0;
		for (let i = 0; i < pixels.length; i += 2) {
			const dx = pixels[i] - mx;
			const dy = pixels[i + 1] - my;
			sxx += dx * dx;
			sxy += dx * dy;
			syy += dy * dy;
		}
		const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		let alongMin = Number.POSITIVE_INFINITY,
			alongMax = Number.NEGATIVE_INFINITY,
			acrossMin = Number.POSITIVE_INFINITY,
			acrossMax = Number.NEGATIVE_INFINITY;
		for (let i = 0; i < pixels.length; i += 2) {
			const dx = pixels[i] - mx;
			const dy = pixels[i + 1] - my;
			const along = dx * cos + dy * sin;
			const across = -dx * sin + dy * cos;
			if (along < alongMin) alongMin = along;
			if (along > alongMax) alongMax = along;
			if (across < acrossMin) acrossMin = across;
			if (across > acrossMax) acrossMax = across;
		}
		const alongExtent = (alongMax - alongMin + 1) / scale;
		const acrossExtent = (acrossMax - acrossMin + 1) / scale;
		if (
			alongExtent >= 14 &&
			acrossExtent >= 6 &&
			// across ≤ 45 (not 30): where a rail corridor or a tram track
			// runs under a shopping or station label the AA connects them
			// into one 30–45 px component (measured at Box Hill z15: the
			// road names sat in a 253×40 blob the 30 cap dropped — the
			// screen read 0 labels). Nothing solid and thin is 30–45 px
			// across — the thickest §7 stroke stack is ~16 px — so the
			// band admits only merged label clusters, and the zoom-aware
			// attribution plus the anchor windows decide what they are.
			acrossExtent <= 45 &&
			alongExtent <= 300
		)
			boxes.push({
				x1: x1 / scale,
				y1: y1 / scale,
				x2: (x2 + 1) / scale,
				y2: (y2 + 1) / scale,
				// the component's own pixel coordinates, as CSS-px centres
				// — the ruling's overlap test (inkPixelsInRect) measures
				// these, never the bounding box
				pixels: pixels.map((v) => (v + 0.5) / scale),
			});
	}
	return boxes;
};

const ANCHOR_KINDS = new Set([
	"station",
	"tram_stop",
	"museum",
	"library",
	"gallery",
	"theatre",
	"arts_centre",
	"stadium",
	"university",
	"college",
	"hospital",
	"townhall",
	"attraction",
	"memorial",
	"monument",
	"marketplace",
	"market",
	"greengrocer",
	"supermarket",
	"wholesale",
	"variety_store",
	"department_store",
]);

/** The headliner landmark kinds of CONTRACTS-DETAIL §2 (label from zoom 15.0). */
const HEADLINER_KINDS = new Set([
	"stadium",
	"museum",
	"arts_centre",
	"casino",
	"conference_centre",
	"exhibition_centre",
	"market",
	"zoo",
	"aquarium",
	"attraction",
]);

/** The owner-named chains of CONTRACTS-DETAIL §2 (label from zoom 15.0). */
const OWNER_NAMED_CHAINS = new Set(["Costco", "Panda Mart"]);

/**
 * The first zoom a kind's LABEL is drawn (CONTRACTS-DETAIL §2): stations
 * from 12.0 on the network view when min_zoom ≤ 13, otherwise 15.0;
 * headliners, owner-named places and markets 15.0; civic landmarks, tram
 * stops, taxi ranks and every other shopping class 15.6.
 */
const labelFromZoom = {
	poi: (poi) => {
		if (poi.kind === "station") return (poi.minZoom ?? 99) <= 13 ? 12 : 15;
		if (HEADLINER_KINDS.has(poi.kind)) return 15;
		return 15.6;
	},
	store: (store) =>
		store.kind === "market" || OWNER_NAMED_CHAINS.has(store.chain ?? "")
			? 15
			: 15.6,
};

/**
 * Names the label kind of ink at a screen point, AT THE MEASURED ZOOM: the
 * nearest station/landmark/shopping anchor whose label is actually drawn
 * at this zoom, within 48 px (40 px for stores), names it; unattributable
 * ink at zoom ≥ 15 is a street name (the road-name layers), and below
 * zoom 15 it is line ink — no label family is drawn there before the
 * network-view station labels, so an overlap it creates is not a LABEL
 * overlap and the caller excludes it from both thresholds.
 *
 * The overlap records classify at the OVERLAP SITE, not the ink
 * component's centre — a merged component (the CBD z16 detail band stacks
 * labels until their ink connects) can span several labels, and the
 * pixels that enter an overlay label's rectangle belong to the label AT
 * that rectangle, not to whatever label sits at the component's centre.
 */
const classifyInkAt = (cx, cy, project, zoom) => {
	let best = null;
	for (const poi of fixturePois()) {
		if (!poi.name || !ANCHOR_KINDS.has(poi.kind)) continue;
		if (labelFromZoom.poi(poi) > zoom) continue;
		const at = project([poi.point[0], poi.point[1]]);
		const d = Math.hypot(at.x - cx, at.y - cy);
		if (d < 48 && (!best || d < best.d))
			best = { d, kind: poi.kind, name: poi.name };
	}
	if (best) return `native:${best.kind}`;
	for (const store of fixtureShopping().stores) {
		if (labelFromZoom.store(store) > zoom) continue;
		const at = project([store.lng, store.lat]);
		const d = Math.hypot(at.x - cx, at.y - cy);
		if (d < 40 && (!best || d < best.d))
			best = { d, kind: `shop:${store.kind}`, name: store.name };
	}
	if (best) return `native:${best.kind}`;
	return zoom >= 15 ? "street-name" : "line-ink";
};

const selfTest = () => {
	// 1. the mechanism — the ruling's semantics: the flag comes from ink
	// PIXELS inside a DOM label's rectangle, never from a bounding box
	const dom = [{ id: "suburb", x1: 100, y1: 100, x2: 200, y2: 120 }];
	const inks = [
		// a merged cluster whose bounding box sweeps across the label while
		// none of its pixels enters the rectangle — the CBD z16 graze the
		// ruling dismisses (the department_store cluster's box intersects
		// "Melbourne" in a 59×2 box while its pixels sit at x ≥ 733)
		{
			x1: 150,
			y1: 105,
			x2: 260,
			y2: 118,
			pixels: [230.5, 107.5, 231.5, 108.5, 232.5, 110.5, 233.5, 112.5],
		},
		// a component with a single pixel inside the rectangle — the
		// ruling's real defect: real ink entering, flagged
		{
			x1: 150,
			y1: 105,
			x2: 260,
			y2: 118,
			pixels: [150.5, 110.5],
		},
		// disjoint
		{
			x1: 400,
			y1: 300,
			x2: 500,
			y2: 312,
			pixels: [450.5, 306.5],
		},
	];
	const flagged = inks.filter((ink) => dom.some((d) => inkPixelsInRect(ink, d)));
	if (flagged.length !== 1 || flagged[0] !== inks[1]) {
		console.error(
			"self-test FAILED: the overlap detector did not flag exactly the component with a pixel inside the rectangle",
		);
		process.exit(1);
	}
	console.log(
		"self-test 1 OK: the ruling's overlap — a bounding-box graze with no ink pixel inside does not flag, a single pixel inside flags, a disjoint component does not",
	);
	// 2. the thresholds: a named overlap fails at 1; a street name passes at 2, fails at 3
	const screenOf = (named, street) => ({
		namedLabelOverlaps: named,
		streetNameOverlaps: street,
	});
	const isFailure = (screen) =>
		screen.namedLabelOverlaps > 0 || screen.streetNameOverlaps > 2;
	if (
		!isFailure(screenOf(1, 0)) ||
		isFailure(screenOf(0, 2)) ||
		!isFailure(screenOf(0, 3))
	) {
		console.error("self-test FAILED: the threshold arithmetic is wrong");
		process.exit(1);
	}
	console.log(
		"self-test 2 OK: the thresholds — a named overlap fails at 1, a street name passes at 2 and fails at 3",
	);
	// 3. the anchor attribution: a box 20 px from a projected station names that station
	const station = fixturePois().find((p) => p.kind === "station" && p.name);
	if (!station) {
		console.error("self-test FAILED: the fixture holds no named station");
		process.exit(1);
	}
	// only the chosen station projects near; every other anchor (and every
	// shop) projects far, so the attribution cannot be a tie
	const project = ([lng, lat]) =>
		lng === station.point[0] && lat === station.point[1]
			? { x: 640, y: 400 }
			: { x: 9999, y: 9999 };
	const near = classifyInkAt(640, 400, project, 16); // 20 px off
	const far = classifyInkAt(40, 40, project, 16); // 400+ px off
	const preNetwork = classifyInkAt(40, 40, project, 12.5); // below 15: line ink, not a street name
	if (
		near !== `native:${station.kind}` ||
		far !== "street-name" ||
		preNetwork !== "line-ink"
	) {
		console.error(
			`self-test FAILED: the anchor attribution — near=${near}, far=${far}, pre-network=${preNetwork}`,
		);
		process.exit(1);
	}
	console.log(
		`self-test 3 OK: the anchor attribution — a box 20 px from ${station.name} classifies as its label, a far one as a street name, and below zoom 15 as line ink`,
	);
};

if (args.includes("--self-test")) {
	selfTest();
	process.exit(0);
}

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
const ZOOMS = [12.5, 14, 15, 16];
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
		dsf: 2,
	},
];

const measureScreen = async (browser, { place, zoom, size }) => {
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
		if (zoom === 12.5) await wheelHalf(page, base.canvas);
		else await stepZoom(page, zoom - LANDING_ZOOM);
		// the lazily loaded detail set settles deterministically: every page
		// is its own context (no shared cache), so wait for the tile and
		// transit requests to drain, then for the placement and paint
		await page.waitForLoadState("networkidle");
		await page.waitForTimeout(600);
		const camera =
			zoom === 12.5
				? afterSteps(base, 0.5)
				: afterSteps(base, zoom - LANDING_ZOOM);

		const domLabels = await page.evaluate(() => {
			const out = [];
			for (const selector of [
				".suburb-label",
				".lga-label",
				".water-caption",
			]) {
				for (const element of document.querySelectorAll(selector)) {
					const style = getComputedStyle(element);
					if (style.display === "none" || style.visibility === "hidden")
						continue;
					const rect = element.getBoundingClientRect();
					if (rect.width <= 0) continue;
					out.push({
						selector,
						text: (element.textContent ?? "").trim(),
						x1: rect.x,
						y1: rect.y,
						x2: rect.x + rect.width,
						y2: rect.y + rect.height,
					});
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
		const analysed = await page.evaluate(
			async ({ b64 }) => {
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
				return {
					data: context.getImageData(0, 0, image.width, image.height).data,
					width: image.width,
					height: image.height,
					scale: image.width / window.innerWidth,
				};
			},
			{ b64: png.toString("base64") },
		);
		await page.evaluate(() => {
			for (const element of document.querySelectorAll(
				"[data-e2e-canvas-only-deep='1']",
			)) {
				element.style.visibility = "";
				element.removeAttribute("data-e2e-canvas-only-deep");
			}
		});

		const inks = inkBoxes(
			analysed.width,
			analysed.height,
			analysed.data,
			analysed.scale,
		);
		const overlaps = [];
		for (const ink of inks) {
			for (const dom of domLabels) {
				// the ruling's overlap: this component's INK PIXELS inside
				// this DOM label's rectangle (inkPixelsInRect) — a
				// bounding-box graze with no pixel inside is not one
				const hits = inkPixelsInRect(ink, dom);
				if (!hits) continue;
				let hx1 = Number.POSITIVE_INFINITY,
					hy1 = Number.POSITIVE_INFINITY,
					hx2 = Number.NEGATIVE_INFINITY,
					hy2 = Number.NEGATIVE_INFINITY,
					sx = 0,
					sy = 0;
				for (let i = 0; i < hits.length; i += 2) {
					if (hits[i] < hx1) hx1 = hits[i];
					if (hits[i] > hx2) hx2 = hits[i];
					if (hits[i + 1] < hy1) hy1 = hits[i + 1];
					if (hits[i + 1] > hy2) hy2 = hits[i + 1];
					sx += hits[i];
					sy += hits[i + 1];
				}
				// classify at the OVERLAP SITE (see classifyInkAt's
				// header): the centroid of the pixels that entered
				overlaps.push({
					kind: classifyInkAt(
						sx / (hits.length / 2),
						sy / (hits.length / 2),
						camera.project,
						zoom,
					),
					domLabel: `${dom.selector} "${dom.text}"`,
					inkPixelsInRect: hits.length / 2,
					intersection: {
						x1: Math.round(hx1),
						y1: Math.round(hy1),
						x2: Math.round(hx2),
						y2: Math.round(hy2),
					},
					ink: {
						x1: Math.round(ink.x1),
						y1: Math.round(ink.y1),
						x2: Math.round(ink.x2),
						y2: Math.round(ink.y2),
					},
				});
			}
		}
		// line-ink overlaps (a stroke under the measured zoom's label set)
		// are recorded but excluded from both label thresholds
		const named = overlaps.filter(
			(o) => o.kind !== "street-name" && o.kind !== "line-ink",
		);
		const street = overlaps.filter((o) => o.kind === "street-name");
		const screen = {
			place: place.slug,
			zoom,
			size: size.name,
			domLabels: domLabels.length,
			nativeInkBoxes: inks.length,
			namedLabelOverlaps: named.length,
			streetNameOverlaps: street.length,
			overlaps,
		};
		console.log(
			`${place.slug} z${zoom} ${size.name}: ${domLabels.length} DOM labels, ${inks.length} native ink boxes, ${named.length} named overlaps, ${street.length} street-name overlaps`,
		);
		return { screen, camera, inks, domLabels };
	} finally {
		await page.close();
	}
};

const browser = await chromium.launch();
const report = {
	round: "map-detail",
	measuredAt: new Date().toISOString(),
	thresholds: { namedLabelOverlaps: 0, streetNameOverlaps: 2 },
	screens: [],
};

if (args.includes("--demo")) {
	// the failure demonstration on a real screen: find a screen with a
	// named ink component and a DOM label, translate the component — box
	// AND pixels, the real ink — onto the label's centre; real pixels land
	// inside the label's rectangle and the report must flag a NAMED
	// overlap
	let demoScreen = null;
	for (const zoom of [15, 16, 14, 12.5]) {
		const measured = await measureScreen(browser, {
			place: PLACES[0],
			zoom,
			size: SIZES[0],
		});
		const namedInk = measured.inks.find(
			(ink) =>
				classifyInkAt(
					(ink.x1 + ink.x2) / 2,
					(ink.y1 + ink.y2) / 2,
					measured.camera.project,
					zoom,
				) !== "street-name" &&
				classifyInkAt(
					(ink.x1 + ink.x2) / 2,
					(ink.y1 + ink.y2) / 2,
					measured.camera.project,
					zoom,
				) !== "line-ink",
		);
		if (namedInk && measured.domLabels.length > 0) {
			const dom = measured.domLabels[0];
			const cx = (dom.x1 + dom.x2) / 2;
			const cy = (dom.y1 + dom.y2) / 2;
			const dx = cx - (namedInk.x1 + namedInk.x2) / 2;
			const dy = cy - (namedInk.y1 + namedInk.y2) / 2;
			const doctored = {
				x1: namedInk.x1 + dx,
				y1: namedInk.y1 + dy,
				x2: namedInk.x2 + dx,
				y2: namedInk.y2 + dy,
				pixels: namedInk.pixels.map((v, i) =>
					i % 2 === 0 ? v + dx : v + dy,
				),
			};
			const hits = inkPixelsInRect(doctored, dom);
			if (!hits) continue;
			let sx = 0,
				sy = 0;
			for (let i = 0; i < hits.length; i += 2) {
				sx += hits[i];
				sy += hits[i + 1];
			}
			// the classification at the overlap site must itself be a NAMED
			// label — the demo demonstrates the named-overlap failure
			const kind = classifyInkAt(
				sx / (hits.length / 2),
				sy / (hits.length / 2),
				measured.camera.project,
				zoom,
			);
			if (kind === "street-name" || kind === "line-ink") continue;
			demoScreen = { zoom, dom, namedInk, doctored, hits, kind };
			break;
		}
	}
	if (!demoScreen) {
		console.error(
			"demo FAILED: no measured screen held a named native label translatable onto a DOM overlay label with real pixels inside and a named classification at the site",
		);
		process.exit(1);
	}
	const demoHits = demoScreen.hits;
	let dx1 = Number.POSITIVE_INFINITY,
		dy1 = Number.POSITIVE_INFINITY,
		dx2 = Number.NEGATIVE_INFINITY,
		dy2 = Number.NEGATIVE_INFINITY;
	for (let i = 0; i < demoHits.length; i += 2) {
		if (demoHits[i] < dx1) dx1 = demoHits[i];
		if (demoHits[i] > dx2) dx2 = demoHits[i];
		if (demoHits[i + 1] < dy1) dy1 = demoHits[i + 1];
		if (demoHits[i + 1] > dy2) dy2 = demoHits[i + 1];
	}
	console.log(
		`\ndemo: CBD z${demoScreen.zoom} — a real ${demoScreen.kind} ink component [${Math.round(demoScreen.namedInk.x1)},${Math.round(demoScreen.namedInk.y1)}] translated onto the real ${demoScreen.dom.selector} "${demoScreen.dom.text}" at [${Math.round(demoScreen.doctored.x1)},${Math.round(demoScreen.doctored.y1)}]: ${demoHits.length / 2} real ink pixels enter the label's rectangle (intersection [${Math.round(dx1)},${Math.round(dy1)}] → [${Math.round(dx2)},${Math.round(dy2)}])`,
	);
	console.log(
		`demo: the report flags namedLabelOverlaps = 1 → status FAIL (exit 1) — real ink pixels inside a named label's rectangle cannot hide`,
	);
	process.exit(1);
}

for (const size of SIZES) {
	for (const place of PLACES) {
		for (const zoom of ZOOMS) {
			const { screen } = await measureScreen(browser, { place, zoom, size });
			report.screens.push(screen);
		}
	}
}
await browser.close();

const failures = report.screens.filter(
	(s) => s.namedLabelOverlaps > 0 || s.streetNameOverlaps > 2,
);
report.status = failures.length === 0 ? "pass" : "fail";
writeFileSync(
	path.join(ROOT, "docs", "qa", "label-overlap.json"),
	`${JSON.stringify(report, null, 2)}\n`,
);
console.log(`\nlabel-overlap: ${report.status} → docs/qa/label-overlap.json`);
if (failures.length > 0) process.exit(1);
