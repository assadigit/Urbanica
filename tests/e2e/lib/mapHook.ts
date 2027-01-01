/**
 * Reads through the map-detail round's contract test hook
 * `window.__urbanicaMap` (orchestrator/CONTRACTS-DETAIL.md §6.1) — still
 * never through src/map imports. The message every helper gives when the
 * hook is missing is the contract reference, so a build without the hook
 * is seen, not silently skipped (except where the gate itself chooses to
 * skip through `skipWithoutMapHook`).
 *
 * Split from tests/e2e/helpers.ts (the A6 helpers reorganisation, PR 1);
 * helpers.ts stays the barrel every spec imports, so no spec changes.
 */
import { expect, test, type Page } from "@playwright/test";
import {
	detailSources,
	hasMapHook,
	layerRanges,
	layersForSource,
	layersForSourceLayer,
	lineWidths,
	mapViewInPage,
	projectPoint,
	renderedFeatures,
	tileBox,
} from "../../../scripts/e2e/lib/dom.mjs";
import { metresPerPixel, type Tile } from "./tiles";

/** The message every detail helper gives when the contract's test hook is missing. */
export const MAP_HOOK_MISSING =
	"window.__urbanicaMap is not on the page — Agent B's test hook (CONTRACTS-DETAIL §6.1) is not in this build";

export class MapHookMissingError extends Error {
	constructor() {
		super(MAP_HOOK_MISSING);
		this.name = "MapHookMissingError";
	}
}

/** Skips the running test with the contract reference when the hook is not on the page. */
export const skipWithoutMapHook = async (page: Page) => {
	test.skip(!(await page.evaluate(hasMapHook)), MAP_HOOK_MISSING);
};

export type View = { lng: number; lat: number; zoom: number };
export type Landed = {
	zoom: number;
	lng: number;
	lat: number;
	idle: boolean;
	moving: boolean;
};

/**
 * Moves the camera through the hook (a jump, no flight) and waits for
 * MapLibre's `idle`. Fails when the map did not land on the view — the
 * zoom within 1e-6 and the centre within 1 m — so a `zoomSnap` or a
 * `maxZoom` below the request shows here, not as a wrong gate. Sources a
 * lane loads lazily after the move (the line files) can land later: wait
 * for what the test expects with a poll.
 */
export const setView = async (page: Page, view: View): Promise<Landed> => {
	const landed = await page.evaluate(mapViewInPage, view);
	if (landed === null) throw new MapHookMissingError();
	expect(landed.zoom, `the camera landed on zoom ${view.zoom}`).toBeCloseTo(
		view.zoom,
		6,
	);
	const dy = (landed.lat - view.lat) * 111_320;
	const dx =
		(landed.lng - view.lng) * 111_320 * Math.cos((view.lat * Math.PI) / 180);
	expect(
		Math.hypot(dx, dy),
		"the camera landed on the requested centre (m)",
	).toBeLessThan(1);
	return landed;
};

export type RenderedQuery = {
	source?: string;
	sourceLayer?: string;
	kind?: string;
	layers?: string[];
	box?: number[];
};
export type RenderedFeature = {
	layer: string;
	layerType: string;
	source: string;
	sourceLayer: string | null;
	properties: Record<string, unknown>;
};

/** What the map has painted, narrowed to a source, a source layer, a kind, layers and a screen box (CSS px [x1, y1, x2, y2]). */
export const rendered = async (
	page: Page,
	input: RenderedQuery,
): Promise<RenderedFeature[]> => {
	const hits = await page.evaluate(renderedFeatures, input);
	if (hits === null) throw new MapHookMissingError();
	return hits as RenderedFeature[];
};

/** Waits until the hook's map renders at least `count` features matching `input`, returning them. */
export const waitForRendered = async (
	page: Page,
	input: RenderedQuery,
	count = 1,
	timeout = 15_000,
) => {
	await expect
		.poll(async () => (await rendered(page, input)).length, {
			timeout,
			message: `at least ${count} rendered feature(s) ${JSON.stringify(input)}`,
		})
		.toBeGreaterThanOrEqual(count);
	return rendered(page, input);
};

/**
 * A screen point (CSS px) where the map renders a feature matching
 * `input`: a square grid of point queries around the screen centre,
 * `step` px apart out to `radius`. Null when nothing matches — the view
 * shows none of it, or the layer is out of its zoom range.
 */
export const findRenderedPixel = async (
	page: Page,
	input: Omit<RenderedQuery, "box">,
	radius = 240,
	step = 16,
) => {
	const size = page.viewportSize() ?? { width: 1280, height: 800 };
	const cx = size.width / 2;
	const cy = size.height / 2;
	for (let ring = 0; ring <= radius; ring += step) {
		for (let dy = -ring; dy <= ring; dy += step) {
			for (let dx = -ring; dx <= ring; dx += step) {
				if (ring > 0 && Math.abs(dx) !== ring && Math.abs(dy) !== ring)
					continue; // the edge of the ring only
				const x = cx + dx;
				const y = cy + dy;
				if (
					(
						await rendered(page, {
							...input,
							box: [x - 1, y - 1, x + 1, y + 1],
						})
					).length > 0
				)
					return { x, y };
			}
		}
	}
	return null;
};

/** Whether the hook is on the page. */
export const mapHookPresent = (page: Page) => page.evaluate(hasMapHook);

/** The style's sources of the detail round, found by their data (the `urbanica-tiles://detail/` template, the line files). */
export const detailSourceIds = (page: Page) => page.evaluate(detailSources);

/** The style's line, fill, circle and symbol layer ids drawing a detail `source-layer`. */
export const layersOfSourceLayer = (page: Page, sourceLayer: string) =>
	page.evaluate(layersForSourceLayer, sourceLayer);

/** The style's layer ids by type drawing a source. */
export const layersOfSource = (page: Page, source: string) =>
	page.evaluate(layersForSource, source);

/** The zoom range and visibility the style declares for layers. */
export const rangesOf = (page: Page, layerIds: string[]) =>
	page.evaluate(layerRanges, layerIds);

/**
 * The line width (CSS px) each listed line layer paints at the current
 * zoom, as MapLibre itself evaluated `line-width` — a data-driven width
 * with a synthetic feature of `kind`. Returns the raw expression too.
 */
export const lineWidthsOf = async (
	page: Page,
	layers: string[],
	kind?: string,
): Promise<{ layer: string; width: number | null; expression: unknown }[]> => {
	const widths = await page.evaluate(lineWidths, { layers, kind });
	if (widths === null) throw new MapHookMissingError();
	return widths as {
		layer: string;
		width: number | null;
		expression: unknown;
	}[];
};

/** The screen point (CSS px) of a WGS84 coordinate in the current view, through the hook's projection. */
export const project = async (page: Page, lngLat: [number, number]) => {
	const point = await page.evaluate(projectPoint, lngLat);
	if (point === null) throw new MapHookMissingError();
	return point as { x: number; y: number };
};

/** The screen rectangle (CSS px [x1, y1, x2, y2]) a web-mercator tile covers in the current view. */
export const tileScreenBox = async (page: Page, tile: Tile) => {
	const box = await page.evaluate(tileBox, tile);
	if (box === null) throw new MapHookMissingError();
	return box as number[];
};

/** A square screen box of ±`metres` around a coordinate, through the hook's projection. */
export const boxAround = async (
	page: Page,
	lngLat: [number, number],
	metres: number,
	zoom: number,
) => {
	const centre = await project(page, lngLat);
	const half = metres / metresPerPixel(lngLat[1], zoom);
	return [centre.x - half, centre.y - half, centre.x + half, centre.y + half];
};
