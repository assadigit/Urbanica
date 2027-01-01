/**
 * Camera + sampling helpers for the map-detail gates (spec-map-detail.md
 * §7, orchestrator/CONTRACTS-DETAIL.md). Everything drives the app through
 * public interfaces only:
 *
 *  - camera: the cross-lane `urbanica:fly-to-centre` window event
 *    (orchestrator/CONTRACTS.md §6) lands a deterministic camera — the
 *    centre fitted into the interface-free area (selectionPadding:
 *    desktop {left 380, top 70}, phone {top 110, bottom 120}) at
 *    CENTRE_FLY_ZOOM, measured MapLibre zoom 12.0000 on both sizes (the
 *    fitted marker projection of tests/e2e/helpers.ts reports it as
 *    "13.0000" because its formula assumes 256-px worlds; MapLibre uses
 *    512-px — every zoom in this module is a MAPLIBRE zoom unless a name
 *    says helperZoom).
 *  - projection: analytic Web Mercator anchored at the landing (the centre
 *    point projects at the free-area centre at zoom 12), COMPOSED across
 *    the zoom buttons — MapLibre zoomIn/zoomOut ease exactly ±1 zoom
 *    around the canvas centre, so screenᵢ₊₁(p) = centre +
 *    (screenᵢ(p) − centre)·2^Δ. The analytic camera is validated against
 *    the marker fit in detail.e2e.ts's camera test (≤ 2 CSS px).
 *  - pixels: canvas-only screenshots decoded in the page
 *    (scripts/e2e/lib/dom.mjs `sampleDetailPatches`), classified against
 *    the contract §7 colours.
 *
 * The camera model itself — the landing projection, the drag, the
 * fly-to dispatch and its 4,200 ms flight wait, the ±1-zoom composition,
 * the canvas size read — lives once in scripts/e2e/lib/camera.mjs
 * (the A6 helpers reorganisation, PR 1: the gates' harness and the
 * e2e scripts now share the one implementation, so the fixed flight
 * wait is fixed in one place in PR 2). This module keeps what is
 * gate-specific: the landing sequence that opens the page first, the
 * gates' own zoom-step timing, the layer-control expectations and the
 * pixel sampler.
 *
 * Road/stop/park/taxi/landmark/shop sample points are derived from the
 * committed fixture at import time (tests/lib/fixtureTiles.ts) — the gates
 * sample where the tiles really hold that geometry, never invented
 * coordinates. The selection lives in tests/e2e/lib/samples.ts (PR 1)
 * and is re-exported here, so no spec changes.
 */
import { expect, type Page } from "@playwright/test";
import {
	afterSteps,
	canvasSize,
	dragBy,
	flyToCentre as flyToCentreCamera,
	landingCamera,
	LANDING_ZOOM,
} from "../../scripts/e2e/lib/camera.mjs";
import {
	sampleDetailPatches,
	setCanvasOnlyDeep,
} from "../../scripts/e2e/lib/dom.mjs";
import { waitForMap } from "./helpers";

export { afterSteps, canvasSize };

/* ---------------------------- camera ---------------------------- */

export const PLACES = {
	cbd: {
		centreId: "melbourne-central-city",
		point: [144.9643, -37.81329] as [number, number],
	},
	footscray: {
		centreId: "footscray",
		point: [144.90286, -37.80277] as [number, number],
	},
	boxHill: {
		centreId: "box-hill",
		point: [145.12406, -37.82129] as [number, number],
	},
	frankston: {
		centreId: "frankston",
		point: [145.12307, -38.14449] as [number, number],
	},
	ringwood: {
		centreId: "ringwood",
		point: [145.22369, -37.81387] as [number, number],
	},
} as const;

/** MapLibre zoom of the fly-to-centre landing (measured 12.0000; CENTRE_FLY_ZOOM). */
export const CENTRE_LANDING_ZOOM = LANDING_ZOOM;

export type Composed = {
	/** MapLibre zoom (512-px world), not the helpers' 256-px "equivalent" zoom */
	zoom: number;
	project: (lngLat: [number, number]) => { x: number; y: number };
	canvas: { width: number; height: number };
};

/** Waits for the strategic-centres data, dispatches fly-to-centre, waits for the flight to settle. */
export const flyToCentre = async (page: Page, centreId: string) => {
	await page.goto("/");
	await waitForMap(page);
	await expect
		.poll(
			() =>
				page.evaluate(
					() =>
						document.querySelectorAll(".centre-marker[data-centre-id]").length,
				),
			{
				timeout: 30_000,
				message:
					"strategic-centre data loaded (the fly-to events resolve centreIds against it)",
			},
		)
		.toBeGreaterThan(0);
	// the dispatch, the 4,200 ms flight wait and the settle loop are the
	// single implementation the e2e scripts share (scripts/e2e/lib/camera.mjs)
	await flyToCentreCamera(page, centreId);
};

/**
 * The centred camera of a fly-to-centre: the landing, then a real drag
 * that moves the target onto the CANVAS centre. The drag fixes the
 * Session-2 finding (the closing record's E item): the landing centres
 * the target at the FREE-area centre (desktop (830, 435)), so composing
 * the ±1-zoom button steps about the canvas centre — geometrically
 * correct, MapLibre eases around the map's own centre — pushed every
 * sampled point off-screen (×8 after three steps: the CBD point at
 * (830, 435) lands at (2160, 680)). With the target dragged onto the
 * canvas centre, the zoom steps keep it there and the fixture samples
 * around it stay on-screen — no `ZoomButtons zoomIn({around})` anchor
 * needed in the app (B's matching option in the closing record), and no
 * re-picking of samples. The model is the landing projection translated
 * by the drag vector.
 */
export const centreCamera = async (
	page: Page,
	centreId: string,
	point: [number, number],
	centreOn: [number, number] = point,
): Promise<Composed> => {
	await flyToCentre(page, centreId);
	const canvas = await canvasSize(page);
	const phone = (page.viewportSize()?.width ?? 1280) <= 480;
	// the landing model anchors on `point` (the centre's own coordinates —
	// what the fly-to actually puts at the free centre)
	const landing = landingCamera(point, canvas, phone) as Composed;
	// the drag then moves `centreOn` onto the canvas centre: the view is
	// centred wherever the gate needs its samples, not only on the centre
	const at = landing.project(centreOn);
	const canvasCentre = { x: canvas.width / 2, y: canvas.height / 2 };
	const dx = canvasCentre.x - at.x;
	const dy = canvasCentre.y - at.y;
	await dragBy(page, dx, dy);
	return {
		...landing,
		project: (lngLat: [number, number]) => {
			const p = landing.project(lngLat);
			return { x: p.x + dx, y: p.y + dy };
		},
	};
};

/**
 * Steps the camera with the zoom buttons (each click = exactly ±1 MapLibre zoom).
 *
 * Deliberately still the gates' own 500 ms-per-click wait, not the
 * scripts' 550 ms one in scripts/e2e/lib/camera.mjs: PR 1 is
 * reorganisation only — the two waits are unified when PR 2 replaces
 * them with condition waits, so this file keeps its measured timing
 * until then.
 */
export const stepZoom = async (page: Page, clicks: number) => {
	const name = clicks >= 0 ? "Zoom in" : "Zoom out";
	for (let i = 0; i < Math.abs(clicks); i++) {
		await page.getByRole("button", { name }).click();
		await page.waitForTimeout(500);
	}
	await page.waitForTimeout(400); // the last ease finishes
};

/**
 * Opens the map legend's disclosure (the floating map-legend is a real
 * <button aria-expanded> that defaults collapsed on the compact panel
 * — every window ≤ 880 px tall, which includes the 1280×800 desktop — and
 * on phones; its checkbox rows are in the DOM but `hidden`, so getByRole
 * excludes them). Public interface only: the map-legend testid and the
 * toggle's accessible name "Map key" (`scope.legendLabel`) — the same
 * selector main's suites use, so the merged wording cannot drift again
 * (the release merge briefly renamed this toggle "Map layers", which
 * broke main's socio-economic gate). Idempotent — a click only when
 * collapsed.
 */
export const expandLayerControl = async (page: Page) => {
	const legend = page.getByTestId("map-legend");
	const toggle = legend.getByRole("button", { name: /Map key/ });
	await expect(
		toggle,
		"the map legend exists (CONTRACTS-DETAIL §9, map-legend)",
	).toHaveCount(1);
	if ((await toggle.getAttribute("aria-expanded")) === "false") {
		await toggle.click();
	}
	await expect(toggle).toHaveAttribute("aria-expanded", "true");
	// the rows unhide with the disclosure body
	await expect(
		page.getByRole("checkbox", { name: "Streets & roads" }),
	).toBeVisible();
};

/* ---------------------------- pixels ---------------------------- */

export type PatchSample = {
	id: string;
	box: [number, number, number, number];
	median: [number, number, number];
	classes: Record<string, number>;
};

/** Canvas-only patch samples: DOM overlays hidden, screenshot decoded and classified in the page. */
export const sampleAt = async (
	page: Page,
	patches: { id: string; x: number; y: number; r: number }[],
) => {
	const hidden = await page.evaluate(setCanvasOnlyDeep, true);
	expect(
		hidden,
		"the shell and map overlays are hidden for the canvas-only capture",
	).toBeGreaterThan(0);
	try {
		await page.waitForTimeout(150);
		const png = await page.screenshot({ type: "png" });
		const result = await page.evaluate(sampleDetailPatches, {
			b64: png.toString("base64"),
			patches: patches.map((p) => ({
				id: p.id,
				x1: p.x - p.r,
				y1: p.y - p.r,
				x2: p.x + p.r,
				y2: p.y + p.r,
			})),
		});
		return result.patches as PatchSample[];
	} finally {
		await page.evaluate(setCanvasOnlyDeep, false);
	}
};

/** Collects console errors, excluding the known baseline 404 of the optional precincts file (CONTRACTS §4.3, fail-closed loader). */
export const watchConsole = (page: Page): string[] => {
	const errors: string[] = [];
	page.on("console", (message) => {
		if (message.type() !== "error") return;
		const text = message.text();
		// the optional central-precincts.geojson is absent by contract; the
		// browser logs its 404 though the app handles it fail-closed
		if (text.includes("404") && text.includes("Failed to load resource"))
			return;
		errors.push(text);
	});
	page.on("pageerror", (error) => errors.push(`page error: ${error.message}`));
	return errors;
};

/* ------- fixture-derived sample points: tests/e2e/lib/samples.ts ------- */

export type { RoadSample } from "./lib/samples";
export {
	busLineSample,
	cbdParkSample,
	cbdPoiSamples,
	cbdRoadSamples,
	clusteredRoadSamples,
	footscrayRoadSamples,
	newcomerPins,
	servicePlace,
	shoppingPins,
	trainLineSample,
} from "./lib/samples";
