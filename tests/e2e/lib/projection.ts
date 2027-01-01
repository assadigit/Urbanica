/**
 * A screen projection of the current view, fitted from public hooks
 * alone: the visible `.centre-marker[data-centre-id]` elements (CONTRACTS
 * §5.2) are centred on the projected point of the strategic-centres
 * feature with the same id (fetched as the app fetches it). MapLibre's
 * Web Mercator screen position is linear in longitude and in the Mercator
 * ordinate of latitude (at the opening view bearing 0, pitch 0), so a
 * least-squares line through the markers' anchors reproduces
 * `map.project()` for every other coordinate. With ≥ 3 markers the
 * residuals prove it: they must stay under 1 CSS px, or the fit (or the
 * marker anchoring) is wrong and the gate stops rather than sampling
 * the wrong pixel. The inverse is exact too, so a screen position can be
 * asked of the shipped polygons.
 *
 * Split from tests/e2e/helpers.ts (the A6 helpers reorganisation, PR 1);
 * helpers.ts stays the barrel every spec imports, so no spec changes.
 */
import { expect, type Page } from "@playwright/test";
import { markerAnchors } from "../../../scripts/e2e/lib/dom.mjs";
import { fetchData } from "./requests";

export type Projection = {
	project: (lngLat: [number, number]) => { x: number; y: number };
	unproject: (point: { x: number; y: number }) => [number, number];
	/** CSS px per degree of longitude */
	scale: number;
	/** the equivalent zoom (256 px tiles), for the report */
	zoom: number;
	markers: number;
	maxResidualPx: number;
};

const mercatorY = (lat: number) =>
	Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
/** inverse of mercatorY: the Gudermannian, latitude in degrees from the Mercator ordinate */
const mercatorLat = (y: number) => (Math.atan(Math.sinh(y)) * 180) / Math.PI;

const fitLine = (xs: number[], ys: number[]) => {
	const n = xs.length;
	const mx = xs.reduce((a, b) => a + b, 0) / n;
	const my = ys.reduce((a, b) => a + b, 0) / n;
	let numerator = 0;
	let denominator = 0;
	for (let i = 0; i < n; i++) {
		numerator += (xs[i] - mx) * (ys[i] - my);
		denominator += (xs[i] - mx) ** 2;
	}
	const slope = numerator / denominator;
	const intercept = my - slope * mx;
	const residuals = xs.map((x, i) => Math.abs(slope * x + intercept - ys[i]));
	return { slope, intercept, maxResidual: Math.max(...residuals) };
};

type CentresFile = {
	features: {
		geometry: { coordinates: [number, number] };
		properties: { centreId: string };
	}[];
};

export const fitProjection = async (page: Page): Promise<Projection> => {
	const centres = await fetchData<CentresFile>(
		page,
		"/data/strategic-centres.geojson",
	);
	const byId = new Map(
		centres.features.map((f) => [
			f.properties.centreId,
			f.geometry.coordinates,
		]),
	);
	const anchors = await page.evaluate(markerAnchors);
	const used = anchors.filter((anchor) => byId.has(anchor.id));
	expect(
		used.length,
		"visible .centre-marker[data-centre-id] anchors matched to strategic-centres.geojson",
	).toBeGreaterThanOrEqual(3);
	for (const anchor of used) {
		if (anchor.tx === null || anchor.ty === null) continue;
		expect(
			Math.hypot(anchor.x - anchor.tx, anchor.y - anchor.ty),
			`${anchor.id}: the marker box centre is the projected point (the app's translate(-50%, -50%))`,
		).toBeLessThanOrEqual(1);
	}
	const coordinates = used.map(
		(anchor) => byId.get(anchor.id) ?? [Number.NaN, Number.NaN],
	);
	const lngs = coordinates.map(([lng]) => lng);
	const ys = coordinates.map(([, lat]) => mercatorY(lat));
	const fitX = fitLine(
		lngs,
		used.map((anchor) => anchor.x),
	);
	const fitY = fitLine(
		ys,
		used.map((anchor) => anchor.y),
	);
	const maxResidualPx = Math.max(fitX.maxResidual, fitY.maxResidual);
	expect(
		maxResidualPx,
		"projection residuals (CSS px) — the view is an unrotated Web Mercator frame and the markers are centred on their points",
	).toBeLessThanOrEqual(1);
	return {
		project: ([lng, lat]) => ({
			x: fitX.slope * lng + fitX.intercept,
			y: fitY.slope * mercatorY(lat) + fitY.intercept,
		}),
		unproject: (point) => [
			(point.x - fitX.intercept) / fitX.slope,
			mercatorLat((point.y - fitY.intercept) / fitY.slope),
		],
		scale: fitX.slope,
		zoom: Math.log2((fitX.slope * 360) / 256),
		markers: used.length,
		maxResidualPx,
	};
};

/**
 * The engine named in every sampling/settling wait's failure message.
 * Lives here — below the canvas waits that use it and above nothing —
 * so the projection and canvas waits share the one implementation
 * without an import cycle.
 */
export const browserOf = (page: Page) =>
	page.context().browser()?.browserType().name() ?? "unknown browser";

/**
 * A projection read once the camera has stopped: the fitted scale must
 * agree across `reads` consecutive fits spaced 500 ms apart (1.5 s without
 * movement by default). Under software GL frames are sparse, so two reads
 * 300 ms apart can both fall between two frames of a running flight and
 * agree by accident (PR #48: the Firefox phone reset read the opening
 * scale 2.2 % off). Fails after `timeout` with the scales seen.
 */
export const stableProjection = async (
	page: Page,
	options: { reads?: number; timeout?: number } = {},
): Promise<Projection> => {
	const reads = options.reads ?? 3;
	const deadline = Date.now() + (options.timeout ?? 30_000);
	const scales: number[] = [];
	let latest: Projection | null = null;
	while (Date.now() < deadline) {
		latest = await fitProjection(page);
		scales.push(latest.scale);
		const window = scales.slice(-reads);
		if (
			window.length === reads &&
			Math.max(...window) / Math.min(...window) - 1 < 1e-3
		)
			return latest;
		await page.waitForTimeout(500);
	}
	throw new Error(
		`${browserOf(page)}: the camera did not settle within ${options.timeout ?? 30_000} ms — scales seen (px/°): ${scales.map((s) => s.toFixed(3)).join(", ")}`,
	);
};
