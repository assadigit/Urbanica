/**
 * Station-name gate (docs/PLAN.md §5-A stretch 7): a station name is
 * visible at zoom 15.5 or higher in the CBD. The station layer shows DOM
 * names only from `stationLabelMinZoom` (15.5) and only when the name
 * sits fully inside the viewport below the header
 * (src/layers/stations/Labels.tsx), so a visible `.station-label` is the
 * end-to-end proof: data, layer, zoom gate and placement.
 *
 * Reaching the CBD deterministically: search a far suburb (the fly-to
 * lands a known camera), then search East Melbourne and zoom in once —
 * the fitted camera plus one click puts Parliament 13 px above the
 * label line, so a small real drag (mouse down 70 px, camera pans north)
 * clears the header and the name shows.
 *
 * Engine scope, measured on the built app: the drag needs trusted canvas
 * input, which Chromium and Firefox deliver; WebKit on CI runners does
 * not (documented in app.e2e.ts — DOM buttons get real clicks, canvas
 * input does not), and synthetic pointer/mouse events do not drive
 * MapLibre's drag pan (verified). Phones: the 390 px viewport cannot
 * reach a station deterministically without several large drags, so the
 * phone projects are skipped; the feature itself is size-independent
 * (unit tests in src/layers/stations cover the data, and the layer code
 * is shared).
 */
import { expect, test, type Page } from "@playwright/test";
import { waitForMap } from "./helpers";

const visibleStationNames = (page: Page) =>
	page.evaluate(() =>
		[...document.querySelectorAll(".station-label")]
			.filter((e) => e.style.display !== "none")
			.map((e) => e.textContent ?? ""),
	);

/** The nine stations in the shipped public/data/stations.geojson. */
const KNOWN_STATIONS = [
	"Anzac",
	"Flagstaff",
	"Flinders Street",
	"Melbourne Central",
	"North Melbourne",
	"Parliament",
	"Southern Cross",
	"State Library",
	"Town Hall",
];

/** The projects whose real mouse input reaches the map canvas. */
const TRUSTED_CANVAS_PROJECTS = ["chromium-desktop", "firefox-desktop"];

test("a station name is visible at zoom 15.5 or higher in the CBD", async (
	{ page },
	testInfo,
) => {
	test.skip(
		!TRUSTED_CANVAS_PROJECTS.includes(testInfo.project.name),
		"needs trusted canvas drag — see the file comment for the engine and size analysis",
	);
	await page.goto("/");
	// the opening is the metropolitan overview with no locality labels
	// (orchestrator/CONTRACTS.md §5.3/§7) — wait for the painted canvas
	// (supersedes the legacy "> 60 locality labels at the opening")
	await waitForMap(page);

	// land a known camera far away, then fly to East Melbourne: its fit
	// is not in view from Cranbourne, so the fly-to (§4.2) really moves
	const input = page.getByTestId("search-box").locator("input");
	for (const query of ["cranbourne", "east-melbourne"]) {
		await input.click();
		await input.fill(query);
		await page.keyboard.press("Enter");
		await page.waitForTimeout(4000);
	}

	// one zoom click passes 15.5; Parliament lands 13 px above the label
	// line, so pan the camera north with a small real drag (content down)
	await page.getByRole("button", { name: "Zoom in" }).click();
	await page.waitForTimeout(1500);
	await page.mouse.move(640, 360);
	await page.mouse.down();
	for (let i = 1; i <= 7; i++) {
		await page.mouse.move(640, 360 + i * 10, { steps: 2 });
		await page.waitForTimeout(40);
	}
	await page.mouse.up();

	await expect
		.poll(() => visibleStationNames(page), { timeout: 15_000 })
		.not.toHaveLength(0);

	const names = await visibleStationNames(page);
	expect(
		names.every((n) => KNOWN_STATIONS.includes(n)),
		`unexpected station names: ${names.join(", ")}`,
	).toBe(true);
	expect(names).toContain("Parliament");
});
