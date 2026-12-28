/**
 * Strategic-centre names as a DOM overlay (spec §8.6B): a secondary-weight
 * label beside each marker, trying right / left / below / above the dot.
 * Yields to the point symbols, the council names and the CBD callout
 * (registry order); existing centres are placed before future ones, whose
 * labels are styled distinctly through `data-status`. Whatever does not fit
 * is not shown — the key-centres list (Agent C) carries the rest on phones.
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
	measureLabel,
	placeGreedy,
	pointSlots,
	rectInsideViewport,
	type Candidate,
} from "../../map/labelPlacement";
import {
	clearOwnLabels,
	labelsOf,
	placeLabel,
	useOverlayUpdate,
} from "../../map/overlay";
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

export default function CentreLabels({
	centres,
}: {
	centres: FeatureCollection;
}) {
	const { current: map } = useMap();
	const points = useMemo(() => toCentrePoints(centres), [centres]);
	const elements = useRef(new Map<string, HTMLDivElement>());
	const textSizes = useRef(new Map<string, { w: number; h: number }>());

	const update = useCallback(() => {
		if (!map) return;
		clearOwnLabels(CENTRE_LABELS_OWNER);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const blocked = [
			...labelsOf(MARKERS_OWNER),
			...labelsOf(LGA_LABELS_OWNER),
			...labelsOf(CBD_CALLOUT_OWNER),
		];
		const candidates: { id: string; element: HTMLDivElement; candidate: Candidate<string> }[] = [];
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
				candidate: { key: point.id, priority: -centrePriority(point), slots },
			});
		}
		const placed = placeGreedy(
			candidates.map((entry) => entry.candidate),
			blocked,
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
			element.style.transform = `translate(-50%, -50%) translate(${slot.point.x}px, ${slot.point.y}px)`;
			placeLabel(CENTRE_LABELS_OWNER, slot.rect);
		}
	}, [map, points]);

	useLayoutEffect(() => {
		for (const point of points) {
			const element = elements.current.get(point.id);
			if (element) measureLabel(point.id, element, textSizes.current);
		}
		// nothing shows before the first placement pass (no flash at the origin)
		for (const element of elements.current.values()) element.style.display = "none";
	}, [points]);

	useOverlayUpdate(map, update);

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
