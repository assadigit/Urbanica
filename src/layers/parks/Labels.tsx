/**
 * Park names as a DOM overlay (the Round 2 stretch item: "park names at
 * high zoom"). B's Vicmap FOI reserves ship uppercase names; they stay
 * uppercase — small letter-spaced green caps are the calm cartographic
 * treatment and no case is invented. A name shows only when its park is
 * big enough on screen (toParkLabels' minZoom — constant pixel bar at
 * every zoom, like the suburbs) and its text would sit fully inside the
 * viewport; a greedy pass then drops any name that would sit on an
 * already-placed label of ANY layer (the shared collision registry in
 * src/map/overlay.ts — suburbs, water captions and station names were
 * placed first and never yield).
 */
import type { FeatureCollection } from "geojson";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import {
	clearOwnLabels,
	headerReservedTop,
	labelFrame,
	placeLabel,
	PlacementFreeze,
	rectsOverlap,
	useOverlayUpdate,
	type LabelRect,
} from "../../map/overlay";
import { toParkLabels, type ParkLabel } from "./index";

const MARGIN = 60;

/** Text size of a label element; caches because offsetWidth is 0 while hidden. */
const measure = (
	id: string,
	element: HTMLDivElement,
	cache: Map<string, { w: number; h: number }>,
): { w: number; h: number } => {
	// cache-first (keyed by class so hover/selected bold sizes
	// cache separately): per-frame offsetWidth reads forced layout
	// every move frame and made names judder while dragging; the
	// fonts.ready pass clears the cache and re-measures
	const key = `${id}|${element.className}`;
	const cached = cache.get(key);
	if (cached) return cached;
	if (element.style.display !== "none") {
		const size = { w: element.offsetWidth, h: element.offsetHeight };
		if (size.w > 0) cache.set(key, size);
		return size;
	}
	return { w: 0, h: 0 };
};

type Candidate = {
	label: ParkLabel;
	element: HTMLDivElement;
	point: { x: number; y: number };
	/** text box on screen, from the cached measured element size */
	text: LabelRect;
	/** park bbox size on screen — the greedy priority (biggest first) */
	area: number;
};

export default function ParkLabels({
	parks,
}: {
	parks: FeatureCollection | null;
}) {
	const { current: map } = useMap();
	const labels = useMemo(() => toParkLabels(parks), [parks]);
	const elements = useRef(new Map<string, HTMLDivElement>());
	/** measured text sizes (offsetWidth is 0 while display:none) */
	const textSizes = useRef(new Map<string, { w: number; h: number }>());
	const freeze = useRef(new PlacementFreeze());

	const update = useCallback(() => {
		if (!map) return;
		if (freeze.current.apply(map, "parks")) return;
		clearOwnLabels("parks");
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const zoom = map.getZoom();

		// pass 1 — geometry only, no DOM writes
		const candidates: Candidate[] = [];
		for (const label of labels) {
			const element = elements.current.get(label.id);
			if (!element) continue;
			// the cheap gate first: parks below their zoom bar never
			// reach project() at all (a float compare for ~1400 labels)
			if (label.minZoom > zoom) {
				candidates.push({
					label,
					element,
					point: { x: 0, y: 0 },
					text: { x1: 0, y1: 0, x2: 0, y2: 0 },
					area: -1,
				});
				continue;
			}
			const point = map.project(label.anchor);
			if (
				point.x < -MARGIN ||
				point.y < -MARGIN ||
				point.x > width + MARGIN ||
				point.y > height + MARGIN
			) {
				candidates.push({
					label,
					element,
					point,
					text: { x1: 0, y1: 0, x2: 0, y2: 0 },
					area: -1,
				});
				continue;
			}
			const size = measure(label.id, element, textSizes.current);
			const text: LabelRect = {
				x1: point.x - size.w / 2,
				y1: point.y - size.h / 2,
				x2: point.x + size.w / 2,
				y2: point.y + size.h / 2,
			};
			// a name cut off by the viewport edge or showing through the
			// header reads as a bug — hide it instead of clipping it
			const inside =
				text.x1 >= 0 &&
				text.y1 >= headerReservedTop &&
				text.x2 <= width &&
				text.y2 <= height;
			const a = map.project([label.box[0], label.box[3]]);
			const b = map.project([label.box[2], label.box[1]]);
			const area = Math.abs(b.x - a.x) * Math.abs(b.y - a.y);
			candidates.push({
				label,
				element,
				point,
				text,
				area: inside ? area : -1,
			});
		}

		// pass 2 — greedy against every label already placed this frame
		// (suburbs, water, stations), then among the parks, biggest first
		const placed = [...labelFrame("parks")];
		const order = candidates
			.filter((c) => c.area >= 0)
			.sort((a, b) => b.area - a.area);
		const show = new Map<string, { x: number; y: number }>();
		for (const candidate of order) {
			if (!placed.some((rect) => rectsOverlap(candidate.text, rect))) {
				placed.push(candidate.text);
				placeLabel("parks", candidate.text);
				show.set(candidate.label.id, candidate.point);
			}
		}

		freeze.current.record(
			candidates.flatMap((candidate) =>
				show.has(candidate.label.id)
					? [{
							element: candidate.element,
							anchor: candidate.label.anchor,
							dx: 0,
							dy: 0,
							w: candidate.text.x2 - candidate.text.x1,
							h: candidate.text.y2 - candidate.text.y1,
						}]
					: [],
			),
		);
		// pass 3 — one write per element, and none at all for the
		// ~1400 parks that stay hidden (same-value style writes still
		// cost style recalculation on every pan frame)
		for (const candidate of candidates) {
			const shown = show.get(candidate.label.id);
			const display = shown ? "" : "none";
			if (candidate.element.style.display !== display)
				candidate.element.style.display = display;
			if (shown)
				candidate.element.style.transform = `translate(-50%, -50%) translate3d(${shown.x}px, ${shown.y}px, 0)`;
		}
	}, [map, labels]);

	// seed text sizes before the first map update hides elements: hidden
	// elements cannot be measured (offsetWidth is 0 while display:none),
	// and without seeded sizes the greedy pass would compare empty rects.
	// Iterating `labels` (not the ref map) re-runs the seed when the parks
	// dataset arrives and the divs mount. Effects run in declaration
	// order, so this sits above useOverlayUpdate.
	useEffect(() => {
		for (const label of labels) {
			const element = elements.current.get(label.id);
			if (element) measure(label.id, element, textSizes.current);
		}
	}, [labels]);

	useOverlayUpdate(map, update);

	// re-measure once the webfont has settled: new sizes can change who
	// collides with whom. With ~1400 labels the per-element unhide/measure
	// toggle the other overlays use would interleave 2800 layout writes
	// and reads, so the passes are batched instead: unhide everything,
	// read every size in one layout pass, restore, place again.
	useEffect(() => {
		let alive = true;
		document.fonts?.ready.then(() => {
			if (!alive) return;
			textSizes.current.clear();
			const hidden: HTMLDivElement[] = [];
			for (const label of labels) {
				const element = elements.current.get(label.id);
				if (element?.style.display === "none") {
					element.style.display = "";
					hidden.push(element);
				}
			}
			for (const label of labels) {
				const element = elements.current.get(label.id);
				if (element) measure(label.id, element, textSizes.current);
			}
			for (const element of hidden) element.style.display = "none";
			update();
		});
		return () => {
			alive = false;
		};
	}, [update, labels]);

	return (
		<div className="park-labels" aria-hidden="true">
			{labels.map((label) => (
				<div
					key={label.id}
					ref={(element) => {
						if (element) elements.current.set(label.id, element);
						else elements.current.delete(label.id);
					}}
					className="park-label"
				>
					{label.name}
				</div>
			))}
		</div>
	);
}
