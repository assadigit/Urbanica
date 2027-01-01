/**
 * Shared driver for the Playwright gates — now the barrel over
 * tests/e2e/lib/, one module per concern (the A6 helpers reorganisation,
 * PR 1). Every spec still imports from "./helpers", so the export
 * surface below is exactly the one the old 769-line file had: nothing
 * was added, removed or renamed, and no spec changes.
 *
 * Everything behind the barrel acts through public interfaces only —
 * the zoom buttons, the search box, deep links, the contract's DOM hooks
 * (orchestrator/CONTRACTS.md §5.2) and visible text — never through
 * imports from src/map/** or map internals.
 *
 * In-page observers come from scripts/e2e/lib/dom.mjs (self-contained
 * functions Playwright serialises into the page).
 *
 * The map-detail round (orchestrator/CONTRACTS-DETAIL.md) adds observers
 * that read the map through the contract's test hook
 * `window.__urbanicaMap` (§6.1) — still never through src/map imports —
 * plus the request log and the console collector its gates read.
 */
export {
	BANDS,
	type Band,
	flyToLocalityBand,
	openOverview,
	settleCamera,
	waitForBand,
	waitForMap,
	zoomBand,
	zoomToBand,
} from "./lib/camera";
export {
	busSwitch,
	BUS_SWITCH_MISSING,
	type BusSwitchState,
	contrastAgainst,
	contrastRatio,
	countVisible,
	expandSheet,
	focusIsVisible,
	isPhone,
	listVisible,
	mapSurfaces,
	minContrastAgainst,
	OVERVIEW_FLOORS,
	openSurface,
	runningOverlayAnimations,
	searchSuburb,
	shellColor,
	snapshot,
	surface,
	toggleBusRoutes,
	transitionDurations,
	uiContrast,
} from "./lib/surfaces";
export {
	around,
	hexOf,
	type Patch,
	type PatchStats,
	sampleCanvas,
	waitForPaintedCanvas,
	waitForScenery,
} from "./lib/canvas";
export {
	fitProjection,
	type Projection,
	stableProjection,
} from "./lib/projection";
export {
	boxAround,
	detailSourceIds,
	findRenderedPixel,
	type Landed,
	layersOfSource,
	layersOfSourceLayer,
	lineWidthsOf,
	MAP_HOOK_MISSING,
	mapHookPresent,
	MapHookMissingError,
	project,
	type RenderedFeature,
	rendered,
	type RenderedQuery,
	rangesOf,
	setView,
	skipWithoutMapHook,
	tileScreenBox,
	type View,
	waitForRendered,
} from "./lib/mapHook";
export {
	consoleErrors,
	type ConsoleEntry,
	consoleMessages,
	failOnPageError,
} from "./lib/console";
export {
	detailLabelOverlaps,
	DETAIL_LABELS,
	type LabelBox,
	type LabelOverlap,
	labels,
	labelTexts,
	OVERLAY_LABELS,
	overlaps,
	streetLabelOverlaps,
} from "./lib/labels";
export {
	fetchData,
	type RequestEntry,
	requests,
	type TileRequest,
	tileRequests,
	trackRequests,
	transitRequests,
	transitRequestsFor,
} from "./lib/requests";
export {
	metresPerPixel,
	type Tile,
	tileCentre,
	tileIntersects,
	tileOf,
} from "./lib/tiles";
