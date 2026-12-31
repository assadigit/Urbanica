/**
 * Strategic-centre names as a DOM overlay (spec §8.6B): a secondary-weight
 * label beside each marker, trying right / left / below / above the dot.
 * Yields to the point symbols, the council names and the CBD callout
 * (registry order), and — since round 4 — to the SELECTED locality's bold
 * label: the user's locked focus outranks a static context name, so the
 * centre label moves to another slot of its marker or hides under it
 * (the owner's lane-B direction after the round-3 Melbourne collision,
 * where the bold "Melbourne" sat on "Melbourne central city"). Existing
 * centres are placed before future ones, whose labels are styled
 * distinctly through `data-status`. Whatever does not fit is not shown —
 * the key-centres list (Agent C) carries the rest on phones.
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
import type { SuburbProps } from "../../core/contracts";
import { useSelection } from "../../core/store";
import { labelAnchor } from "../../map/geometry";
import {
	measureLabel,
	placeGreedy,
	pointSlots,
	rectInsideViewport,
	selectedLabelRect,
	type Candidate,
} from "../../map/labelPlacement";
import {
	clearOwnLabels,
	labelsOf,
	placeLabel,
	PlacementFreeze,
	useOverlayUpdate,
	LANDMARKS_OWNER,
} from "../../map/overlay";
import { localityLabelsAllowed, zoomBand } from "../../map/zoomBands";
import { centrePriority, toCentrePoints } from "./index";
import { CBD_CALLOUT_OWNER } from "../central-city/Callout";
import {
	LGA_LABELS_OWNER,
	MARKERS_OWNER,
	visibleCouncilNames,
} from "../lgas/Labels";

export const CENTRE_LABELS_OWNER = "centre-labels";

/** Clears the visible dot and its white halo. */
const GAP = 11;
const MARGIN = 60;

/** The selected locality's bold label may sit this far off-canvas and still show (the locality pass's own margin). */
const SELECTED_MARGIN = 60;

export default function CentreLabels({
	centres,
	suburbs,
}: {
	centres: FeatureCollection;
	/** the localities, for the selected label's anchor; null when the file failed to load */
	suburbs: FeatureCollection | null;
}) {
	const { current: map } = useMap();
	const selectedId = useSelection((s) => s.selectedId);
	const points = useMemo(() => toCentrePoints(centres), [centres]);
	/**
	 * The selected locality's label anchor (the same interior-point anchor
	 * the locality pass places its names on), so this pass can yield to the
	 * bold label exactly. Computed here rather than read from the registry:
	 * the centre pass runs before the locality pass in every frame, so a
	 * registry rect would be one frame old exactly while the yield matters
	 * (a selection flight), and it would not exist at all when a selection
	 * changes without a camera move (the suburb is already in view).
	 */
	const selectedAnchor = useMemo(() => {
		if (!suburbs || !selectedId) return null;
		const feature = suburbs.features.find(
			(feature) =>
				((feature.properties ?? null) as SuburbProps | null)?.suburbId ===
				selectedId,
		);
		return feature
			? labelAnchor(
					feature as {
						type: string;
						geometry: { type: string; coordinates?: unknown };
					},
				)
			: null;
	}, [suburbs, selectedId]);
	const elements = useRef(new Map<string, HTMLDivElement>());
	const textSizes = useRef(new Map<string, { w: number; h: number }>());
	const freeze = useRef(new PlacementFreeze());

	const update = useCallback(() => {
		if (!map) return;
		if (freeze.current.apply(map, CENTRE_LABELS_OWNER)) return;
		clearOwnLabels(CENTRE_LABELS_OWNER);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const blocked = [
			...labelsOf(MARKERS_OWNER),
			...labelsOf(LANDMARKS_OWNER),
			...labelsOf(LGA_LABELS_OWNER),
			...labelsOf(CBD_CALLOUT_OWNER),
		];
		// The selected locality's bold label yields to nothing, so this pass
		// yields to it: no locality label renders in the overview band (not
		// even a selected one), and the label is shown only while its anchor
		// is within the locality pass's own off-canvas margin. The bold
		// element itself carries the measured size (selected text is bold,
		// and hidden elements measure zero — no yield against a label that
		// is not on screen).
		if (selectedAnchor && localityLabelsAllowed(zoomBand(map.getZoom()))) {
			const anchor = map.project(selectedAnchor);
			const onScreen =
				anchor.x > -SELECTED_MARGIN &&
				anchor.y > -SELECTED_MARGIN &&
				anchor.x < width + SELECTED_MARGIN &&
				anchor.y < height + SELECTED_MARGIN;
			const yields = selectedLabelRect(
				onScreen ? anchor : null,
				map
					.getContainer()
					.querySelector<HTMLElement>(".suburb-label.is-selected"),
			);
			if (yields) blocked.push(yields);
		}
		const candidates: { id: string; element: HTMLDivElement; anchor: [number, number]; projected: { x: number; y: number }; candidate: Candidate<string> }[] = [];
		const skipped: HTMLDivElement[] = [];
		for (const point of points) {
			const element = elements.current.get(point.id);
			if (!element) continue;
			// a council label already spells this name: no second "Frankston"
			if (visibleCouncilNames.has(point.name)) {
				skipped.push(element);
				continue;
			}
			const projected = map.project([point.lng, point.lat]);
			if (
				projected.x < -MARGIN ||
				projected.y < -MARGIN ||
				projected.x > width + MARGIN ||
				projected.y > height + MARGIN
			) {
				skipped.push(element);
				continue;
			}
			const size = measureLabel(point.id, element, textSizes.current);
			const slots = pointSlots(projected, size.w, size.h, GAP).filter((slot) =>
				rectInsideViewport(slot.rect, width, height),
			);
			if (slots.length === 0) {
				skipped.push(element);
				continue;
			}
			candidates.push({
				id: point.id,
				element,
				anchor: [point.lng, point.lat],
				projected,
				candidate: { key: point.id, priority: -centrePriority(point), slots },
			});
		}
		const placed = placeGreedy(
			candidates.map((entry) => entry.candidate),
			blocked,
		);
		freeze.current.record(
			candidates.flatMap((entry) => {
				const slot = placed.get(entry.id);
				return slot
					? [{
							element: entry.element,
							anchor: entry.anchor,
							dx: slot.point.x - entry.projected.x,
							dy: slot.point.y - entry.projected.y,
							w: slot.rect.x2 - slot.rect.x1,
							h: slot.rect.y2 - slot.rect.y1,
						}]
					: [];
			}),
		);
		for (const element of skipped) element.style.display = "none";
		for (const entry of candidates) {
			const slot = placed.get(entry.id);
			const element = entry.element;
			if (!slot) {
				element.style.display = "none";
				continue;
			}
			element.style.display = "";
			element.style.transform = `translate(-50%, -50%) translate3d(${slot.point.x}px, ${slot.point.y}px, 0)`;
			placeLabel(CENTRE_LABELS_OWNER, slot.rect);
		}
	}, [map, points, selectedAnchor]);

	useLayoutEffect(() => {
		for (const point of points) {
			const element = elements.current.get(point.id);
			if (element) measureLabel(point.id, element, textSizes.current);
		}
		// nothing shows before the first placement pass (no flash at the origin)
		for (const element of elements.current.values()) element.style.display = "none";
	}, [points]);

	useOverlayUpdate(map, update);

	// A selection can land without a camera move (the suburb is already
	// fully in view — FlyToSelection never moves then), and this pass must
	// re-run on that path too: the centre label has to move aside the moment
	// the bold label appears. Like the fonts.ready pass below, a direct
	// update() reads the last frame's registry for everything except the
	// selected label's own rect, which this pass computes fresh — and the
	// next camera move settles it either way.
	useEffect(() => {
		update();
	}, [update]);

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
		<div className="centre-labels" aria-hidden="true">
			{points.map((point) => (
				<div
					key={point.id}
					ref={(element) => {
						if (element) elements.current.set(point.id, element);
						else elements.current.delete(point.id);
					}}
					className="centre-label"
					data-centre-id={point.id}
					data-status={point.status}
				>
					{point.name}
				</div>
			))}
		</div>
	);
}
