/**
 * Central precinct names (spec §8.6C), revealed with the detail band
 * (z ≥ 13) inside central Melbourne only. Distinct from locality and
 * council names (small letter-spaced caps in the precinct accent). Yields
 * to every earlier pass through the registry; absent data means no labels.
 */

import type { FeatureCollection } from "geojson";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import {
	areaSlots,
	measureLabel,
	placeGreedy,
	pointSlots,
	rectInsideViewport,
	type Candidate,
} from "../../map/labelPlacement";
import {
	clearOwnLabels,
	labelFrame,
	placeLabel,
	PlacementFreeze,
	useOverlayUpdate,
} from "../../map/overlay";
import { zoomBand } from "../../map/zoomBands";
import { toPrecinctLabels } from "./index";

export const PRECINCT_LABELS_OWNER = "precincts";
const MARGIN = 60;

export default function PrecinctLabels({
	precincts,
}: {
	precincts: FeatureCollection;
}) {
	const { current: map } = useMap();
	const labels = useMemo(() => toPrecinctLabels(precincts), [precincts]);
	const elements = useRef(new Map<string, HTMLDivElement>());
	const textSizes = useRef(new Map<string, { w: number; h: number }>());
	const freeze = useRef(new PlacementFreeze());

	const update = useCallback(() => {
		if (!map) return;
		if (freeze.current.apply(map, PRECINCT_LABELS_OWNER)) return;
		clearOwnLabels(PRECINCT_LABELS_OWNER);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		if (zoomBand(map.getZoom()) !== "detail") {
			for (const element of elements.current.values())
				if (element.style.display !== "none") element.style.display = "none";
			freeze.current.record([]);
			return;
		}
		const candidates: { id: string; element: HTMLDivElement; anchor: [number, number]; projected: { x: number; y: number }; candidate: Candidate<string> }[] = [];
		const skipped: HTMLDivElement[] = [];
		for (const label of labels) {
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
			const slots = (label.kind === "point"
				? pointSlots(point, size.w, size.h, 8)
				: areaSlots(point, size.w, size.h)
			).filter((slot) => rectInsideViewport(slot.rect, width, height));
			if (slots.length === 0) {
				skipped.push(element);
				continue;
			}
			candidates.push({
				id: label.id,
				element,
				anchor: label.anchor,
				projected: point,
				candidate: { key: label.id, priority: -label.order, slots },
			});
		}
		const placed = placeGreedy(
			candidates.map((entry) => entry.candidate),
			labelFrame(PRECINCT_LABELS_OWNER),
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
			placeLabel(PRECINCT_LABELS_OWNER, slot.rect);
		}
	}, [map, labels]);

	useLayoutEffect(() => {
		for (const label of labels) {
			const element = elements.current.get(label.id);
			if (element) measureLabel(label.id, element, textSizes.current);
		}
		// nothing shows before the first placement pass (no flash at the origin)
		for (const element of elements.current.values()) element.style.display = "none";
	}, [labels]);

	useOverlayUpdate(map, update);

	return (
		<div className="precinct-labels" aria-hidden="true">
			{labels.map((label) => (
				<div
					key={label.id}
					ref={(element) => {
						if (element) elements.current.set(label.id, element);
						else elements.current.delete(label.id);
					}}
					className="precinct-label"
					data-precinct-id={label.id}
					style={{ display: "none" }}
				>
					{label.name}
				</div>
			))}
		</div>
	);
}
