/**
 * Map-detail gates (spec-map-detail.md §7, orchestrator/CONTRACTS-DETAIL.md).
 *
 * Two families run in this file:
 *
 *  1. Gates that hold on the Session-0 contract commit (no detail layers
 *     exist yet) and must KEEP holding as lanes A/B/C merge: the opening
 *     view loads no detail tile and no transit line file (lazy loading),
 *     the fixture is served byte-exactly through scripts/e2e/serve.mjs
 *     --fixture, a missing tile is a 404 (never silent HTML), and no
 *     console error at any of the six test places.
 *
 *  2. Gates against the CONTRACT's layers and thresholds (road hierarchy,
 *     stops, taxi ranks, parks, landmarks, shopping pins, bus switch,
 *     overlay control, coast). All green since B's PR #78 (the deferred
 *     detail load + the rendering fix) and C's #74: they were red on the
 *     pre-#78 tip 07e499b2 (the eager loadDetail fetch and zero detail
 *     pixels at zoom 15) with the defects diagnosed to lane B. They are
 *     never skipped: a merged regression must turn them red, not hide
 *     behind a skip.
 *
 * Camera: the public `urbanica:fly-to-centre` event (CONTRACTS §6) plus
 * the zoom buttons; the analytic projection of tests/e2e/detail.ts
 * (validated against the fitted marker projection in the camera test
 * below). Sample points come from the committed fixture — data-driven, no
 * hand coordinates. All zooms in the assertions are MapLibre zooms.
 *
 * The pixel gates run on chromium-desktop only: the projection model and
 * the patch sampling assume the desktop layout; the phone is covered by
 * the DOM-level overlay-control gates and the visual captures.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import {
	afterSteps,
	busLineSample,
	cbdParkSample,
	cbdPoiSamples,
	cbdRoadSamples,
	centreCamera,
	clusteredRoadSamples,
	expandLayerControl,
	PLACES,
	sampleAt,
	newcomerPins,
	servicePlace,
	shoppingPins,
	stepZoom,
	trainLineSample,
	watchConsole,
} from "./detail";
import { failOnPageError, waitForMap } from "./helpers";

const ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
);
const FIXTURE = path.join(ROOT, "tests", "fixtures", "detail-tiles");

test.beforeEach(({ page }) => {
	failOnPageError(page);
});

test.describe("fixture serving (green now; binds the harness)", () => {
	test("the fixture is mapped at /data: metadata, tiles, transit, shopping, sprite", async ({
		request,
	}) => {
		const detail = await request.get("/data/detail.json");
		expect(detail.status(), "/data/detail.json is the fixture copy").toBe(200);
		const meta = await detail.json();
		expect(meta.tiles, "fixture detail.json reports its 24 tiles").toBe(24);
		expect(meta.minzoom).toBe(14);
		expect(meta.maxzoom).toBe(15);
		const tile = await request.get("/data/detail/14/14789/10053.pbf");
		expect(tile.status()).toBe(200);
		const committed = readFileSync(
			path.join(FIXTURE, "detail", "14", "14789", "10053.pbf"),
		);
		expect(
			Buffer.from(await tile.body()),
			"served tile is byte-identical to the fixture",
		).toEqual(committed);
		const empty = await request.get("/data/detail/15/29580/20120.pbf");
		expect(
			empty.status(),
			"the zero-byte empty tile serves 200 with no bytes",
		).toBe(200);
		expect((await empty.body()).length).toBe(0);
		for (const file of [
			"/data/transit/train-lines.geojson",
			"/data/transit/tram-lines.geojson",
			"/data/transit/bus-lines.geojson",
			"/data/shopping.json",
			"/sprites/shopping.json",
			"/sprites/shopping@2x.png",
		]) {
			const response = await request.get(file);
			expect(response.status(), `${file} is served from the fixture`).toBe(200);
		}
	});

	test("a tile outside the fixture answers the SPA fallback HTML, as Cloudflare does", async ({
		request,
	}) => {
		// The live deploy answers missing /data files with 200 text/html
		// (measured on main: GET /data/detail.json → 200 text/html) — the
		// urbanica-tiles protocol handler must turn that shape into an empty
		// tile (CONTRACTS-DETAIL §4, spec §7.7 "a missing tile never draws").
		// The stub server reproduces the same shape so the e2e gates exercise
		// the production path (Agent B's note, PR #68), not a local 404.
		for (const missing of [
			"/data/detail/15/29599/20120.pbf",
			"/data/detail/16/58330/40240.pbf",
		]) {
			const response = await request.get(missing);
			expect(
				response.status(),
				`${missing} answers 200 (the SPA fallback)`,
			).toBe(200);
			expect(
				response.headers()["content-type"],
				`${missing} answers text/html — the shape the protocol handler empties`,
			).toContain("text/html");
			expect(
				(await response.body()).length,
				`${missing} answers the index.html document`,
			).toBeGreaterThan(100);
		}
	});
});

test.describe("opening view (green now; binds lazy loading)", () => {
	test("the opening view loads no detail tile and no transit line file", async ({
		page,
	}) => {
		const requests: string[] = [];
		page.on("request", (request) => {
			const url = request.url();
			if (
				url.includes("/data/detail") ||
				url.includes("/data/transit/") ||
				url.includes("/data/shopping.json") ||
				url.includes("/sprites/shopping")
			)
				requests.push(url);
		});
		await page.goto("/");
		await waitForMap(page);
		await page.waitForTimeout(4000); // the scenery streams in after the opening hierarchy
		expect(
			requests,
			"the opening view must not load the detail set, line files, shopping index or sprite (spec §7.4: the opening view is unchanged; lazy loading from zoom 11)",
		).toEqual([]);
	});
});

test.describe("camera model (green now; the harness the pixel gates rely on)", () => {
	test("the centred camera matches the app's own marker placement within 2 px", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"the analytic camera is validated against the app's own DOM placement — desktop only (see file header)",
		);
		const camera = await centreCamera(
			page,
			PLACES.cbd.centreId,
			PLACES.cbd.point,
		);
		expect(camera.zoom, "the fly-to-centre landing zoom (MapLibre)").toBe(12);
		// the independent measurement: the centre's own DOM marker, whose
		// screen box centre is where the app placed it. The full marker fit
		// (≥ 3 markers) is unreadable at the centred view — the drag that
		// moves the target onto the canvas centre leaves only two markers on
		// screen — so the anchor is the one marker that must sit at the
		// canvas centre by construction, checked against its real DOM box.
		const anchor = await page.evaluate((id) => {
			for (const marker of document.querySelectorAll(
				".centre-marker[data-centre-id]",
			)) {
				if (marker.getAttribute("data-centre-id") !== id) continue;
				const style = getComputedStyle(marker);
				if (
					style.display === "none" ||
					style.visibility === "hidden" ||
					Number(style.opacity) === 0
				)
					continue;
				const rect = (marker as HTMLElement).getBoundingClientRect();
				if (rect.width <= 0 || rect.height <= 0) continue;
				return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
			}
			return null;
		}, PLACES.cbd.centreId);
		expect(
			anchor,
			"the CBD centre's own marker is on screen at the centred view",
		).not.toBeNull();
		const projected = camera.project(PLACES.cbd.point);
		const error = Math.hypot(
			projected.x - (anchor?.x ?? 0),
			projected.y - (anchor?.y ?? 0),
		);
		testInfo.annotations.push({
			type: "camera",
			description: `model (${projected.x.toFixed(1)}, ${projected.y.toFixed(1)}) vs marker DOM (${anchor?.x.toFixed(1)}, ${anchor?.y.toFixed(1)}): ${error.toFixed(2)} px at zoom 12; canvas centre ${(camera.canvas.width / 2).toFixed(0)}, ${(camera.canvas.height / 2).toFixed(0)}`,
		});
		expect(
			error,
			`the analytic camera agrees with the app's own placement of the ${PLACES.cbd.centreId} marker (${error.toFixed(2)} px) — the landing, the drag and the composition all hold`,
		).toBeLessThanOrEqual(2);
	});
});

test.describe("zoom-12 network view (lane B's transit network merged in #68 — green)", () => {
	test("train lines are drawn at zoom 12 and a station label is visible", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"pixel gates — desktop only (see file header)",
		);
		test.setTimeout(90_000);
		const errors = watchConsole(page);
		// the fly-to-centre landing IS the zoom-12 network view
		const camera = await centreCamera(
			page,
			PLACES.cbd.centreId,
			PLACES.cbd.point,
		);
		expect(camera.zoom).toBe(12);

		const sample = trainLineSample();
		expect(
			sample,
			"the fixture holds a train line vertex near the CBD",
		).not.toBeNull();
		const at = camera.project(sample.lngLat);
		const [onLine] = await sampleAt(page, [
			{ id: "train", x: at.x, y: at.y, r: 5 },
		]);
		const linePixels =
			(onLine.classes.trainBlue ?? 0) + (onLine.classes.vlinePurple ?? 0);
		expect(
			linePixels,
			`the ${sample.operator} line "${sample.line}" draws at zoom 12 at [${sample.lngLat.map((v) => v.toFixed(4))}] — transit-train-line (CONTRACTS-DETAIL §4/§5: train lines from zoom 11); classes: ${JSON.stringify(onLine.classes)}`,
		).toBeGreaterThanOrEqual(3);

		// a station with min_zoom ≤ 13 carries a label on the network view from
		// zoom 12 (CONTRACTS-DETAIL §2) — native text: dark ink near the point
		const station = cbdPoiSamples().stationLabelled;
		expect(
			station,
			"the fixture holds a labelled station near the CBD",
		).not.toBeNull();
		const stationAt = camera.project([station.point[0], station.point[1]]);
		const [labelPatch] = await sampleAt(page, [
			{ id: "station-label", x: stationAt.x + 16, y: stationAt.y - 12, r: 24 },
		]);
		expect(
			(labelPatch.classes.dark ?? 0) + (labelPatch.classes.trainBlue ?? 0),
			`a station label draws near ${station.name} at zoom 12 — transit-station-label (CONTRACTS-DETAIL §5: labels of stations with min_zoom ≤ 13 from zoom 12); classes: ${JSON.stringify(labelPatch.classes)}`,
		).toBeGreaterThanOrEqual(6);
		expect(errors, "no console error on the network view").toEqual([]);
	});
});

test.describe("detail zooms in the fixture area (green since B's PR #78; binds every merge)", () => {
	test("the road hierarchy: a freeway is wider than a street and a street wider than a lane", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"pixel gates — desktop only (see file header)",
		);
		test.setTimeout(90_000);
		const errors = watchConsole(page);
		// Footscray is the fixture place whose zoom-15 view holds freeway,
		// street and lane together — the CBD view has no freeway (the nearest
		// motorway runs 1.5 km south of the Hoddle Grid centre, outside the
		// ±1.2 km × ±750 m screen). The samples are picked as a CLUSTER (the
		// tightest triple) and the view centres on their centroid.
		const samples = clusteredRoadSamples(PLACES.footscray.point, 1);
		for (const key of ["highway", "street", "lane"] as const) {
			expect(
				samples[key],
				`the fixture holds an isolated ${key} sample around Footscray`,
			).not.toBeNull();
			expect(
				samples[key].isolationM,
				`the ${key} sample is isolated from other road classes (got ${samples[key].isolationM.toFixed(0)} m)`,
			).toBeGreaterThan(8);
		}
		const centroid: [number, number] = [
			(samples.highway.lngLat[0] +
				samples.street.lngLat[0] +
				samples.lane.lngLat[0]) /
				3,
			(samples.highway.lngLat[1] +
				samples.street.lngLat[1] +
				samples.lane.lngLat[1]) /
				3,
		];
		const base = await centreCamera(
			page,
			PLACES.footscray.centreId,
			PLACES.footscray.point,
			centroid,
		);
		await stepZoom(page, 3); // MapLibre zoom 15 (detail roads from 14, street names from 15)
		const camera = afterSteps(base, 3);
		expect(camera.zoom).toBe(15);
		const patches = (["highway", "street", "lane"] as const).map((key) => {
			const at = camera.project(samples[key].lngLat);
			return { id: key, x: at.x, y: at.y, r: 9 };
		});
		const measured = await sampleAt(page, patches);
		const widths = new Map(
			measured.map((patch) => [
				patch.id,
				(patch.classes.roadWhite ?? 0) + (patch.classes.roadGrey ?? 0),
			]),
		);
		const highway = widths.get("highway") ?? 0;
		const street = widths.get("street") ?? 0;
		const lane = widths.get("lane") ?? 0;
		expect(
			highway,
			`freeway road pixels (${highway}) must clearly exceed street (${street}) at zoom 15 — detail-highway vs detail-minor (CONTRACTS-DETAIL §7: freeway 5–9 px, street 2–4 px); classes: ${JSON.stringify(measured.find((p) => p.id === "highway")?.classes)}`,
		).toBeGreaterThan(street + 8);
		expect(
			street,
			`street road pixels (${street}) must clearly exceed lane (${lane}) at zoom 15 — detail-minor vs detail-lane (lane 1–1.5 px); classes: ${JSON.stringify(measured.find((p) => p.id === "street")?.classes)}`,
		).toBeGreaterThan(lane + 8);
		expect(errors, "no console error at detail zoom").toEqual([]);
	});

	test("stops, taxi rank, small park and landmark render at zoom 15/16 in the fixture area", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"pixel gates — desktop only (see file header)",
		);
		test.setTimeout(120_000);
		const errors = watchConsole(page);
		const base = await centreCamera(
			page,
			PLACES.cbd.centreId,
			PLACES.cbd.point,
		);
		await stepZoom(page, 3); // zoom 15
		const z15 = afterSteps(base, 3);
		const pois = cbdPoiSamples();
		const park = cbdParkSample();
		expect(pois.station, "fixture station").not.toBeNull();
		expect(pois.tramStop, "fixture tram stop").not.toBeNull();
		expect(pois.taxi, "fixture taxi rank").not.toBeNull();
		expect(pois.landmark, "fixture landmark").not.toBeNull();
		expect(park, "fixture small park").not.toBeNull();

		const z15Samples = await sampleAt(page, [
			{
				id: "station-dot",
				x: z15.project([pois.station.point[0], pois.station.point[1]]).x,
				y: z15.project([pois.station.point[0], pois.station.point[1]]).y,
				r: 6,
			},
			{
				id: "tram-stop",
				x: z15.project([pois.tramStop.point[0], pois.tramStop.point[1]]).x,
				y: z15.project([pois.tramStop.point[0], pois.tramStop.point[1]]).y,
				r: 6,
			},
			{
				id: "park",
				x: z15.project(park.lngLat).x,
				y: z15.project(park.lngLat).y,
				r: 10,
			},
		]);
		const by15 = new Map(z15Samples.map((p) => [p.id, p.classes]));
		expect(
			by15.get("station-dot")?.dark ?? 0,
			`the station dot draws at zoom 15 at ${pois.station.name} — detail-stop-station (§2: station dot from 14.6); classes: ${JSON.stringify(by15.get("station-dot"))}`,
		).toBeGreaterThanOrEqual(4);
		expect(
			by15.get("tram-stop")?.tramGreen ?? 0,
			`a tram-stop dot draws at zoom 15 — detail-stop-tram (§2: from 15.0); classes: ${JSON.stringify(by15.get("tram-stop"))}`,
		).toBeGreaterThanOrEqual(3);
		expect(
			by15.get("park")?.parkGreen ?? 0,
			`a small park draws at zoom 15 — detail-park (§5: parks from 14.0); classes: ${JSON.stringify(by15.get("park"))}`,
		).toBeGreaterThanOrEqual(20);

		await stepZoom(page, 1); // zoom 16 overzoom
		const z16 = afterSteps(base, 4);
		// the taxi rank draws from zoom 15.6 (§2) — sampled at 16, its contract
		// zoom, beside the bus-stop dot (16.0)
		const [busStop, taxiRank] = await sampleAt(page, [
			{
				id: "bus-stop",
				x: z16.project([pois.busStop.point[0], pois.busStop.point[1]]).x,
				y: z16.project([pois.busStop.point[0], pois.busStop.point[1]]).y,
				r: 6,
			},
			{
				id: "taxi",
				x: z16.project([pois.taxi.point[0], pois.taxi.point[1]]).x,
				y: z16.project([pois.taxi.point[0], pois.taxi.point[1]]).y,
				r: 6,
			},
		]);
		expect(
			busStop.classes.busOrange ?? 0,
			`a bus-stop dot draws at zoom 16 — detail-stop-bus (§2: from 16.0); classes: ${JSON.stringify(busStop.classes)}`,
		).toBeGreaterThanOrEqual(3);
		expect(
			taxiRank.classes.taxiYellow ?? 0,
			`a taxi rank draws at zoom 16 at ${pois.taxi.name} — detail-taxi (§2: from 15.6); classes: ${JSON.stringify(taxiRank.classes)}`,
		).toBeGreaterThanOrEqual(3);
		expect(errors, "no console error at the detail zooms").toEqual([]);
	});
});

test.describe("shopping pins (green since B's PR #78; binds every merge)", () => {
	test("owner-named pins render within 300 m of their shopping.json coordinates", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"pixel gates — desktop only (see file header)",
		);
		test.setTimeout(120_000);
		const errors = watchConsole(page);
		const pins = shoppingPins();
		expect(pins.costco, "fixture Costco branch").not.toBeNull();
		expect(pins.footscrayMarket, "the pinned Footscray Market").not.toBeNull();

		// Costco Ringwood: the fly-to-centre camera, zoomed to 15
		const base = await centreCamera(
			page,
			PLACES.ringwood.centreId,
			PLACES.ringwood.point,
		);
		await stepZoom(page, 3);
		const camera = afterSteps(base, 3);
		expect(camera.zoom).toBe(15);
		const costcoAt = camera.project([pins.costco.lng, pins.costco.lat]);
		const [costco, costcoOff] = await sampleAt(page, [
			{ id: "costco", x: costcoAt.x, y: costcoAt.y, r: 7 },
			{ id: "costco-off", x: costcoAt.x + 40, y: costcoAt.y + 40, r: 7 },
		]);
		const inkOf = (sample: typeof costco) =>
			Object.entries(sample.classes).filter(
				([cls, n]) =>
					!["land", "roadWhite", "roadGrey", "other"].includes(cls) &&
					(n ?? 0) > 2,
			).length;
		expect(
			inkOf(costco) > 0 || (costco.classes.roadWhite ?? 0) > 6,
			`a Costco pin renders within 300 m of [${pins.costco.lng}, ${pins.costco.lat}] at zoom 15 — detail-shopping-dot, owner-named #7a3ea1 or the chain logo sprite (§2/§9: owner-named from 14.6); classes: ${JSON.stringify(costco.classes)} (offset control: ${JSON.stringify(costcoOff.classes)})`,
		).toBe(true);

		// the pinned Footscray Market on the Footscray fixture tiles
		const fsBase = await centreCamera(
			page,
			PLACES.footscray.centreId,
			PLACES.footscray.point,
		);
		await stepZoom(page, 3);
		const fsCamera = afterSteps(fsBase, 3);
		const marketAt = fsCamera.project([
			pins.footscrayMarket.lng,
			pins.footscrayMarket.lat,
		]);
		const [market] = await sampleAt(page, [
			{ id: "market", x: marketAt.x, y: marketAt.y, r: 7 },
		]);
		expect(
			inkOf(market) > 0,
			`the pinned Footscray Market pin renders at its shopping.json coordinate — detail-shopping-dot (owner-named, from 14.6); classes: ${JSON.stringify(market.classes)}`,
		).toBe(true);
		expect(errors, "no console error at the shopping zooms").toEqual([]);
	});

	test("a fruit and vegetable shop and a supermarket dot render at zoom 16", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"pixel gates — desktop only (see file header)",
		);
		test.setTimeout(90_000);
		const errors = watchConsole(page);
		const pins = shoppingPins();
		expect(
			pins.greengrocer,
			"a fixture greengrocer in the Footscray z16 view",
		).not.toBeNull();
		expect(
			pins.supermarket,
			"a fixture independent supermarket in the Footscray z16 view",
		).not.toBeNull();
		// the samples are Footscray stores — the CBD zoom-16 view holds no
		// greengrocer (the nearest sits 1.2 km north of the Hoddle Grid centre,
		// outside the ±375 m latitude span)
		const base = await centreCamera(
			page,
			PLACES.footscray.centreId,
			PLACES.footscray.point,
		);
		await stepZoom(page, 4); // MapLibre zoom 16
		const camera = afterSteps(base, 4);
		expect(camera.zoom).toBe(16);
		const [green, market] = await sampleAt(page, [
			{
				id: "greengrocer",
				x: camera.project([pins.greengrocer.lng, pins.greengrocer.lat]).x,
				y: camera.project([pins.greengrocer.lng, pins.greengrocer.lat]).y,
				r: 6,
			},
			{
				id: "supermarket",
				x: camera.project([pins.supermarket.lng, pins.supermarket.lat]).x,
				y: camera.project([pins.supermarket.lng, pins.supermarket.lat]).y,
				r: 6,
			},
		]);
		const inkOf = (sample: typeof green) =>
			Object.entries(sample.classes).filter(
				([cls, n]) =>
					!["land", "roadWhite", "roadGrey", "other"].includes(cls) &&
					(n ?? 0) > 2,
			).length;
		expect(
			inkOf(green) > 0,
			`a fruit and vegetable shop renders at zoom 16 — detail-shopping-dot (§2: from 15.0); classes: ${JSON.stringify(green.classes)}`,
		).toBe(true);
		expect(
			inkOf(market) > 0,
			`a supermarket dot renders at zoom 16 — plain class dot (§2: from 15.6); classes: ${JSON.stringify(market.classes)}`,
		).toBe(true);
		expect(errors, "no console error at zoom 16").toEqual([]);
	});
});

test.describe("newcomer pins (Round 4 enrichment layer — the curated directory; binds every merge)", () => {
	test("the curated Iranian and government pins render at their newcomer.json coordinates", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"pixel gates — desktop only (see file header)",
		);
		test.setTimeout(120_000);
		const errors = watchConsole(page);
		const pins = newcomerPins();
		expect(
			pins.iranian,
			"the index's Iranian pin nearest Box Hill",
		).not.toBeNull();
		expect(
			pins.government,
			"the Medicare service centre at the CBD",
		).not.toBeNull();

		// the Iranian pin (Box Hill North's Station Street strip), centred
		// through the Box Hill camera at zoom 15 — the pin draws from 14.6,
		// its name from 15.0
		const base = await centreCamera(
			page,
			PLACES.boxHill.centreId,
			PLACES.boxHill.point,
			[pins.iranian.lng, pins.iranian.lat],
		);
		await stepZoom(page, 3);
		const camera = afterSteps(base, 3);
		expect(camera.zoom).toBe(15);
		const at = camera.project([pins.iranian.lng, pins.iranian.lat]);
		const [iranian, iranianOff] = await sampleAt(page, [
			{ id: "iranian", x: at.x, y: at.y, r: 7 },
			{ id: "iranian-off", x: at.x + 40, y: at.y + 40, r: 7 },
		]);
		// a 2 px-radius dot at a pixel corner leaves a pixel or two of pure
		// saffron (measured in CI: exactly 1, deterministic) — presence plus
		// the offset control discriminates, not a core-area count
		expect(
			(iranian.classes.newcomerIranian ?? 0) >= 1,
			`the curated Iranian pin renders at its newcomer.json coordinate — detail-newcomer-dot, saffron #c79127 with the white ring (from 14.6); classes: ${JSON.stringify(iranian.classes)} (offset control: ${JSON.stringify(iranianOff.classes)})`,
		).toBe(true);
		expect(
			(iranian.classes.newcomerIranian ?? 0) >
				(iranianOff.classes.newcomerIranian ?? 0),
			"the saffron ink sits at the pin, not at the offset control",
		).toBe(true);

		// the government pin at the CBD (Medicare Service Centre Melbourne,
		// 219 m from the melbourne-central-city point), the same treatment
		const cbdBase = await centreCamera(
			page,
			PLACES.cbd.centreId,
			PLACES.cbd.point,
			[pins.government.lng, pins.government.lat],
		);
		await stepZoom(page, 3);
		const cbdCamera = afterSteps(cbdBase, 3);
		expect(cbdCamera.zoom).toBe(15);
		const govAt = cbdCamera.project([pins.government.lng, pins.government.lat]);
		const [government, governmentOff] = await sampleAt(page, [
			{ id: "government", x: govAt.x, y: govAt.y, r: 7 },
			{ id: "government-off", x: govAt.x + 40, y: govAt.y + 40, r: 7 },
		]);
		expect(
			(government.classes.newcomerGovernment ?? 0) >= 1,
			`the curated government pin renders at its newcomer.json coordinate — detail-newcomer-dot, navy #1d2f4e (from 14.6); classes: ${JSON.stringify(government.classes)} (offset control: ${JSON.stringify(governmentOff.classes)})`,
		).toBe(true);
		expect(
			(government.classes.newcomerGovernment ?? 0) >
				(governmentOff.classes.newcomerGovernment ?? 0),
			"the navy ink sits at the pin, not at the offset control",
		).toBe(true);
		expect(errors, "no console error at the newcomer zooms").toEqual([]);
	});
});

test.describe("everyday services (Round 4, the REQUEST-1 port; binds every merge)", () => {
	test("a medical centre renders as its service dot at its services.json coordinate", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"pixel gates — desktop only (see file header)",
		);
		test.setTimeout(120_000);
		const errors = watchConsole(page);
		const place = servicePlace();
		expect(place, "the index's medical centre nearest the CBD").not.toBeNull();

		// the services index serves from the built tree (the fixture maps
		// only the tiles, shopping and the sprite), the dot draws from
		// zoom 15.0 and the name from 15.6 — sampled at 16, clear of the
		// minzoom fade edge. The supermarket gate's own zoom-16 pattern:
		// no drag (a drag's small imprecision amplifies ×16 across four
		// zoom steps), the sample point projected through the landing model
		const base = await centreCamera(
			page,
			PLACES.cbd.centreId,
			PLACES.cbd.point,
		);
		await stepZoom(page, 4);
		const camera = afterSteps(base, 4);
		expect(camera.zoom).toBe(16);
		const at = camera.project([place.lng, place.lat]);
		const [medical, medicalOff] = await sampleAt(page, [
			{ id: "medical", x: at.x, y: at.y, r: 7 },
			{ id: "medical-off", x: at.x + 40, y: at.y + 40, r: 7 },
		]);
		// a 2 px-radius dot with its white stroke leaves a pixel or two of
		// pure medical blue — presence plus the offset control, never a
		// core-area count (the newcomer pins' own lesson)
		expect(
			(medical.classes.serviceMedical ?? 0) >= 1,
			`the medical centre renders at its services.json coordinate — detail-services-dot, blue #3d6b8f (from 15.0); classes: ${JSON.stringify(medical.classes)} (offset control: ${JSON.stringify(medicalOff.classes)})`,
		).toBe(true);
		expect(
			(medical.classes.serviceMedical ?? 0) >
				(medicalOff.classes.serviceMedical ?? 0),
			"the medical blue sits at the service dot, not at the offset control",
		).toBe(true);
		expect(errors, "no console error at the services zoom").toEqual([]);
	});
});

test.describe("overlay control (C's control in #69, B's rendering in #78 — green; binds every merge)", () => {
	test("every overlay group hides when unticked, the others stay drawn, and the choice persists", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"the toggle probe samples canvas pixels at projected points — desktop only (see file header)",
		);
		test.setTimeout(120_000);
		const errors = watchConsole(page);
		const base = await centreCamera(
			page,
			PLACES.cbd.centreId,
			PLACES.cbd.point,
		);
		await stepZoom(page, 3); // zoom 15 in the fixture area
		const camera = afterSteps(base, 3);
		const park = cbdParkSample();
		const streetSample = cbdRoadSamples().street;
		expect(park, "fixture park for the toggle probe").not.toBeNull();
		expect(streetSample, "fixture street for the toggle probe").not.toBeNull();
		const parkAt = camera.project(park.lngLat);
		const streetAt = camera.project(streetSample.lngLat);

		const rows: Record<string, string> = {
			streets: "Streets & roads",
			transit: "Public transport",
			bus: "Bus routes",
			shopping: "Affordable shopping",
			landmarks: "Landmarks",
			parks: "Parks",
			taxi: "Taxi ranks",
		};
		// Agent C's control is a disclosure that defaults collapsed on the
		// compact panel (every window ≤ 880 px tall, which includes 1280×800):
		// open it before the rows, as a user must (CONTRACTS-DETAIL §9 rows are
		// still all required, real and labelled).
		await expandLayerControl(page);
		for (const [id, label] of Object.entries(rows)) {
			const checkbox = page.getByRole("checkbox", { name: label });
			await expect(
				checkbox,
				`the "${label}" overlay row exists as a real labelled checkbox (group ${id}, CONTRACTS-DETAIL §9)`,
			).toHaveCount(1);
			await expect(checkbox).toBeVisible();
		}

		const before = await sampleAt(page, [
			{ id: "park", x: parkAt.x, y: parkAt.y, r: 10 },
			{ id: "street", x: streetAt.x, y: streetAt.y, r: 9 },
		]);
		const parkBefore =
			before.find((p) => p.id === "park")?.classes.parkGreen ?? 0;
		const streetBefore =
			(before.find((p) => p.id === "street")?.classes.roadWhite ?? 0) +
			(before.find((p) => p.id === "street")?.classes.roadGrey ?? 0);
		expect(
			parkBefore,
			"the park is drawn before the toggle (precondition — detail-park layer)",
		).toBeGreaterThan(20);
		expect(
			streetBefore,
			"streets are drawn before the toggle (precondition — detail-minor layer)",
		).toBeGreaterThan(10);

		await page.getByRole("checkbox", { name: rows.parks }).uncheck();
		await page.waitForTimeout(600);
		const after = await sampleAt(page, [
			{ id: "park", x: parkAt.x, y: parkAt.y, r: 10 },
		]);
		expect(
			after[0].classes.parkGreen ?? 0,
			"the park fill disappears when the Parks row is unticked (CONTRACTS-DETAIL §9: visibility from the overlays store)",
		).toBeLessThan(parkBefore / 2);

		await page.reload();
		await waitForMap(page);
		const stored = await page.evaluate(() =>
			localStorage.getItem("urbanica.overlays.v1"),
		);
		expect(
			stored,
			"the overlay choice persists under localStorage key urbanica.overlays.v1 (CONTRACTS-DETAIL §9)",
		).toContain('"parks":false');
		await expandLayerControl(page); // the disclosure re-collapses on reload
		await page.getByRole("checkbox", { name: rows.parks }).check(); // restore the default
		expect(errors, "no console error while toggling").toEqual([]);
	});

	test("bus routes draw only while the bus sub-toggle is on", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"pixel gates — desktop only (see file header)",
		);
		test.setTimeout(120_000);
		const errors = watchConsole(page);
		const base = await centreCamera(
			page,
			PLACES.cbd.centreId,
			PLACES.cbd.point,
		);
		await stepZoom(page, 3); // zoom 15 ≥ 14.5: bus routes eligible while the switch is on
		const camera = afterSteps(base, 3);
		await expandLayerControl(page); // the disclosure defaults collapsed at 1280×800
		const bus = page.getByRole("checkbox", { name: "Bus routes" });
		await expect(
			bus,
			"the bus sub-toggle row exists inside Public transport (CONTRACTS-DETAIL §9)",
		).toHaveCount(1);
		const sample = busLineSample();
		expect(sample, "a fixture bus route vertex near the CBD").not.toBeNull();
		const at = camera.project(sample.lngLat);
		await bus.check();
		await page.waitForTimeout(800);
		const on = await sampleAt(page, [{ id: "bus", x: at.x, y: at.y, r: 8 }]);
		await bus.uncheck();
		await page.waitForTimeout(800);
		const off = await sampleAt(page, [{ id: "bus", x: at.x, y: at.y, r: 8 }]);
		expect(
			(on[0].classes.busOrange ?? 0) - (off[0].classes.busOrange ?? 0),
			`bus-route pixels appear with the switch on and disappear with it off (spec §7.2; route ${sample.route}); on: ${JSON.stringify(on[0].classes)}, off: ${JSON.stringify(off[0].classes)}`,
		).toBeGreaterThan(0);
		expect(errors).toEqual([]);
	});
});

test.describe("coast and the six places (green now; binds every merge)", () => {
	test("a screen over the bay draws nothing from the detail source and logs no error", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "chromium-desktop",
			"pixel gates — desktop only (see file header)",
		);
		test.setTimeout(120_000);
		const errors = watchConsole(page);
		// the zero-byte coastal tile of the fixture (15/29580/20120) sits over
		// the bay; reach the coast through the public search path
		const input = page.getByTestId("search-box").locator("input");
		await page.goto("/");
		await waitForMap(page);
		await input.click();
		await input.fill("middle-park");
		await page.keyboard.press("Enter");
		await page.waitForTimeout(5000);
		await stepZoom(page, 2); // into the detail band over the coast
		await page.waitForTimeout(800);
		const size = await page.evaluate(() => {
			const c = document.querySelector(".maplibregl-canvas");
			return { width: c?.clientWidth ?? 0, height: c?.clientHeight ?? 0 };
		});
		const [bay] = await sampleAt(page, [
			{ id: "bay", x: size.width / 2, y: size.height / 2, r: 30 },
		]);
		expect(
			(bay.classes.waterBlue ?? 0) +
				(bay.classes.land ?? 0) +
				(bay.classes.other ?? 0),
			`the bay screen shows water or land, never detail geometry; classes: ${JSON.stringify(bay.classes)}`,
		).toBeGreaterThan(0);
		// every DETAIL-GEOMETRY class the classifier knows, not only the white
		// roads: the coast failure demonstration showed a doctored coastal tile
		// whose visible content at the sample was grey casings only (roadGrey
		// 281, roadWhite 0) slipping past a road-only check. The base map over
		// the open bay is pure water (measured waterBlue 3600 of 3600, zero
		// geometry ink), so anything from the detail set — roads, casings,
		// rails, parks, pins, dots — trips the gate. Native text (dark) and the
		// base-map classes stay out of the strict side.
		const detailInk = [
			"roadWhite",
			"roadGrey",
			"trainBlue",
			"vlinePurple",
			"tramGreen",
			"busOrange",
			"parkGreen",
			"taxiYellow",
			"shoppingOwner",
			"shoppingOther",
			"shoppingLogo",
		]
			.map((cls) => bay.classes[cls] ?? 0)
			.reduce((a, b) => a + b, 0);
		expect(
			detailInk,
			"no detail geometry over the open bay — roads, casings, rails, parks, stops, pins (spec §7 coast gate; a missing or empty coastal tile draws nothing)",
		).toBeLessThan(5);
		expect(
			errors,
			"no console error on the coastal screen (spec §7.7)",
		).toEqual([]);
	});

	test("no console error at the six test places", async ({ page }) => {
		test.setTimeout(180_000);
		const errors = watchConsole(page);
		// The six test places — Ringwood is the sixth (owner decision D12):
		// the CBD and Footscray hold committed fixture tiles; Box Hill,
		// Frankston, St Kilda and Ringwood sit outside the fixture and so
		// exercise the missing-tile fail-closed path the same gate requires
		// (a missing tile never draws and never logs an error — spec §7.7).
		const places: { name: string; centreId: string | null; query?: string }[] =
			[
				{ name: "CBD", centreId: PLACES.cbd.centreId },
				{ name: "Footscray", centreId: PLACES.footscray.centreId },
				{ name: "Box Hill", centreId: PLACES.boxHill.centreId },
				{ name: "Frankston", centreId: PLACES.frankston.centreId },
				{ name: "St Kilda", centreId: null, query: "st-kilda" },
				{ name: "Ringwood", centreId: PLACES.ringwood.centreId },
			];
		for (const place of places) {
			await page.goto("/");
			await waitForMap(page);
			await expect
				.poll(
					() =>
						page.evaluate(
							() =>
								document.querySelectorAll(".centre-marker[data-centre-id]")
									.length,
						),
					{ timeout: 30_000 },
				)
				.toBeGreaterThan(0);
			if (place.centreId) {
				await page.evaluate(
					(id) =>
						window.dispatchEvent(
							new CustomEvent("urbanica:fly-to-centre", {
								detail: { centreId: id },
							}),
						),
					place.centreId,
				);
			} else {
				const input = page.getByTestId("search-box").locator("input");
				await input.click();
				await input.fill(place.query ?? "");
				await page.keyboard.press("Enter");
			}
			await page.waitForTimeout(3000);
			await stepZoom(page, 2); // into the detail band
			await page.waitForTimeout(800);
			expect(
				errors,
				`no console error at ${place.name} (spec §7.7: no console errors at the six test places; a missing tile never draws and never logs an error)`,
			).toEqual([]);
		}
	});
});

/**
 * Retired with B's PR #78: tests/e2e/stations.e2e.ts gated the DOM
 * station labels (`.station-label`, the nine CBD stations of
 * public/data/stations.geojson). The native `transit-station-label` layer
 * replaced them (verified before retiring: the stations gate ran red on
 * this tree with zero `.station-label` elements in the DOM, and
 * src/layers/stations/ no longer exists — the style carries the native
 * layer). The label itself stays gated here: the zoom-12 network-view
 * test above requires a station's label ink near the projected station
 * point at the network view's zoom.
 */
