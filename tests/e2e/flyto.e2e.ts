/**
 * Fly-to gates (docs/PLAN.md §4.2/§5-A stretch 6, Agent C's PR #27): the
 * map moves so a selected suburb that is not fully in view ends up with
 * its name on screen — by search, by deep link — and a suburb already
 * in view never moves the map.
 *
 * The checks use only DOM inputs (search box, zoom buttons) so they run
 * the same on every engine; the one canvas click reuses the trusted-input
 * pattern from app.e2e.ts (real move first, synthetic replay for WebKit's
 * canvas-input gap, which is documented there).
 */
import { expect, test, type Page } from "@playwright/test";
import { waitForMap } from "./helpers";

/**
 * The map opens on the metropolitan overview with no locality labels
 * (orchestrator/CONTRACTS.md §5.3/§7), so the gates wait for the painted
 * canvas rather than for a locality label that the overview hides.
 */
const ready = (page: Page) => waitForMap(page);

/** sub-pixel float drift between renders of an unmoved camera (WebKit on CI) */
const IDLE_TOLERANCE_PX = 0.5;

/** Puts the camera on a suburb (selection camera) and clears the selection again. */
const landOn = async (page: Page, query: string, displayName: string) => {
	const input = page.getByTestId("search-box").locator("input");
	await input.click();
	await input.fill(query);
	await page.keyboard.press("Enter");
	await expect.poll(() => labelVisible(page, displayName), { timeout: 20_000 }).toBe(true);
	await page.keyboard.press("Escape");
	await expect
		.poll(() => page.locator(".suburb-label.is-selected").count(), { timeout: 10_000 })
		.toBe(0);
};

/** Is the named label on screen? (evaluated in the page) */
const labelVisible = (page: Page, name: string) =>
	page.evaluate(
		(suburbId: string) => {
			const el = [...document.querySelectorAll(".suburb-label")].find(
				(e) => e.textContent?.trim() === suburbId,
			);
			return el !== undefined && el.style.display !== "none";
		},
		name,
	);

/** Viewport box of a visible label, or null — for the free-area checks. */
const labelBox = (page: Page, name: string) =>
	page.evaluate(
		(suburbId: string) => {
			const el = [...document.querySelectorAll(".suburb-label")].find(
				(e) => e.textContent?.trim() === suburbId,
			);
			if (el === undefined || el.style.display === "none") return null;
			const r = el.getBoundingClientRect();
			return { x: r.x, y: r.y, w: r.width, h: r.height };
		},
		name,
	);

const search = async (page: Page, query: string) => {
	const input = page.getByTestId("search-box").locator("input");
	await input.click();
	await input.fill(query);
	await page.keyboard.press("Enter");
};

test.beforeEach(async ({ page }) => {
	page.on("pageerror", (error) => {
		throw new Error(`page error: ${error.message}`);
	});
});

test("searching a far suburb flies there and its label is in the free area", async ({ page }) => {
	await page.goto("/");
	// CONTRACTS §5.3: the overview hides locality labels, so the gate
	// waits for the painted map instead of a Carlton label (superseded
	// precondition: "Carlton visible at the opening")
	await ready(page);

	await search(page, "cranbourne");
	// the flight animates; the label becomes visible once the camera lands
	await expect
		.poll(() => labelVisible(page, "Cranbourne"), { timeout: 20_000 })
		.toBe(true);

	const box = await labelBox(page, "Cranbourne");
	expect(box, "Cranbourne label must have a box").not.toBeNull();
	if (box === null) return;
	const size = page.viewportSize();
	const isPhone = size?.width === 390;
	if (isPhone) {
		// §4.2: the header (top 110) and the sheet (bottom 120) stay free
		expect(box.y).toBeGreaterThanOrEqual(110);
		expect(box.y + box.h).toBeLessThanOrEqual((size?.height ?? 844) - 120);
	} else {
		// §4.2: the floating panel (left 380) and the header (top 70) stay free
		expect(box.x).toBeGreaterThanOrEqual(380);
		expect(box.y).toBeGreaterThanOrEqual(70);
	}
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.w).toBeLessThanOrEqual((size?.width ?? 1280));
});

test("a deep link opens the map on the suburb", async ({ page }) => {
	await page.goto("/suburbs/pakenham");
	await expect
		.poll(() => labelVisible(page, "Pakenham"), { timeout: 30_000 })
		.toBe(true);
	const box = await labelBox(page, "Pakenham");
	expect(box, "Pakenham label must have a box").not.toBeNull();
	if (box === null) return;
	// no flash of inner Melbourne first: the opening camera is on the suburb
	// (§4.2's timing case), so the label is on screen as soon as the
	// outlines render — the search test above covers the flight case
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.w).toBeLessThanOrEqual(page.viewportSize()?.width ?? 1280);
});

test("clicking a suburb that is already fully in view does not move the map", async ({ page }) => {
	await page.goto("/");
	await ready(page);
	// CONTRACTS §5.4: the opening is the metropolitan overview, where
	// Carlton has no label; fly there through the search box and clear the
	// selection, so Carlton is fully in view and unselected (the old
	// opening state) before the click
	await landOn(page, "carlton", "Carlton");

	// wait for the camera to be idle, then read the label's position: camera
	// moves rewrite the transform, so an unchanged transform after the click
	// is an unmoved map. "Idle" is three identical reads 400 ms apart: on a
	// software-GL engine (WebKit on CI, PR #48) frames are sparse and two
	// quick reads can agree between two frames of a flight still running
	const carlton = page.locator(".suburb-label").filter({ hasText: /^Carlton$/ });
	const idleTransform = async () => {
		const reads: string[] = [];
		await expect
			.poll(
				async () => {
					const t = (await carlton.evaluate((e) => e.style.transform)) ?? "";
					reads.push(t);
					return t !== "" && reads.length >= 3 && reads.slice(-3).every((r) => r === t);
				},
				{ timeout: 30_000, intervals: [400, 400, 400], message: "Carlton's label transform is idle (three identical reads 400 ms apart)" },
			)
			.toBe(true);
		return reads.at(-1) ?? "";
	};
	const before = await idleTransform();
	const box = await carlton.boundingBox();
	expect(box, "Carlton label must have a box").not.toBeNull();
	if (box === null) return;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;

	// hover first (proves the map gets the pointer), then click — real
	// input first, synthetic replay if the engine ignores it (app.e2e.ts
	// documents WebKit's canvas-input gap; DOM buttons are unaffected)
	await page.mouse.move(x, y, { steps: 10 });
	await page.waitForTimeout(1500);
	if (!(await page.locator(".suburb-label.is-hover").count())) {
		for (const type of ["mousemove", "mousedown", "mouseup", "click"]) {
			await page.evaluate(
				({ type, x, y }) => {
					const target = document.querySelector(".maplibregl-map") ?? document.body;
					target.dispatchEvent(
						new MouseEvent(type, {
							bubbles: true,
							cancelable: true,
							view: window,
							clientX: x,
							clientY: y,
						}),
					);
				},
				{ type, x, y },
			);
		}
	} else {
		await page.mouse.click(x, y);
	}
	await expect(page.locator(".suburb-label.is-selected")).toHaveCount(1);
	const after = await idleTransform();
	// an unmoved map re-projects the label to the same pixel; WebKit can
	// report the same position with a few hundredths of a pixel of float
	// drift between renders (PR #48: 935.791992 → 935.834909 px), so the
	// comparison tolerates 0.5 px on each axis — a real camera move
	// displaces the label by at least a pixel
	const parse = (transform: string) => {
		const match = /translate(?:3d)?\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(transform);
		expect(match, `a translate transform, got "${transform}"`).not.toBeNull();
		return match ? [Number(match[1]), Number(match[2])] : [Number.NaN, Number.NaN];
	};
	const [bx, by] = parse(before);
	const [ax, ay] = parse(after);
	expect(Math.abs(ax - bx), `Carlton was fully in view; the map must not move (x: ${bx.toFixed(3)} → ${ax.toFixed(3)} px, tolerance ${IDLE_TOLERANCE_PX} px)`).toBeLessThanOrEqual(IDLE_TOLERANCE_PX);
	expect(Math.abs(ay - by), `Carlton was fully in view; the map must not move (y: ${by.toFixed(3)} → ${ay.toFixed(3)} px, tolerance ${IDLE_TOLERANCE_PX} px)`).toBeLessThanOrEqual(IDLE_TOLERANCE_PX);
});
