/**
 * The central-city callout (spec §8.6A, CONTRACTS §5.2): a DOM pill whose
 * text is the displayed feature's own `name` and whose `data-geometry-status`
 * comes from the source — never a name the geometry does not support.
 *
 * Two kinds of anchor, exposed as `data-geometry-kind`:
 *  - "polygon": a published central-city outline (central-city-context.geojson).
 *    At the metropolitan overview the true polygon is a few pixels wide, so
 *    the pill sits beside it with a leader line ending at the geometry's own
 *    anchor — the geometry is never enlarged or moved; a dot marks the anchor
 *    while the polygon is tiny. Once the polygon is large on screen the name
 *    sits on it like an area label and the leader disappears.
 *  - "point": no outline is published this round (the Hoddle Grid Plan figure
 *    could not be verified, see docs/CONTEXT-SOURCES.md §4). The callout then
 *    anchors to the strategic-centres feature with placeType "central_city" —
 *    a sourced locality anchor (an interior point of the gazetted locality),
 *    not a boundary — and its name ("Melbourne central city") is the copy.
 *    The centre's own marker is the dot; the callout adds only pill + leader.
 *
 * Placement yields to the point symbols (registry order; since round 2 the
 * callout precedes the council names — see src/map/overlay.ts), trying
 * rings of candidate positions nearest-first. If every slot is taken the
 * primary callout still shows at its nearest slot: an invisible central
 * city would fail the overview's first job (spec §8.6), so visibility wins
 * over the no-overlap rule in that one extreme.
 */

import type { FeatureCollection } from "geojson";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";
import { useMap } from "react-map-gl/maplibre";
import {
	areaSlots,
	calloutSlots,
	leaderEnd,
	measureLabel,
	placeGreedy,
	rectInsideViewport,
	type Candidate,
	type Point,
} from "../../map/labelPlacement";
import {
	CBD_CALLOUT_OWNER,
	clearOwnLabels,
	isPlacementFrozen,
	LANDMARKS_OWNER,
	labelsOf,
	placeLabel,
	useOverlayUpdate,
} from "../../map/overlay";
import { t } from "../../i18n";
import { isPhone } from "../../map/motion";
import { MARKERS_OWNER } from "../lgas/Labels";
import { centralCityFromCentres, toCentralCityShapes } from "./index";

export { CBD_CALLOUT_OWNER } from "../../map/overlay";

/** Below this on-screen size a polygon reads as a dot and gets a leader. */
const DIRECT_LABEL_MIN = { width: 110, height: 60 };
/** Gap between the anchor and the pill. */
const GAP = 12;
/** How far the pill may travel from the anchor (rings of calloutSlots): further on desktop, where the inner cluster is crowded. */
const CALL_OUT_RINGS_PHONE = 3;
const CALL_OUT_RINGS_DESKTOP = 5;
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
	centres,
}: {
	/** the published outline(s), or null when the file is absent */
	centralCity: FeatureCollection | null;
	/** strategic centres — the fallback anchor for the central city */
	centres: FeatureCollection | null;
}) {
	const { current: map } = useMap();
	const shapes = useMemo(() => {
		const outline = toCentralCityShapes(centralCity);
		return outline.length > 0 ? outline : centralCityFromCentres(centres);
	}, [centralCity, centres]);
	const pills = useRef(new Map<string, HTMLDivElement>());
	const anchors = useRef(new Map<string, HTMLDivElement>());
	const lines = useRef(new Map<string, SVGLineElement>());
	const textSizes = useRef(new Map<string, { w: number; h: number }>());
	/** shown pill(s) from the last normal pass, for drag-frozen translation */
	const frozen = useRef<
		{
			id: string;
			anchor: [number, number];
			dx: number;
			dy: number;
			w: number;
			h: number;
			dot: boolean;
			leader: boolean;
		}[]
	>([]);

	const update = useCallback(() => {
		if (!map) return;
		// panning at constant zoom: the pill keeps its slot offset from
		// the anchor and simply translates (see PlacementFreeze)
		if (isPlacementFrozen(map)) {
			clearOwnLabels(CBD_CALLOUT_OWNER);
			for (const entry of frozen.current) {
				const point = map.project(entry.anchor);
				const x = point.x + entry.dx;
				const y = point.y + entry.dy;
				const pill = pills.current.get(entry.id);
				const anchorDot = anchors.current.get(entry.id);
				const line = lines.current.get(entry.id);
				if (!pill) continue;
				pill.style.display = "";
				pill.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${y}px, 0)`;
				if (anchorDot) {
					anchorDot.style.display = entry.dot && entry.leader ? "" : "none";
					if (entry.dot)
						anchorDot.style.transform = `translate(-50%, -50%) translate3d(${point.x}px, ${point.y}px, 0)`;
				}
				if (line) {
					if (entry.leader) {
						const end = leaderEnd(
							{ rect: { x1: x - entry.w / 2, y1: y - entry.h / 2, x2: x + entry.w / 2, y2: y + entry.h / 2 }, point: { x, y }, rank: 0 },
							point,
						);
						line.style.display = "";
						line.setAttribute("x1", String(point.x));
						line.setAttribute("y1", String(point.y));
						line.setAttribute("x2", String(end.x));
						line.setAttribute("y2", String(end.y));
					} else {
						line.style.display = "none";
					}
				}
				placeLabel(CBD_CALLOUT_OWNER, {
					x1: x - entry.w / 2,
					y1: y - entry.h / 2,
					x2: x + entry.w / 2,
					y2: y + entry.h / 2,
				});
			}
			return;
		}
		clearOwnLabels(CBD_CALLOUT_OWNER);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		// round 2: the callout precedes the council names (it is the second
		// half of the central-city marker and must sit beside its target), so
		// it yields to the point symbols only
		const blocked = [...labelsOf(MARKERS_OWNER), ...labelsOf(LANDMARKS_OWNER)];

		const entries: {
			id: string;
			point: Point;
			candidate: Candidate<string>;
			/** leader mode: a point anchor, or a polygon too small to label directly */
			leader: boolean;
			/** the dot on the anchor exists for polygons only (points have their marker) */
			dot: boolean;
		}[] = [];
		const hidden: { id: string; onScreen: boolean; dot: boolean }[] = [];
		for (const shape of shapes) {
			const pill = pills.current.get(shape.id);
			if (!pill || !shape.anchor) continue;
			const point = map.project(shape.anchor);
			const onScreen =
				point.x > -MARGIN &&
				point.y > -MARGIN &&
				point.x < width + MARGIN &&
				point.y < height + MARGIN;
			const dot = shape.kind === "polygon";
			if (!onScreen) {
				hidden.push({ id: shape.id, onScreen: false, dot });
				continue;
			}
			const size = measureLabel(shape.id, pill, textSizes.current);
			const box = shape.box ? px(map, shape.box) : { width: 0, height: 0 };
			const leader =
				shape.kind === "point" ||
				box.width < DIRECT_LABEL_MIN.width ||
				box.height < DIRECT_LABEL_MIN.height;
			const slots = (leader
				? calloutSlots(
						point,
						size.w,
						size.h,
						GAP,
						isPhone() ? CALL_OUT_RINGS_PHONE : CALL_OUT_RINGS_DESKTOP,
					)
				: areaSlots(point, size.w, size.h)
			).filter((slot) => rectInsideViewport(slot.rect, width, height));
			if (slots.length === 0) {
				hidden.push({ id: shape.id, onScreen: true, dot });
				continue;
			}
			entries.push({
				id: shape.id,
				point,
				candidate: { key: shape.id, priority: -shape.order, slots },
				leader,
				dot,
			});
		}

		const placed = placeGreedy(
			entries.map((entry) => entry.candidate),
			blocked,
		);
		// the primary feature never disappears: fall back to its nearest slot
		const primary = entries[0];
		if (primary && !placed.has(primary.id))
			placed.set(primary.id, primary.candidate.slots[0]);

		for (const { id, onScreen, dot } of hidden) {
			const pill = pills.current.get(id);
			const anchorDot = anchors.current.get(id);
			const line = lines.current.get(id);
			if (pill) pill.style.display = "none";
			if (line) line.style.display = "none";
			if (anchorDot) anchorDot.style.display = onScreen && dot ? "" : "none";
		}
		for (const entry of entries) {
			const slot = placed.get(entry.id);
			if (!slot) continue;
			const pill = pills.current.get(entry.id);
			const anchorDot = anchors.current.get(entry.id);
			const line = lines.current.get(entry.id);
			if (!pill) continue;
			pill.style.display = "";
			pill.style.transform = `translate(-50%, -50%) translate3d(${slot.point.x}px, ${slot.point.y}px, 0)`;
			if (anchorDot) {
				anchorDot.style.display = entry.dot && entry.leader ? "" : "none";
				if (entry.dot)
					anchorDot.style.transform = `translate(-50%, -50%) translate3d(${entry.point.x}px, ${entry.point.y}px, 0)`;
			}
			if (line) {
				if (entry.leader) {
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
		frozen.current = entries.flatMap((entry) => {
			const slot = placed.get(entry.id);
			const shape = shapes.find((s) => s.id === entry.id);
			return slot && shape?.anchor
				? [{
						id: entry.id,
						anchor: shape.anchor,
						dx: slot.point.x - entry.point.x,
						dy: slot.point.y - entry.point.y,
						w: slot.rect.x2 - slot.rect.x1,
						h: slot.rect.y2 - slot.rect.y1,
						dot: entry.dot,
						leader: entry.leader,
					}]
				: [];
		});
	}, [map, shapes]);

	// seed text sizes before the first update hides the pills
	useLayoutEffect(() => {
		for (const shape of shapes) {
			const pill = pills.current.get(shape.id);
			if (pill) measureLabel(shape.id, pill, textSizes.current);
		}
		// nothing shows before the first placement pass (no flash at the origin)
		for (const element of pills.current.values()) element.style.display = "none";
	}, [shapes]);

	useOverlayUpdate(map, update);

	useEffect(() => {
		let alive = true;
		document.fonts?.ready.then(() => {
			if (!alive) return;
			textSizes.current.clear();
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
				<title>{t("map.leader")}</title>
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
					data-geometry-kind={shape.kind}
					data-context-id={shape.id}
				>
					{shape.name}
				</div>
			))}
		</div>
	);
}
