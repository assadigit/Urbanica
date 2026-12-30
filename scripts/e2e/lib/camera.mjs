/**
 * The camera driver for the e2e scripts (detail-captures.mjs,
 * label-overlap.mjs) — the node-side twin of the gate-canonical model in
 * tests/e2e/detail.ts, ported to plain Node asserts so the scripts run
 * outside the Playwright test runner. Everything drives the app through
 * public interfaces only:
 *
 *  - the cross-lane `urbanica:fly-to-centre` window event lands a
 *    deterministic camera — the centre fitted into the interface-free
 *    area (selectionPadding: desktop {left 380, top 70}, phone {top 110,
 *    bottom 120}) at MapLibre zoom 12.0000 (CENTRE_FLY_ZOOM);
 *  - a real drag (synthetic MouseEvent sequence with the buttons state —
 *    MapLibre's drag handler cancels a move whose buttons flag reads 0)
 *    then moves the target onto the CANVAS centre: composing the ±1-zoom
 *    button steps about the canvas centre (what MapLibre does) would
 *    otherwise push the target off-screen (×2 per step from the free-area
 *    centre; the Session-2 finding), and with the target centred every
 *    place stays on-screen at every zoom of the ladder;
 *  - the zoom buttons step exactly ±1 MapLibre zoom about the canvas
 *    centre; a half wheel notch (deltaY −225, wheelZoomRate 1/450) is
 *    +0.5; the analytic projection composes the same way
 *    (screenₙ₊₁(p) = centre + (screenₙ(p) − centre)·2^Δ).
 *
 * The model is validated by the camera gate in tests/e2e/detail.e2e.ts
 * (≤ 2 px against the app's own DOM marker placement).
 */

/** MapLibre zoom of the fly-to-centre landing (measured 12.0000). */
export const LANDING_ZOOM = 12;

const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/** The interface-free area centre the fly-to cameras centre on (src/map/selection.ts selectionPadding). */
export const freeCentre = (canvas, phone) =>
	phone
		? { x: canvas.width / 2, y: (110 + canvas.height - 120) / 2 }
		: { x: (380 + canvas.width) / 2, y: (70 + canvas.height) / 2 };

/** The analytic projection of a fly-to-centre landing: `point` at the free-area centre, MapLibre zoom 12. */
export const landingCamera = (point, canvas, phone) => {
	const anchor = freeCentre(canvas, phone);
	const world = 512 * 2 ** LANDING_ZOOM;
	return {
		zoom: LANDING_ZOOM,
		canvas,
		project: ([lng, lat]) => ({
			x: anchor.x + ((lng - point[0]) * world) / 360,
			y: anchor.y - ((mercY(lat) - mercY(point[1])) * world) / (2 * Math.PI),
		}),
	};
};

/** Canvas client size in CSS px. */
export const canvasSize = (page) =>
	page.evaluate(() => {
		const canvas = document.querySelector(".maplibregl-canvas");
		return {
			width: canvas?.clientWidth ?? 0,
			height: canvas?.clientHeight ?? 0,
		};
	});

/** The map is painted, past its loading state, and the strategic-centre data is in. */
export const waitReady = async (page) => {
	await page.waitForFunction(
		() => {
			const canvas = document.querySelector(".maplibregl-canvas");
			return (
				canvas &&
				canvas.width > 0 &&
				document.querySelector(".map-loading") === null
			);
		},
		null,
		{ timeout: 30_000 },
	);
	await page.waitForFunction(
		() =>
			document.querySelectorAll(".centre-marker[data-centre-id]").length > 0,
		null,
		{ timeout: 30_000 },
	);
};

/** Dispatches fly-to-centre and waits for the flight to settle (a marker transform reads the same twice). */
export const flyToCentre = async (page, centreId) => {
	await page.evaluate(
		(id) =>
			window.dispatchEvent(
				new CustomEvent("urbanica:fly-to-centre", { detail: { centreId: id } }),
			),
		centreId,
	);
	await page.waitForTimeout(4200); // the flight eases from the overview
	let previous = "";
	for (let i = 0; i < 20; i++) {
		const state = await page.evaluate(() => {
			const marker = document.querySelector(
				'.centre-marker[data-centre-id]:not([style*="display: none"])',
			);
			return marker instanceof HTMLElement ? marker.style.transform : "";
		});
		if (state !== "" && state === previous) break;
		previous = state;
		await page.waitForTimeout(400);
	}
};

/** A drag pan by (dx, dy) CSS px: a synthetic MouseEvent sequence with the buttons state. */
export const dragBy = async (page, dx, dy) => {
	await page.evaluate(
		({ dx, dy }) => {
			const canvas = document.querySelector(".maplibregl-canvas");
			if (!(canvas instanceof HTMLCanvasElement))
				throw new Error("no .maplibregl-canvas");
			const rect = canvas.getBoundingClientRect();
			const x0 = rect.x + rect.width / 2 - dx / 2;
			const y0 = rect.y + rect.height / 2 - dy / 2;
			const fire = (type, x, y, buttons) =>
				canvas.dispatchEvent(
					new MouseEvent(type, {
						clientX: x,
						clientY: y,
						bubbles: true,
						cancelable: true,
						button: 0,
						buttons,
					}),
				);
			fire("mousedown", x0, y0, 1);
			const steps = 8;
			for (let i = 1; i <= steps; i++) {
				fire("mousemove", x0 + (dx * i) / steps, y0 + (dy * i) / steps, 1);
			}
			fire("mouseup", x0 + dx, y0 + dy, 0);
		},
		{ dx, dy },
	);
	await page.waitForTimeout(800); // the pan settles
};

/**
 * The centred camera of a fly-to-centre: the landing, then a real drag that
 * moves `centreOn` onto the CANVAS centre. Places without a strategic
 * centre (St Kilda, the coastal screen) pass their own point as centreOn —
 * one drag centres any reachable place (the CBD→coast pan is ~420 px at
 * zoom 12, well inside a gesture).
 */
export const centreCamera = async (
	page,
	{ centreId, point, phone, centreOn },
) => {
	await waitReady(page);
	await flyToCentre(page, centreId);
	const canvas = await canvasSize(page);
	const landing = landingCamera(point, canvas, phone);
	const target = centreOn ?? point;
	const at = landing.project(target);
	const dx = canvas.width / 2 - at.x;
	const dy = canvas.height / 2 - at.y;
	await dragBy(page, dx, dy);
	return {
		...landing,
		dx,
		dy,
		project: (lngLat) => {
			const p = landing.project(lngLat);
			return { x: p.x + dx, y: p.y + dy };
		},
	};
};

/** Steps the camera with the zoom buttons (each click = exactly ±1 MapLibre zoom). */
export const stepZoom = async (page, clicks) => {
	const name = clicks >= 0 ? "Zoom in" : "Zoom out";
	for (let i = 0; i < Math.abs(clicks); i++) {
		await page.getByRole("button", { name }).click();
		await page.waitForTimeout(550);
	}
	await page.waitForTimeout(400); // the last ease finishes
};

/** One wheel notch of deltaY −225 at the canvas centre: zoom +0.5 (MapLibre wheelZoomRate 1/450). */
export const wheelHalf = async (page, canvas) => {
	await page.mouse.move(canvas.width / 2, canvas.height / 2);
	await page.mouse.wheel(0, -225);
	await page.waitForTimeout(900);
};

/** The projection after ±1-zoom button steps (or a half wheel notch), composed around the canvas centre. */
export const afterSteps = (base, steps) => ({
	zoom: base.zoom + steps,
	canvas: base.canvas,
	project: ([lng, lat]) => {
		const p = base.project([lng, lat]);
		const k = 2 ** steps;
		return {
			x: base.canvas.width / 2 + (p.x - base.canvas.width / 2) * k,
			y: base.canvas.height / 2 + (p.y - base.canvas.height / 2) * k,
		};
	},
});

/**
 * Opens the overlay layer control's disclosure (Agent C's LayerControl
 * defaults collapsed on the compact panel and on phones; its checkbox
 * rows are `hidden` until expanded — CONTRACTS-DETAIL §9). Public
 * interfaces only: the button's accessible name "Map layers"; on the
 * phone the control lives inside the collapsed bottom sheet, so the
 * sheet's own toggle (its first button[aria-expanded], the
 * tests/e2e/helpers.ts expandSheet path) is opened first. Idempotent.
 */
export const expandLayerControl = async (page) => {
	let toggle = page.getByRole("button", { name: "Map layers" });
	if ((await toggle.count()) === 0) {
		// the phone: the control is inside the bottom sheet's body — open
		// the sheet first, through its own public toggle
		const sheet = page.getByTestId("bottom-sheet");
		if (await sheet.isVisible().catch(() => false)) {
			const sheetToggle = sheet.locator("button[aria-expanded]").first();
			if ((await sheetToggle.getAttribute("aria-expanded")) === "false") {
				await sheetToggle.click();
				await page.waitForTimeout(500);
			}
		}
		toggle = page.getByRole("button", { name: "Map layers" });
	}
	const count = await toggle.count();
	if (count !== 1)
		throw new Error(
			"the overlay layer control button (accessible name 'Map layers') is missing",
		);
	if ((await toggle.getAttribute("aria-expanded")) === "false") {
		await toggle.click();
	}
	if ((await toggle.getAttribute("aria-expanded")) !== "true")
		throw new Error("the overlay layer control did not expand");
	await page
		.getByRole("checkbox", { name: "Streets & roads" })
		.waitFor({ state: "visible", timeout: 10_000 });
};
