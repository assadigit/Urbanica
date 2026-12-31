/**
 * Curated landmarks gates: NO landmark shows at the opening
 * metropolitan overview (owner correction, 2026-12-31) — the first
 * illustrations appear only once zoomed to roughly a place plus its
 * surrounding suburbs (zoom 12.5), more join at street zoom (13.5),
 * the map-key Landmarks row hides and shows them, and searching an
 * alias ("MCG") from the overview flies to the landmark and opens its
 * tap card. The two regional extras never render.
 */
import { expect, test, type Page } from "@playwright/test";
import { failOnPageError, mapHookPresent, setView, skipWithoutMapHook, waitForMap } from "./helpers";

test.beforeEach(async ({ page }) => {
	failOnPageError(page);
});

const openMap = async (page: Page) => {
	await page.goto("/");
	await waitForMap(page);
	await expect
		.poll(() => mapHookPresent(page), { timeout: 30_000, intervals: [250, 500, 1000] })
		.toBe(true);
	await skipWithoutMapHook(page);
};

const visibleLandmarks = (page: Page) =>
	page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>(".landmark-marker")]
			.filter((element) => element.dataset.visible === "true")
			.map((element) => element.dataset.landmarkId),
	);

/** All 18 metropolitan markers are in the DOM once the data loads. */
const loadedLandmarks = (page: Page) =>
	page.evaluate(() => document.querySelectorAll(".landmark-marker").length);

test("no landmarks at the overview; first appear at place-plus-neighbours zoom", async ({ page }) => {
	await openMap(page);
	/* the data is loaded, yet the opening metropolitan view is clean */
	await expect.poll(() => loadedLandmarks(page), { timeout: 20_000 }).toBe(18);
	expect(await visibleLandmarks(page)).toHaveLength(0);

	/* just below the first tier, centred on the city: still none */
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 12.4 });
	await expect.poll(() => visibleLandmarks(page), { timeout: 20_000 }).toHaveLength(0);

	/* just above it: the first landmarks appear, regional extras never */
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 12.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(0);
	const first = await visibleLandmarks(page);
	expect(first).not.toContain("great-ocean-road-and-twelve-apostles");
	expect(first).not.toContain("yarra-valley");

	/* street zoom shows more of them */
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 13.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(first.length);
});

test("the map-key Landmarks row hides and shows the illustrations", async ({ page }) => {
	await openMap(page);
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 13.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(0);
	const legend = page.getByTestId("map-legend");
	if (!(await legend.getByTestId("overlay-landmarks").isVisible().catch(() => false))) {
		await page.getByRole("button", { name: /map key/i }).first().click();
	}
	const toggle = legend.getByTestId("overlay-landmarks");
	await expect(toggle).toBeChecked();
	await toggle.uncheck();
	await expect.poll(async () => (await visibleLandmarks(page)).length).toBe(0);
	await toggle.check();
	/* they come back (exact count is collision-settled, not the gate) */
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(0);
});

test("searching MCG from the overview flies to the landmark and opens its card", async ({ page }) => {
	await openMap(page);
	await expect.poll(() => loadedLandmarks(page), { timeout: 20_000 }).toBe(18);
	expect(await visibleLandmarks(page)).toHaveLength(0);
	const input = page.getByTestId("search-box").locator("input");
	await input.click();
	await input.fill("MCG");
	const option = page.getByRole("option").first();
	await expect(option).toContainText("Melbourne Cricket Ground (MCG)");
	await expect(option).toContainText("Landmark");
	await option.click();
	const card = page.locator(".landmark-card");
	await expect(card).toBeVisible({ timeout: 20_000 });
	await expect(card).toContainText("East Melbourne VIC 3002");
	await expect
		.poll(
			() =>
				page.evaluate(() => {
					const map = (window as typeof window & { __urbanicaMap?: { getZoom: () => number } })
						.__urbanicaMap;
					return map?.getZoom() ?? 0;
				}),
			{ timeout: 20_000 },
		)
		.toBeGreaterThan(15);
});

test("illustrations are about half the first shipped size and bounce in on tier arrival", async ({ page }) => {
	await openMap(page);
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 12.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(0);
	/* entrance animation armed by the tier crossing */
	await expect
		.poll(
			() =>
				page.evaluate(
					() => document.querySelectorAll(".landmark-marker.is-entering").length,
				),
			{ timeout: 5_000 },
		)
		.toBeGreaterThan(0);
	/* about 32 px tall at first appearance (was about 64 px); the
	   bounce overshoot scales to 1.08 mid-animation, so allow for it */
	const heights = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>(".landmark-marker")]
			.filter((element) => element.dataset.visible === "true")
			.map((element) => element.querySelector("img")?.getBoundingClientRect().height ?? 0),
	);
	expect(heights.length).toBeGreaterThan(0);
	for (const height of heights) expect(height).toBeLessThanOrEqual(40);
});

test("entrance bounce is disabled under prefers-reduced-motion", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await openMap(page);
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 13.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(0);
	const animationNames = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>(".landmark-marker.is-entering img")].map(
			(element) => getComputedStyle(element).animationName,
		),
	);
	for (const name of animationNames) expect(name).toBe("none");
});

/**
 * Drag-glitch regression (owner report, 2026-12-31): while panning at a
 * zoom where illustrations show, markers relocated/jumped instead of
 * staying glued to their geographic points. Every visible marker's box
 * centre must track the map projection of its lng/lat within a few px
 * before, during and after a real mouse drag — collision thinning may
 * hide a marker, but a visible one is never displaced from its point.
 * The entrance bounce must not replay because of the pan either.
 */
type MarkerOffset = { id: string; dx: number; dy: number; dist: number; entering: boolean };

const markerOffsets = (page: Page): Promise<MarkerOffset[]> =>
	page.evaluate(async () => {
		const cache = window as typeof window & {
			__landmarkCoords?: Map<string, { id: string; lng: number; lat: number }>;
		};
		if (!cache.__landmarkCoords) {
			const data = (await (await fetch("/data/landmarks.json")).json()) as {
				landmarks: { id: string; lng: number; lat: number }[];
			};
			cache.__landmarkCoords = new Map(data.landmarks.map((l) => [l.id, l]));
		}
		const byId = cache.__landmarkCoords;
		const map = (
			window as typeof window & {
				__urbanicaMap?: {
					project: (lngLat: [number, number]) => { x: number; y: number };
					getCanvas: () => HTMLCanvasElement;
				};
			}
		).__urbanicaMap;
		if (!map) return [];
		const canvas = map.getCanvas().getBoundingClientRect();
		return [...document.querySelectorAll<HTMLElement>(".landmark-marker")]
			.filter((element) => element.dataset.visible === "true")
			.flatMap((element) => {
				const landmark = byId.get(element.dataset.landmarkId ?? "");
				if (!landmark) return [];
				const point = map.project([landmark.lng, landmark.lat]);
				const box = element.getBoundingClientRect();
				const dx = box.left + box.width / 2 - (canvas.left + point.x);
				const dy = box.top + box.height / 2 - (canvas.top + point.y);
				return [
					{
						id: landmark.id,
						dx,
						dy,
						dist: Math.hypot(dx, dy),
						entering: element.classList.contains("is-entering"),
					},
				];
			});
	});

test("landmark illustrations stay glued to their points while dragging", async ({ page }, testInfo) => {
	test.setTimeout(90_000);
	await openMap(page);
	await setView(page, { lng: 144.972, lat: -37.818, zoom: 13.6 });
	await expect
		.poll(async () => (await visibleLandmarks(page)).length, { timeout: 20_000 })
		.toBeGreaterThan(2);
	/* let the tier-arrival bounce finish so it cannot mask a jump */
	await page.waitForTimeout(1_600);

	const before = await markerOffsets(page);
	expect(before.length).toBeGreaterThan(2);

	/* a drag start on bare canvas (not on a marker button or the sidebar) */
	const start = await page.evaluate(() => {
		const canvas = document.querySelector(".maplibregl-canvas")?.getBoundingClientRect();
		if (!canvas) return null;
		for (const fx of [0.62, 0.5, 0.38, 0.74]) {
			for (const fy of [0.68, 0.55, 0.8, 0.42]) {
				const x = canvas.left + canvas.width * fx;
				const y = canvas.top + canvas.height * fy;
				if (document.elementFromPoint(x, y)?.classList.contains("maplibregl-canvas"))
					return { x, y };
			}
		}
		return null;
	});
	expect(start, "a bare-canvas drag start").not.toBeNull();
	if (!start) return;

	/* count entrance-animation starts from here: a pan must not replay it
	   (the is-entering class itself lingers after the animation ends) */
	await page.evaluate(() => {
		const w = window as typeof window & { __landmarkEnterStarts?: number };
		w.__landmarkEnterStarts = 0;
		document.addEventListener(
			"animationstart",
			(event) => {
				if ((event.target as HTMLElement).closest?.(".landmark-marker"))
					w.__landmarkEnterStarts = (w.__landmarkEnterStarts ?? 0) + 1;
			},
			true,
		);
	});
	const shots = process.env.LANDMARK_DRAG_SHOTS;
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	const midSamples: MarkerOffset[][] = [];
	for (let step = 1; step <= 6; step++) {
		await page.mouse.move(start.x + step * 34, start.y + step * 15, { steps: 3 });
		await page.waitForTimeout(60);
		midSamples.push(await markerOffsets(page));
		if (step === 3 && shots)
			await page.screenshot({ path: `${shots}/landmark-drag-mid-${testInfo.project.name}.png` });
	}
	await page.mouse.up();
	/* inertia glide settles; the offset invariant holds even while
	   gliding (box and projection are read in one evaluate), so a
	   plain wait is enough — no jump on moveend either way */
	await page.waitForTimeout(1_500);
	if (shots)
		await page.screenshot({ path: `${shots}/landmark-drag-after-${testInfo.project.name}.png` });
	const after = await markerOffsets(page);

	const worst = (samples: MarkerOffset[][]) =>
		samples.flat().reduce((max, m) => (m.dist > max.dist ? m : max), { id: "none", dx: 0, dy: 0, dist: 0, entering: false });
	const worstMid = worst(midSamples);
	// eslint-disable-next-line no-console -- the numbers are the evidence
	console.log(
		`landmark drag offsets (${testInfo.project.name}): before worst ${worst([before]).dist.toFixed(1)}px (${worst([before]).id}), ` +
			`mid-drag worst ${worstMid.dist.toFixed(1)}px (${worstMid.id} dx=${worstMid.dx.toFixed(1)} dy=${worstMid.dy.toFixed(1)}), ` +
			`after worst ${worst([after]).dist.toFixed(1)}px; visible before/mid/after ` +
			`${before.length}/${midSamples.map((s) => s.length).join(",")}/${after.length}`,
	);
	expect(after.length).toBeGreaterThan(0);
	const enterStarts = await page.evaluate(
		() => (window as typeof window & { __landmarkEnterStarts?: number }).__landmarkEnterStarts ?? -1,
	);
	expect(enterStarts, "entrance bounce does not replay on pan").toBe(0);
	for (const sample of [[...before], ...midSamples, after])
		for (const marker of sample) {
			expect(
				marker.dist,
				`${marker.id} glued to its point during/after drag (dx=${marker.dx.toFixed(1)}, dy=${marker.dy.toFixed(1)})`,
			).toBeLessThanOrEqual(3);
		}
});
