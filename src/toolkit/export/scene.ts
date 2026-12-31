/**
 * The export snapshot (§4.3): one gathered scene for the PNG and SVG
 * composers — the map canvas as a PNG data URL, every visible overlay
 * label with its rect, computed font, weight and colour, the drawings
 * rebuilt as vectors from the stores (MeasureOverlay's buildScene and the
 * corridor ring — never the live SVG, whose look lives in CSS), and the
 * footer metadata.
 *
 * Pure and jsdom-testable: the canvas capture (§4.3's triggerRepaint /
 * once("render") dance) happens in the component before this runs; what
 * arrives here is the data URL.
 */
import type { FeatureCollection } from "geojson";
import type { LngLat } from "../../map/geometry";
import { buildScene, type Projector } from "../../measure/MeasureOverlay";
import { segmentLabelText } from "../../measure/layout";
import { useMeasure } from "../../measure/store";
import { useSelection } from "../../core/store";
import { corridorRing } from "../corridor";
import { formatPosition } from "../readout";
import { metresPerPixel } from "../ScaleBar";
import { formatRf, representativeFraction } from "../scale";
import { useToolkit, type CoordinateFormat } from "../store";
import { tk } from "../strings";

/**
 * The OVERLAY_LABELS set (§4.3): the DOM label classes the map overlays
 * draw. After the map-detail release only some of these remain DOM
 * overlays (the rest became native MapLibre symbols and are inside the
 * canvas PNG already) — a missing class simply contributes nothing.
 */
export const OVERLAY_LABEL_SELECTORS = [
	".lga-label",
	".suburb-label",
	".centre-label",
	".precinct-label",
	".cbd-callout",
	".park-label",
	".water-label",
	".station-label",
	".landmark-label",
	".shopping-label",
	".street-label",
] as const;

/** The map's surface the collector needs (the react-map-gl ref's shape). */
export type SceneMap = {
	project: (lngLat: LngLat) => { x: number; y: number };
	unproject: (point: [number, number]) => { lng: number; lat: number };
	getCanvas: () => HTMLCanvasElement;
	getCenter: () => { lng: number; lat: number };
};

export type SceneLabel = {
	/** the label's box, CSS px, relative to the canvas */
	x: number;
	y: number;
	width: number;
	height: number;
	font: string;
	size: number;
	weight: number;
	colour: string;
	text: string;
};

export type SceneFill = { d: string; colour: string; opacity: number };
export type SceneStroke = {
	d: string;
	colour: string;
	width: number;
	dash?: number[];
};

export type SceneDot = { x: number; y: number; r: number };

/** A text run drawn over the map (totals, segment pills, circle pills). */
export type SceneText = {
	x: number;
	y: number;
	size: number;
	weight: number;
	colour: string;
	text: string;
	/** paint-order stroke halo, white, like the overlay labels */
	halo?: boolean;
};

export type ExportScene = {
	/** the captured map canvas */
	canvas: { dataUrl: string; width: number; height: number };
	labels: SceneLabel[];
	fills: SceneFill[];
	strokes: SceneStroke[];
	dots: SceneDot[];
	texts: SceneText[];
	/** the footer band's lines (§4.3): title, date, RF, centre, credits */
	footer: {
		title: string;
		date: string;
		rf: string;
		centre: string;
		credits: string;
	};
	/** the map's CSS-pixel size */
	width: number;
	height: number;
};

/** The date line, locale-independent: "30 December 2026". */
export const sceneDate = (now: Date): string =>
	`${now.getDate()} ${
		[
			"January",
			"February",
			"March",
			"April",
			"May",
			"June",
			"July",
			"August",
			"September",
			"October",
			"November",
			"December",
		][now.getMonth()]
	} ${now.getFullYear()}`;

/** The selected suburb's name, else the fallback title (§4.3). */
export function sceneTitle(
	suburbs: FeatureCollection | null,
	selectedId: string | null,
): string {
	if (selectedId && suburbs) {
		const found = suburbs.features.find(
			(feature) => feature.properties?.suburbId === selectedId,
		);
		const name = found?.properties?.name;
		if (typeof name === "string" && name.length > 0) return name;
	}
	return tk("tk.fallbackTitle");
}

const visible = (element: Element, style: CSSStyleDeclaration): boolean => {
	if (style.display === "none" || style.visibility === "hidden") return false;
	if (Number.parseFloat(style.opacity || "1") < 0.1) return false;
	const rect = element.getBoundingClientRect();
	return rect.width > 0 && rect.height > 0;
};

const toPathData = (
	points: readonly { x: number; y: number }[],
	closed: boolean,
): string =>
	points
		.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
		.join(" ")
		.concat(closed ? " Z" : "");

/** The look of the measure and toolkit drawings, as explicit attributes (§4.3). */
const INK = {
	teal: "#1f7a8c", // var(--u-perimeter)
	navy: "#4a5f73", // var(--u-water)
	fillOpacity: 0.12,
} as const;

/**
 * Gather the scene. `root` (default document) and `now` are injectable for
 * tests; the measure and toolkit stores are read once, at call time.
 */
export function collectScene(opts: {
	map: SceneMap;
	/** the already-captured canvas PNG */
	canvasDataUrl: string;
	credits: string;
	suburbs: FeatureCollection | null;
	format: CoordinateFormat;
	root?: ParentNode;
	now?: Date;
}): ExportScene {
	const { map, canvasDataUrl, credits, suburbs, format } = opts;
	const root = opts.root ?? document;
	const now = opts.now ?? new Date();
	const canvas = map.getCanvas();
	const canvasRect = canvas.getBoundingClientRect();

	/* the overlay labels (§4.3's OVERLAY_LABELS set) */
	const labels: SceneLabel[] = [];
	for (const selector of OVERLAY_LABEL_SELECTORS) {
		for (const element of root.querySelectorAll(selector)) {
			const style = window.getComputedStyle(element);
			if (!visible(element, style)) continue;
			const rect = element.getBoundingClientRect();
			labels.push({
				x: rect.left - canvasRect.left,
				y: rect.top - canvasRect.top,
				width: rect.width,
				height: rect.height,
				font: style.fontFamily,
				size: Number.parseFloat(style.fontSize) || 12,
				weight: Number.parseInt(style.fontWeight, 10) || 400,
				colour: style.color,
				text: (element.textContent ?? "").trim(),
			});
		}
	}

	/* the drawings, rebuilt as vectors from the stores (§4.3) */
	const projector: Projector = {
		project: (lngLat) => {
			const p = map.project(lngLat);
			return { x: p.x, y: p.y };
		},
		viewport: {
			width: canvas.clientWidth,
			height: canvas.clientHeight,
		},
	};
	const fills: SceneFill[] = [];
	const strokes: SceneStroke[] = [];
	const dots: SceneDot[] = [];
	const texts: SceneText[] = [];

	// the measure drawings (MeasureOverlay's pure buildScene)
	const measure = buildScene(useMeasure.getState(), projector, false);
	for (const ring of measure.rings) {
		strokes.push({ d: ring.data, colour: INK.teal, width: 1.5 });
	}
	if (measure.fillPoints) {
		fills.push({
			d: `M${measure.fillPoints.replace(/ /g, " L")} Z`,
			colour: INK.teal,
			opacity: INK.fillOpacity,
		});
	}
	if (measure.lineData) {
		strokes.push({ d: measure.lineData, colour: INK.teal, width: 2 });
	}
	for (const p of measure.points) dots.push({ x: p.x, y: p.y, r: 4 });
	if (measure.centre)
		dots.push({ x: measure.centre.x, y: measure.centre.y, r: 5 });
	for (const segment of measure.segments) {
		if (!segment.shown) continue;
		texts.push({
			x: segment.x,
			y: segment.y,
			size: 11,
			weight: 600,
			colour: INK.navy,
			// the same pill the overlay draws, bearing included (§4.1)
			text: segmentLabelText(segment.lengthM, segment.bearing),
			halo: true,
		});
	}
	if (measure.total) {
		texts.push({
			x: measure.total.x,
			y: measure.total.y - 12,
			size: 12,
			weight: 700,
			colour: INK.teal,
			text: measure.total.text,
			halo: true,
		});
	}

	// the corridor ring and the profile line (the toolkit's drawings)
	const toolkit = useToolkit.getState();
	if (toolkit.corridor && toolkit.corridor.points.length >= 2) {
		const ring = corridorRing(
			toolkit.corridor.points,
			toolkit.corridor.width,
		).map(projector.project);
		fills.push({
			d: toPathData(ring, true),
			colour: INK.teal,
			opacity: INK.fillOpacity,
		});
		strokes.push({
			d: toPathData(toolkit.corridor.points.map(projector.project), false),
			colour: INK.navy,
			width: 2,
			dash: [6, 4],
		});
	}
	if (toolkit.profile && toolkit.profile.points.length >= 2) {
		strokes.push({
			d: toPathData(toolkit.profile.points.map(projector.project), false),
			colour: INK.navy,
			width: 2,
		});
	}

	return {
		canvas: {
			dataUrl: canvasDataUrl,
			width: canvas.width,
			height: canvas.height,
		},
		labels,
		fills,
		strokes,
		dots,
		texts,
		footer: buildFooter({ map, credits, suburbs, format, now }),
		width: canvasRect.width,
		height: canvasRect.height,
	};
}

/** The footer band's contents (§4.3) — shared with the print header. */
export function buildFooter(opts: {
	map: SceneMap;
	credits: string;
	suburbs: FeatureCollection | null;
	format: CoordinateFormat;
	now?: Date;
}): ExportScene["footer"] {
	const { map, credits, suburbs, format } = opts;
	const now = opts.now ?? new Date();
	const centre = map.getCenter();
	const rf = formatRf(representativeFraction(metresPerPixel(map)));
	return {
		title: sceneTitle(suburbs, useSelection.getState().selectedId),
		date: sceneDate(now),
		rf: `≈ ${rf}`,
		centre: formatPosition([centre.lng, centre.lat], format),
		credits: `${credits} · ${tk("tk.osm")}`,
	};
}
