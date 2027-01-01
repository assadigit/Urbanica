/**
 * Canvas sampling of the Playwright gates: rectangular pixel patches of
 * the viewport, screenshotted with the DOM overlays hidden (so the
 * sample is what MapLibre painted, not a label over it), decoded as PNG
 * in the page and summarised per patch — plus the waits built on it
 * (a painted canvas, landed scenery).
 *
 * Split from tests/e2e/helpers.ts (the A6 helpers reorganisation, PR 1);
 * helpers.ts stays the barrel every spec imports, so no spec changes.
 */
import { expect, type Page } from "@playwright/test";
import { samplePatches, setCanvasOnly } from "../../../scripts/e2e/lib/dom.mjs";
import { browserOf, fitProjection } from "./projection";

/** A rectangular pixel patch of the viewport, in CSS px (inclusive edges). */
export type Patch = {
	id: string;
	x1: number;
	y1: number;
	x2: number;
	y2: number;
};

/** A square patch of ±radius CSS px around a projected point. */
export const around = (
	id: string,
	centre: { x: number; y: number },
	radius: number,
): Patch => ({
	id,
	x1: Math.floor(centre.x - radius),
	y1: Math.floor(centre.y - radius),
	x2: Math.ceil(centre.x + radius),
	y2: Math.ceil(centre.y + radius),
});

export type PatchStats = {
	id: string;
	/** device-px box: x, y, width, height */
	box: [number, number, number, number];
	/** per-channel median RGB */
	median: [number, number, number];
	classes: {
		white: number;
		dark: number;
		blue: number;
		green: number;
		other: number;
	};
	top: { colour: string; count: number }[];
};

/**
 * Screenshots the current view with the DOM overlays hidden (so the
 * sample is what MapLibre painted, not a label over it), decodes the PNG
 * in the page and summarises the patches. Overlays are restored after
 * the capture. Returns the PNG too, for evidence.
 */
export const sampleCanvas = async (
	page: Page,
	patches: Patch[],
): Promise<{
	png: Buffer;
	image: [number, number];
	scale: [number, number];
	patches: PatchStats[];
}> => {
	const hidden = await page.evaluate(setCanvasOnly, true);
	expect(
		hidden,
		"overlay roots hidden for the canvas-only capture",
	).toBeGreaterThan(0);
	try {
		await page.waitForTimeout(150); // one compositor frame with the overlays hidden
		const png = await page.screenshot({ type: "png" });
		const result = await page.evaluate(samplePatches, {
			b64: png.toString("base64"),
			patches,
		});
		return {
			png,
			image: result.image,
			scale: result.scale,
			patches: result.patches,
		};
	} finally {
		await page.evaluate(setCanvasOnly, false);
	}
};

export const hexOf = (rgb: number[]) =>
	`#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;

const whiteShare = (patch: PatchStats) => {
	const total = Object.values(patch.classes).reduce((a, b) => a + b, 0);
	return total === 0 ? 1 : patch.classes.white / total;
};

/**
 * Waits until MapLibre has PAINTED the canvas — not merely created it.
 * `mapReady` only proves the canvas element exists with a size; on a
 * software-GL engine (WebKit on the CI runners) the first frames can
 * arrive seconds after the DOM overlays are placed, and a sample taken
 * then reads pure white (PR #48: Royal Park's window was 672 white px on
 * WebKit desktop and phone while every label was already on screen).
 *
 * Polls a patch every 250 ms until fewer than half of its pixels are
 * pure white: either a geographic point projected through the current
 * view (the markers must be on screen for the fit) or a fixed patch.
 * After `timeout` it FAILS, naming the engine and the sampled colour —
 * a blank canvas is never skipped silently, so a runner on which an
 * engine never paints the overview is seen, not hidden.
 *
 * @returns the last patch statistics
 */
export const waitForPaintedCanvas = async (
	page: Page,
	options: {
		point?: [number, number];
		patch?: Patch;
		label: string;
		timeout?: number;
	},
): Promise<PatchStats> => {
	const timeout = options.timeout ?? 30_000;
	let patch: Patch;
	if (options.point) {
		const centre = (await fitProjection(page)).project(options.point);
		patch = around("paint-probe", centre, 4);
	} else if (options.patch) {
		patch = options.patch;
	} else {
		throw new Error("waitForPaintedCanvas needs a point or a patch");
	}
	const deadline = Date.now() + timeout;
	let last: PatchStats | null = null;
	while (Date.now() < deadline) {
		last = (await sampleCanvas(page, [patch])).patches[0];
		if (whiteShare(last) < 0.5) return last;
		await page.waitForTimeout(250);
	}
	throw new Error(
		`${browserOf(page)}: the canvas is still blank at ${options.label} (patch ${patch.x1},${patch.y1}–${patch.x2},${patch.y2} CSS px) after ${timeout / 1000} s — sampled median ${last ? hexOf(last.median) : "n/a"}, ${last ? `${Math.round(whiteShare(last) * 100)} % white` : "no sample"}; the DOM overlays render but the map has not painted`,
	);
};

/**
 * Waits until the scenery has landed at the overview: the bay sample
 * (Port Phillip Bay, [144.95, −38.30]) is blue. The scenery streams in
 * after the opening hierarchy (phase 3), so a painted land tone does not
 * imply painted water. Fails after `timeout`, naming the engine and the
 * sampled colour.
 */
export const waitForScenery = async (
	page: Page,
	timeout = 30_000,
): Promise<PatchStats> => {
	const centre = (await fitProjection(page)).project([144.95, -38.3]);
	const patch = around("bay", centre, 4);
	const deadline = Date.now() + timeout;
	let last: PatchStats | null = null;
	const isBlue = ([r, g, b]: number[]) => b > r + 10 && b >= g;
	while (Date.now() < deadline) {
		last = (await sampleCanvas(page, [patch])).patches[0];
		if (isBlue(last.median)) return last;
		await page.waitForTimeout(250);
	}
	throw new Error(
		`${browserOf(page)}: Port Phillip Bay at [144.95, −38.30] is still not blue after ${timeout / 1000} s — sampled median ${last ? hexOf(last.median) : "n/a"} (${last ? `${Math.round(whiteShare(last) * 100)} % white` : "no sample"}); the scenery (water, parks, regional context) has not painted`,
	);
};
