/**
 * Map-name drag stability (owner report, 2026-12-31): while dragging,
 * names wiggled/glitched — council and centre names re-picked displaced
 * collision slots mid-pan (measured 103.6 px jump for "Yarra" on a
 * phone at the opening view, 70.6 px for a centre name at street zoom)
 * and names popped in and out as the candidate set changed. Placement
 * is now frozen during a constant-zoom pan: shown names only translate
 * with their anchors, and one settle pass at moveend re-decides.
 *
 * This gate drags at three zooms and asserts, for every visible name,
 * that its screen movement between samples equals the map's own
 * movement (wiggle ≈ 0) and that no name appears or disappears
 * mid-drag away from the viewport edges.
 */
import { expect, test, type Page } from "@playwright/test";
import {
	failOnPageError,
	mapHookPresent,
	setView,
	skipWithoutMapHook,
	waitForMap,
} from "./helpers";

test.beforeEach(async ({ page }) => {
	failOnPageError(page);
});

type Sample = {
	labels: { key: string; x: number; y: number }[];
	ref: { x: number; y: number };
	width: number;
	height: number;
	hovered: string | null;
	zoom: number;
};

const sample = (page: Page): Promise<Sample> =>
	page.evaluate(() => {
		const map = (
			window as typeof window & {
				__urbanicaMap?: {
					project: (ll: [number, number]) => { x: number; y: number };
				getZoom: () => number;
					getCanvas: () => HTMLCanvasElement;
				};
			}
		).__urbanicaMap;
		const canvas = map?.getCanvas().getBoundingClientRect();
		const ref = map ? map.project([144.972, -37.818]) : { x: 0, y: 0 };
		const selectors =
			".suburb-label,.lga-label,.centre-label,.park-label,.water-label,.precinct-label";
		const labels = [...document.querySelectorAll<HTMLElement>(selectors)]
			.filter((el) => el.style.display !== "none")
			.map((el) => {
				const box = el.getBoundingClientRect();
				return {
					key: `${el.className.split(" ")[0]}:${el.textContent?.trim()}`,
					x: box.left + box.width / 2 - (canvas?.left ?? 0),
					y: box.top + box.height / 2 - (canvas?.top ?? 0),
				};
			});
		return {
			labels,
			ref,
			width: canvas?.width ?? 0,
			height: canvas?.height ?? 0,
			hovered:
				document.querySelector(".suburb-label.is-hover")?.textContent?.trim() ??
				null,
			zoom: map?.getZoom() ?? 0,
		};
	});

async function dragAndMeasure(
	page: Page,
	name: string,
	shots: string | undefined,
	project: string,
) {
	await page.waitForTimeout(900);
	const start = await page.evaluate(() => {
		const canvas = document
			.querySelector(".maplibregl-canvas")
			?.getBoundingClientRect();
		if (!canvas) return null;
		for (const fx of [0.62, 0.5, 0.38, 0.74]) {
			for (const fy of [0.68, 0.55, 0.8, 0.42]) {
				const x = canvas.left + canvas.width * fx;
				const y = canvas.top + canvas.height * fy;
				if (
					document.elementFromPoint(x, y)?.classList.contains("maplibregl-canvas")
				)
					return { x, y };
			}
		}
		return null;
	});
	expect(start, "a bare-canvas drag start").not.toBeNull();
	if (!start) return;

	/* position the cursor first: hover settling there is pre-drag, not churn */
	await page.mouse.move(start.x, start.y);
	await page.waitForTimeout(250);
	const samples: Sample[] = [await sample(page)];
	expect(samples[0].labels.length, `${name}: names visible`).toBeGreaterThan(2);
	await page.mouse.down();
	/* drag towards the middle of the screen: a drag that leaves the
	   viewport ends in some browsers (Firefox phone), and the settle
	   pass after it legitimately re-decides placement */
	const viewport = page.viewportSize() ?? { width: 1280, height: 800 };
	const dx = start.x > viewport.width / 2 ? -22 : 22;
	const dy = start.y > viewport.height / 2 ? -9 : 9;
	for (let step = 1; step <= 10; step++) {
		await page.mouse.move(start.x + step * dx, start.y + step * dy, {
			steps: 2,
		});
		await page.waitForTimeout(70);
		samples.push(await sample(page));
		if (step === 5 && shots)
			await page.screenshot({ path: `${shots}/${name}-mid-drag-${project}.png` });
	}
	await page.mouse.up();
	await page.waitForTimeout(1_200);
	if (shots)
		await page.screenshot({ path: `${shots}/${name}-after-drag-${project}.png` });

	/* mid-drag samples only (the settle pass after release may legitimately
	   re-decide who shows at the resting camera) */
	let worst = 0;
	let worstKey = "";
	let churn = 0;
	const churnKeys: string[] = [];
	const hoveredSeen = new Set<string>();
	for (let i = 1; i < samples.length; i++) {
		const prev = new Map(samples[i - 1].labels.map((l) => [l.key, l]));
		const cur = new Map(samples[i].labels.map((l) => [l.key, l]));
		const refDx = samples[i].ref.x - samples[i - 1].ref.x;
		const refDy = samples[i].ref.y - samples[i - 1].ref.y;
		const interior = (l: { x: number; y: number }, s: Sample) =>
			l.x > 90 && l.x < s.width - 90 && l.y > 110 && l.y < s.height - 90;
		for (const [key, label] of cur) {
			const before = prev.get(key);
			if (!before) {
				if (interior(label, samples[i])) { churn++; churnKeys.push(`+${key}`); }
				continue;
			}
			const wiggle = Math.hypot(
				label.x - before.x - refDx,
				label.y - before.y - refDy,
			);
			if (wiggle > worst) {
				worst = wiggle;
				worstKey = key;
			}
		}
		for (const [key, label] of prev)
			if (!cur.has(key) && interior(label, samples[i - 1])) { churn++; churnKeys.push(`-${key}`); }
		if (samples[i].hovered) hoveredSeen.add(samples[i].hovered as string);
	}
	console.log(
		`label drag ${name}: worst wiggle ${worst.toFixed(1)}px (${worstKey}), churn ${churn} [${churnKeys.join(",")}] hovered [${[...hoveredSeen].join(",")}] zoom ${samples[0].zoom.toFixed(3)}..${samples[samples.length - 1].zoom.toFixed(3)}`,
	);
	expect(worst, `${name}: worst name wiggle mid-drag (${worstKey})`).toBeLessThanOrEqual(2);
	expect(churn, `${name}: names appearing/disappearing mid-drag`).toBe(0);
	/* hover must not chase the cursor across suburbs mid-drag */
	expect(hoveredSeen.size, `${name}: hovered names mid-drag`).toBeLessThanOrEqual(1);
}

test("map names stay glued and stable while dragging", async ({ page }, testInfo) => {
	test.setTimeout(240_000);
	await page.goto("/");
	await waitForMap(page);
	await expect
		.poll(() => mapHookPresent(page), {
			timeout: 30_000,
			intervals: [250, 500, 1000],
		})
		.toBe(true);
	await skipWithoutMapHook(page);
	const shots = process.env.LABEL_DRAG_SHOTS;

	/* opening metropolitan view: council + centre names */
	await dragAndMeasure(page, "opening-metro", shots, testInfo.project.name);
	/* locality band: suburb names */
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 11.5 });
	await dragAndMeasure(page, "locality", shots, testInfo.project.name);
	/* street zoom: suburb + landmark + park names */
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 13.6 });
	await dragAndMeasure(page, "street", shots, testInfo.project.name);
});
