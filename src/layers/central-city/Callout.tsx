/**
 * The central-city callout (spec §8.6A, CONTRACTS §5.2): a DOM pill whose
 * text is the displayed feature's `name` ("Hoddle Grid (CBD core)" or
 * "Melbourne Central City (indicative extent)" — whatever the data says)
 * with `data-geometry-status` from the source. At the metropolitan overview
 * the true polygon is a few pixels wide, so the pill sits beside it with a
 * leader line ending at the geometry's own anchor — the geometry is never
 * enlarged or moved. Once the polygon is large on screen the name sits on it
 * like an area label and the leader disappears.
 *
 * Placement yields to the point symbols and the council names (registry
 * order), trying rings of candidate positions nearest-first. If every slot
 * is taken the primary callout still shows at its nearest slot: an
 * invisible central city would fail the overview's first job (spec §8.6),
 * so visibility wins over the no-overlap rule in that one extreme.
 */

import type { FeatureCollection } from "geojson";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import {
	calloutSlots,
	areaSlots,
	leaderEnd,
	measureLabel,
	placeGreedy,
	rectInsideViewport,
	type Candidate,
	type Point,
} from "../../map/labelPlacement";
import {
	clearOwnLabels,
	labelsOf,
	placeLabel,
	useOverlayUpdate,
} from "../../map/overlay";
import { toCentralCityShapes } from "./index";
import { LGA_LABELS_OWNER, MARKERS_OWNER } from "../lgas/Labels";

export const CBD_CALLOUT_OWNER = "cbd";

/** Below this on-screen size the polygon reads as a dot and gets a leader. */
const DIRECT_LABEL_MIN = { width: 110, height: 60 };
/** Gap between the anchor and the pill. */
const GAP = 12;
const MARGIN = 80;

const px = (
	map: { project: (p: [number, number]) => { x: number; y: number } },
	box: [number, number, number, number],
) => {
	const a = map.project([box[0], box[1]]);
	const b = map.project([box[2], box[3]]);
	return { width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
};

export default function CbdCallout({
	centralCity,
}: {
	centralCity: FeatureCollection;
}) {
	const { current: map } = useMap();
	const shapes = useMemo(() => toCentralCityShapes(centralCity), [centralCity]);
	const pills = useRef(new Map<string, HTMLDivElement>());
	const anchors = useRef(new Map<string, HTMLDivElement>());
	const lines = useRef(new Map<string, SVGLineElement>());
	const textSizes = useRef(new Map<string, { w: number; h: number }>());

	const update = useCallback(() => {
		if (!map) return;
		clearOwnLabels(CBD_CALLOUT_OWNER);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const blocked = [...labelsOf(MARKERS_OWNER), ...labelsOf(LGA_LABELS_OWNER)];

		const entries: {
			id: string;
			point: Point;
			candidate: Candidate<string>;
			tiny: boolean;
		}[] = [];
		const hidden: { id: string; onScreen: boolean }[] = [];
		for (const shape of shapes) {
			const pill = pills.current.get(shape.id);
			if (!pill || !shape.anchor) continue;
			const point = map.project(shape.anchor);
			const onScreen =
				point.x > -MARGIN &&
				point.y > -MARGIN &&
				point.x < width + MARGIN &&
				point.y < height + MARGIN;
			if (!onScreen) {
				hidden.push({ id: shape.id, onScreen: false });
				continue;
			}
			const size = measureLabel(shape.id, pill, textSizes.current);
			const box = shape.box ? px(map, shape.box) : { width: 0, height: 0 };
			const tiny =
				box.width < DIRECT_LABEL_MIN.width || box.height < DIRECT_LABEL_MIN.height;
			const slots = (tiny
				? calloutSlots(point, size.w, size.h, GAP)
				: areaSlots(point, size.w, size.h)
			).filter((slot) => rectInsideViewport(slot.rect, width, height));
			if (slots.length === 0) {
				hidden.push({ id: shape.id, onScreen: true });
				continue;
			}
			entries.push({
				id: shape.id,
				point,
				candidate: { key: shape.id, priority: -shape.order, slots },
				tiny,
			});
		}

		const placed = placeGreedy(
			entries.map((entry) => entry.candidate),
			blocked,
		);
		// the primary feature never disappears: fall back to its nearest slot
		const primary = entries[0];
		if (primary && !placed.has(primary.id)) placed.set(primary.id, primary.candidate.slots[0]);

		for (const { id, onScreen } of hidden) {
			const pill = pills.current.get(id);
			const anchorDot = anchors.current.get(id);
			const line = lines.current.get(id);
			if (pill) pill.style.display = "none";
			if (line) line.style.display = "none";
			if (anchorDot) anchorDot.style.display = onScreen ? "" : "none";
		}
		for (const entry of entries) {
			const slot = placed.get(entry.id);
			if (!slot) continue;
			const pill = pills.current.get(entry.id);
			const anchorDot = anchors.current.get(entry.id);
			const line = lines.current.get(entry.id);
			if (!pill) continue;
			pill.style.display = "";
			pill.style.transform = `translate(-50%, -50%) translate(${slot.point.x}px, ${slot.point.y}px)`;
			// the dot marks the true geometry whenever the polygon is tiny
			if (anchorDot) anchorDot.style.display = entry.tiny ? "" : "none";
			if (anchorDot) anchorDot.style.transform = `translate(-50%, -50%) translate(${entry.point.x}px, ${entry.point.y}px)`;
			if (line) {
				if (entry.tiny) {
					const end = leaderEnd(slot, entry.point);
					line.style.display = "";
					line.setAttribute("x1", String(entry.point.x));
					line.setAttribute("y1", String(entry.point.y));
					line.setAttribute("x2", String(end.x));
					line.setAttribute("y2", String(end.y));
				} else {
					line.style.display = "none";
				}
			}
			placeLabel(CBD_CALLOUT_OWNER, slot.rect);
		}
	}, [map, shapes]);

	// seed text sizes before the first update hides the pills
	useEffect(() => {
		for (const shape of shapes) {
			const pill = pills.current.get(shape.id);
			if (pill) measureLabel(shape.id, pill, textSizes.current);
		}
	}, [shapes]);

	useOverlayUpdate(map, update);

	useEffect(() => {
		let alive = true;
		document.fonts?.ready.then(() => {
			if (!alive) return;
			const hidden: HTMLDivElement[] = [];
			for (const [id, pill] of pills.current) {
				if (pill.style.display === "none") {
					pill.style.display = "";
					hidden.push(pill);
				}
				measureLabel(id, pill, textSizes.current);
			}
			for (const pill of hidden) pill.style.display = "none";
			update();
		});
		return () => {
			alive = false;
		};
	}, [update]);

	return (
		<div className="cbd-callout-layer" aria-hidden="true">
			<svg
				className="cbd-leader"
				width="100%"
				height="100%"
				aria-hidden="true"
				focusable="false"
			>
				<title>Leader line to the central-city outline</title>
				{shapes.map((shape) => (
					<line
						key={shape.id}
						ref={(element) => {
							if (element) lines.current.set(shape.id, element);
							else lines.current.delete(shape.id);
						}}
						className="cbd-leader-line"
						style={{ display: "none" }}
					/>
				))}
			</svg>
			{shapes.map((shape) => (
				<div
					key={`anchor-${shape.id}`}
					ref={(element) => {
						if (element) anchors.current.set(shape.id, element);
						else anchors.current.delete(shape.id);
					}}
					className="cbd-anchor"
					style={{ display: "none" }}
				/>
			))}
			{shapes.map((shape) => (
				<div
					key={shape.id}
					ref={(element) => {
						if (element) pills.current.set(shape.id, element);
						else pills.current.delete(shape.id);
					}}
					className="cbd-callout"
					data-geometry-status={shape.geometryStatus}
					data-context-id={shape.id}
				>
					{shape.name}
				</div>
			))}
		</div>
	);
}
