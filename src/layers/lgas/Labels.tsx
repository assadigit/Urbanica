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
 *    councils at the metropolitan overview) tries rings of slots further
 *    out, nearest first. No leader hairlines are drawn: at overview zooms
 *    they read as random diagonal glitches crossing neighbouring councils
 *    (owner report, Dec 2026), so a displaced name simply sits near home;
 *  - the council picked in the index is always shown, bold and larger,
 *    at any zoom, so the highlighted area is named where it is found;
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
	PlacementFreeze,
	useOverlayUpdate,
	LANDMARKS_OWNER,
} from "../../map/overlay";
import {
	areaSlots,
	calloutSlots,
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
import { isPhone } from "../../map/motion";
import { useCouncilSelection } from "../../core/store";
import { toLgaLabels } from "./index";

/** Registry owner of this pass (first label pass; see src/map/overlay.ts). */
export const LGA_LABELS_OWNER = "lgas";
/** Registry owner of the point-symbol pass placed before every label. */
export const MARKERS_OWNER = "markers";

const MARGIN = 60;
/** Gap between a displaced council name and its anchor before the leader slots start. */
const LEADER_GAP = 14;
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
	const selectedLgaId = useCouncilSelection((s) => s.selectedLgaId);
	const labels = useMemo(() => toLgaLabels(lgas), [lgas]);
	const elements = useRef(new Map<string, HTMLDivElement>());
	/** measured text sizes (offsetWidth is 0 while display:none) */
	const textSizes = useRef(new Map<string, { w: number; h: number }>());
	const freeze = useRef(new PlacementFreeze());

	const update = useCallback(() => {
		if (!map) return;
		if (freeze.current.apply(map, LGA_LABELS_OWNER)) return;
		// reclaim this layer's rectangles before placing this frame
		clearOwnLabels(LGA_LABELS_OWNER);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const zoom = map.getZoom();
		const band = zoomBand(zoom);
		const allowed = councilLabelsAllowed(band);
		if (!allowed && !selectedLgaId) {
			for (const element of elements.current.values()) hide(element);
			freeze.current.record([]);
			return;
		}
		const emphasis = councilEmphasis(zoom);
		const opacity = emphasis.toFixed(2);
		const dim = band === "transition";
		// point symbols and the central-city callout (placed before this pass
		// since round 2: the pill must sit beside its target); never another label
		const blocked = [
			...labelsOf(MARKERS_OWNER),
			...labelsOf(LANDMARKS_OWNER),
			...labelsOf(CBD_CALLOUT_OWNER),
		];
		visibleCouncilNames.clear();

		// pass 1 — candidates: geometry and text sizes, no visibility writes
		const entries: {
			id: string;
			name: string;
			element: HTMLDivElement;
			/** the council's interior anchor on screen (the leader line's start) */
			anchor: { x: number; y: number };
			geoAnchor: [number, number];
			candidate: Candidate<string>;
		}[] = [];
		const skipped: HTMLDivElement[] = [];
		for (const label of labels) {
			if (!allowed && label.id !== selectedLgaId) { const el = elements.current.get(label.id); if (el) skipped.push(el); continue; }
			const element = elements.current.get(label.id);
			if (!element || !label.anchor) continue;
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
			const size = measureLabel(label.id, element, textSizes.current);
			// the seven area slots first; then rings of outer slots, so a small crowded council can still be named near home (no leader hairline: see header)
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
			const isSelected = label.id === selectedLgaId;
			entries.push({
				id: label.id,
				name: label.name,
				element,
				anchor: point,
				geoAnchor: label.anchor,
				candidate: {
					key: label.id,
					priority: isSelected ? Number.MAX_SAFE_INTEGER : box.width * box.height,
					slots,
				},
			});
		}

		// pass 2 — greedy: biggest council first, first free slot wins
		const placed = placeGreedy(
			entries.map((entry) => entry.candidate),
			blocked,
		);

		freeze.current.record(
			entries.flatMap((entry) => {
				const slot = placed.get(entry.id);
				return slot
					? [{
							element: entry.element,
							anchor: entry.geoAnchor,
							dx: slot.point.x - entry.anchor.x,
							dy: slot.point.y - entry.anchor.y,
							w: slot.rect.x2 - slot.rect.x1,
							h: slot.rect.y2 - slot.rect.y1,
						}]
					: [];
			}),
		);
		// pass 3 — one write per element (31 elements: no write cache needed)
		for (const element of skipped) hide(element);
		for (const entry of entries) {
			const slot = placed.get(entry.id);
			const element = entry.element;
			if (!slot) {
				hide(element);
				continue;
			}
			element.style.display = "";
			element.style.transform = `translate(-50%, -50%) translate3d(${slot.point.x}px, ${slot.point.y}px, 0)`;
			const isSelected = entry.id === selectedLgaId;
			element.style.opacity = isSelected ? "1" : opacity;
			element.classList.toggle("is-dim", dim && !isSelected);
			element.classList.toggle("is-selected", isSelected);
			visibleCouncilNames.add(entry.name);
			// publish for every later pass (CBD callout, centre names, localities…)
			placeLabel(LGA_LABELS_OWNER, slot.rect);
		}
	}, [map, labels, selectedLgaId]);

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
			textSizes.current.clear();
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
			{labels.map((label) => (
				<div
					key={label.id}
					ref={(element) => {
						if (element) elements.current.set(label.id, element);
						else elements.current.delete(label.id);
					}}
					className={label.id === selectedLgaId ? "lga-label is-selected" : "lga-label"}
					data-lga-id={label.id}
				>
					{label.name}
				</div>
			))}
		</div>
	);
}
