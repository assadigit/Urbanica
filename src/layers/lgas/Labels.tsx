/**
 * Council names as a DOM overlay (spec §8.1): the primary area labels of
 * the metropolitan overview, independent of SuburbLabels and never derived
 * from locality names. No glyph server — plain divs over the canvas in the
 * project font stack.
 *
 * Placement is collision-aware and deterministic:
 *  - the anchor is the interior point of the council farthest from its
 *    boundary (labelAnchor), never a raw centroid;
 *  - each name may sit centred on the anchor or one text height above or
 *    below it (areaSlots), so crowded inner councils can share the cluster;
 *  - a greedy pass places the largest on-screen council first and drops any
 *    name whose every slot would sit on an already-placed label;
 *  - a council whose seven area slots are all taken (the small inner
 *    councils at the metropolitan overview) tries rings of leader slots
 *    further out, nearest first, and a hairline leader from its anchor to
 *    the name keeps the association readable (round-2 stretch: ≥ 29 names
 *    at 1280×800 without shrinking the type);
 *  - this pass yields to no other council or locality name: only to the
 *    point symbols (centre dots and the CBD anchor) and — since round 2 —
 *    to the central-city callout placed just before it (the pill must sit
 *    beside its target; src/map/overlay.ts). A name never covers a marker.
 *
 * Zoom bands (src/map/zoomBands.ts): shown in the overview band at full
 * emphasis, fading linearly through the transition band (`is-dim`), hidden
 * from the locality band up where locality names are primary. The fade is a
 * function of the camera position, so it needs no animation and is identical
 * under prefers-reduced-motion.
 *
 * The selected council (src/map/councilSelection.ts, spec §4) is the one
 * exception: its name is always placed — also in the locality band, where a
 * council fly-to usually ends — at full emphasis on a white backing
 * (`is-selected`), so the highlight reads after the camera has settled.
 *
 * Nothing here forces all 31 names onto a phone: whatever does not fit is
 * simply not shown, and the council index (Agent C) lists the rest.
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
	CBD_CALLOUT_OWNER,
	clearOwnLabels,
	labelsOf,
	placeLabel,
	useOverlayUpdate,
} from "../../map/overlay";
import {
	areaSlots,
	calloutSlots,
	leaderEnd,
	measureLabel,
	placeGreedy,
	rectInsideViewport,
	type Candidate,
	type Slot,
} from "../../map/labelPlacement";
import {
	zoomBand,
	councilEmphasis,
	councilLabelsAllowed,
} from "../../map/zoomBands";
import { useCouncilSelection } from "../../map/councilSelection";
import { isPhone } from "../../map/motion";
import { toLgaLabels } from "./index";

/** Registry owner of this pass (first label pass; see src/map/overlay.ts). */
export const LGA_LABELS_OWNER = "lgas";
/** Registry owner of the point-symbol pass placed before every label. */
export const MARKERS_OWNER = "markers";

const MARGIN = 60;
/** Gap between a displaced council name and its anchor before the leader slots start. */
const LEADER_GAP = 14;
/** How many area slots a name tries before it falls back to leader slots (areaSlots). */
const AREA_SLOT_COUNT = 7;
/** Leader rings a name may use: two on a phone (names stay near home), five on desktop. */
const LEADER_RINGS_PHONE = 2;
const LEADER_RINGS_DESKTOP = 3;

/**
 * Names shown by the last council pass. Centre labels of the same name are
 * then dropped (a "Frankston" activity-centre label beside the "Frankston"
 * council label reads as a duplicate).
 */
export const visibleCouncilNames = new Set<string>();

/** The label polygon's bbox size on screen — the greedy priority. */
const px = (
	map: { project: (p: [number, number]) => { x: number; y: number } },
	box: [number, number, number, number],
) => {
	const a = map.project([box[0], box[1]]);
	const b = map.project([box[2], box[3]]);
	return { width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
};

const hide = (element: HTMLDivElement): void => {
	if (element.style.display !== "none") element.style.display = "none";
};

export default function LgaLabels({ lgas }: { lgas: FeatureCollection }) {
	const { current: map } = useMap();
	const labels = useMemo(() => toLgaLabels(lgas), [lgas]);
	const selectedLgaId = useCouncilSelection((s) => s.selectedLgaId);
	const elements = useRef(new Map<string, HTMLDivElement>());
	const leaders = useRef(new Map<string, SVGLineElement>());
	/** measured text sizes (offsetWidth is 0 while display:none) */
	const textSizes = useRef(new Map<string, { w: number; h: number }>());

	const update = useCallback(() => {
		if (!map) return;
		// reclaim this layer's rectangles before placing this frame
		clearOwnLabels(LGA_LABELS_OWNER);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const zoom = map.getZoom();
		const band = zoomBand(zoom);
		const allowed = councilLabelsAllowed(band);
		// whatever the last frame showed is gone once this frame starts: in the
		// locality band only the selected name may remain, so a centre label of
		// the same name ("Frankston") is free to show again
		visibleCouncilNames.clear();
		if (!allowed && !selectedLgaId) {
			for (const element of elements.current.values()) hide(element);
			for (const line of leaders.current.values()) line.style.display = "none";
			return;
		}
		const emphasis = councilEmphasis(zoom);
		const opacity = emphasis.toFixed(2);
		const dim = band === "transition";
		// point symbols and the central-city callout (placed before this pass
		// since round 2: the pill must sit beside its target); never another label
		const blocked = [
			...labelsOf(MARKERS_OWNER),
			...labelsOf(CBD_CALLOUT_OWNER),
		];

		// pass 1 — candidates: geometry and text sizes, no visibility writes
		const entries: {
			id: string;
			name: string;
			element: HTMLDivElement;
			/** the council's interior anchor on screen (the leader line's start) */
			anchor: { x: number; y: number };
			candidate: Candidate<string>;
		}[] = [];
		const skipped: HTMLDivElement[] = [];
		for (const label of labels) {
			const element = elements.current.get(label.id);
			if (!element || !label.anchor) continue;
			// outside the council bands only the selected name is placed
			const isSelected = label.id === selectedLgaId;
			if (!allowed && !isSelected) {
				skipped.push(element);
				continue;
			}
			// the white backing changes the text box: measure it under its own key
			element.classList.toggle("is-selected", isSelected);
			const point = map.project(label.anchor);
			if (
				point.x < -MARGIN ||
				point.y < -MARGIN ||
				point.x > width + MARGIN ||
				point.y > height + MARGIN
			) {
				skipped.push(element);
				continue;
			}
			// the white backing changes the text box: measure it under its own key.
			// A hidden element cannot be measured (offsetWidth is 0 while
			// display:none) and in the locality band this name was hidden before
			// it was selected — show it for the measurement only, so the first
			// frame after a reduced-motion jump places a real rectangle; pass 3
			// writes the final visibility either way.
			const wasHidden = element.style.display === "none";
			if (isSelected && wasHidden) element.style.display = "";
			const size = measureLabel(
				isSelected ? `${label.id}#selected` : label.id,
				element,
				textSizes.current,
			);
			if (isSelected && wasHidden) element.style.display = "none";
			// the seven area slots first; then rings of leader slots (the
			// CBD callout's geometry), so a small crowded council can still
			// be named — with a hairline back to its anchor
			const slots: Slot[] = [
				...areaSlots(point, size.w, size.h),
				...calloutSlots(
					point,
					size.w,
					size.h,
					LEADER_GAP,
					isPhone() ? LEADER_RINGS_PHONE : LEADER_RINGS_DESKTOP,
				),
			]
				.map((slot, rank) => ({ ...slot, rank }))
				.filter((slot) => rectInsideViewport(slot.rect, width, height));
			if (slots.length === 0) {
				skipped.push(element);
				continue;
			}
			const box = label.box ? px(map, label.box) : { width: 0, height: 0 };
			entries.push({
				id: label.id,
				name: label.name,
				element,
				anchor: point,
				candidate: {
					key: label.id,
					priority: box.width * box.height,
					slots,
				},
			});
		}

		// pass 2 — greedy: biggest council first, first free slot wins
		const placed = placeGreedy(
			entries.map((entry) => entry.candidate),
			blocked,
		);

		// pass 3 — one write per element (31 elements: no write cache needed)
		for (const element of skipped) hide(element);
		for (const line of leaders.current.values()) line.style.display = "none";
		for (const entry of entries) {
			const slot = placed.get(entry.id);
			const element = entry.element;
			const line = leaders.current.get(entry.id);
			if (!slot) {
				hide(element);
				continue;
			}
			const isSelected = entry.id === selectedLgaId;
			element.style.display = "";
			element.style.transform = `translate(-50%, -50%) translate(${slot.point.x}px, ${slot.point.y}px)`;
			element.style.opacity = isSelected ? "1" : opacity;
			element.classList.toggle("is-selected", isSelected);
			element.classList.toggle("is-dim", dim && !isSelected);
			visibleCouncilNames.add(entry.name);
			// a name in a leader slot (beyond the seven area slots) gets its
			// hairline from the anchor to the near edge of the text
			if (line) {
				if (slot.rank >= AREA_SLOT_COUNT) {
					const end = leaderEnd(slot, entry.anchor);
					line.style.display = "";
					line.setAttribute("x1", String(entry.anchor.x));
					line.setAttribute("y1", String(entry.anchor.y));
					line.setAttribute("x2", String(end.x));
					line.setAttribute("y2", String(end.y));
				} else {
					line.style.display = "none";
				}
			}
			// publish for every later pass (CBD callout, centre names, localities…)
			placeLabel(LGA_LABELS_OWNER, slot.rect);
		}
	}, [map, labels, selectedLgaId]);

	// a selection change re-places the names without a map move
	useEffect(() => {
		update();
	}, [update]);

	// seed text sizes before the first map update hides elements: hidden
	// elements cannot be measured (offsetWidth is 0 while display:none), and
	// without seeded sizes the greedy pass would compare empty rects. Effects
	// run in declaration order, so this sits above useOverlayUpdate.
	useLayoutEffect(() => {
		for (const label of labels) {
			const element = elements.current.get(label.id);
			if (element) measureLabel(label.id, element, textSizes.current);
		}
		// nothing shows before the first placement pass (no flash at the origin)
		for (const element of elements.current.values())
			element.style.display = "none";
	}, [labels]);

	useOverlayUpdate(map, update);

	// re-measure once the webfont has settled; unhide briefly so sizes are
	// real, then restore and place again
	useEffect(() => {
		let alive = true;
		document.fonts?.ready.then(() => {
			if (!alive) return;
			const hidden: HTMLDivElement[] = [];
			for (const [id, element] of elements.current) {
				if (element.style.display === "none") {
					element.style.display = "";
					hidden.push(element);
				}
				measureLabel(id, element, textSizes.current);
			}
			for (const element of hidden) element.style.display = "none";
			update();
		});
		return () => {
			alive = false;
		};
	}, [update]);

	return (
		<div className="lga-labels" aria-hidden="true">
			<svg
				className="lga-leaders"
				width="100%"
				height="100%"
				aria-hidden="true"
				focusable="false"
			>
				{labels.map((label) => (
					<line
						key={label.id}
						ref={(element) => {
							if (element) leaders.current.set(label.id, element);
							else leaders.current.delete(label.id);
						}}
						className="lga-leader-line"
						style={{ display: "none" }}
					/>
				))}
			</svg>
			{labels.map((label) => (
				<div
					key={label.id}
					ref={(element) => {
						if (element) elements.current.set(label.id, element);
						else elements.current.delete(label.id);
					}}
					className="lga-label"
					data-lga-id={label.id}
					data-selected={label.id === selectedLgaId ? "true" : undefined}
				>
					{label.name}
				</div>
			))}
		</div>
	);
}
