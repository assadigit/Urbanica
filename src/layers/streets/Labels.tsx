/**
 * Street names as a DOM overlay, along the streets themselves (the Round
 * 2 stretch item). No new data is downloaded: the names come from the
 * street tiles already on screen, read back through
 * queryRenderedFeatures on the rendered streets-line layer and grouped
 * by name (toStreetCandidates picks each street's longest visible
 * segment — the label sits at its midpoint, rotated to the segment's
 * bearing).
 *
 * Two clocks keep it smooth:
 *  - the candidate set (the query + grouping + React divs) recomputes at
 *    most every 120 ms of motion, on moveend, and when the zoom crosses
 *    the label floor — a queryRenderedFeatures call per frame would be
 *    wasted work;
 *  - the placement pass runs on every move frame (the same
 *    useOverlayUpdate as the other overlays) and only repositions the
 *    existing divs: project the anchor, keep the cached angle, hide the
 *    ones that left the viewport. Panning is a translation and Mercator
 *    is conformal, so the angles stay right between recomputes.
 *
 * Collision: greedy by class rank (majors before Little streets), then
 * segment length, against the shared registry (suburb names, water
 * captions, station names and park names were placed first and win) and
 * among the streets themselves, capped at 24 visible names.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMap } from "react-map-gl/maplibre";
import {
	clearOwnLabels,
	headerReservedTop,
	labelFrame,
	placeLabel,
	rectsOverlap,
	useOverlayUpdate,
} from "../../map/overlay";
import {
	streetLabelFilterAt,
	streetLabelMaxVisible,
	streetLabelMinZoom,
	streetsLineLayerId,
	textAABB,
	toStreetCandidates,
	type StreetCandidate,
} from "./index";

/** Candidate recomputes are throttled to this many milliseconds. */
const RECOMPUTE_MS = 120;

/** Text size of a label element; caches because offsetWidth is 0 while hidden. */
const measure = (
	name: string,
	element: HTMLDivElement,
	cache: Map<string, { w: number; h: number }>,
): { w: number; h: number } => {
	if (element.style.display !== "none") {
		cache.set(name, { w: element.offsetWidth, h: element.offsetHeight });
	}
	return cache.get(name) ?? { w: 0, h: 0 };
};

export default function StreetLabels() {
	const { current: map } = useMap();
	const [candidates, setCandidates] = useState<StreetCandidate[]>([]);
	const elements = useRef(new Map<string, HTMLDivElement>());
	/** measured text sizes (offsetWidth is 0 while display:none) */
	const textSizes = useRef(new Map<string, { w: number; h: number }>());
	const lastRecompute = useRef(0);
	const lastZoom = useRef(Number.NaN);

	/**
	 * Read the visible streets back from the rendered layer and regroup
	 * them into one candidate per name. Guarded by getLayer: the layer
	 * does not exist until the detail phase has applied its style, and
	 * queryRenderedFeatures on a missing layer throws.
	 */
	const recompute = useCallback(() => {
		if (!map) return;
		lastRecompute.current = performance.now();
		const zoom = map.getZoom();
		lastZoom.current = zoom;
		if (!map.getLayer(streetsLineLayerId) || zoom < streetLabelMinZoom) {
			setCandidates([]);
			return;
		}
		// the classes that join at this zoom (lanes from 17, alleys from 18)
		const features = map.queryRenderedFeatures(undefined, {
			layers: [streetsLineLayerId],
			filter: streetLabelFilterAt(zoom) as never,
		});
		setCandidates(toStreetCandidates(features, (lngLat) => map.project(lngLat)));
	}, [map]);

	const update = useCallback(() => {
		if (!map) return;
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const zoom = map.getZoom();
		clearOwnLabels("streets");

		// below the floor everything hides; the next zoom crossing
		// recomputes the candidate set
		if (zoom < streetLabelMinZoom) {
			for (const element of elements.current.values())
				if (element.style.display !== "none")
					element.style.display = "none";
			return;
		}

		// candidate refresh, throttled: heavy during a continuous pan or
		// zoom, settled instantly on moveend (subscribed below)
		const now = performance.now();
		if (
			now - lastRecompute.current > RECOMPUTE_MS ||
			Math.abs(zoom - lastZoom.current) > 0.05
		) {
			recompute();
		}

		// placement: project anchors, greedy against the registry and
		// each other, majors first
		const placed = [...labelFrame("streets")];
		const order = candidates
			.map((candidate) => {
				const element = elements.current.get(candidate.name);
				if (!element) return null;
				const point = map.project(candidate.anchor);
				const size = measure(
					candidate.name,
					element,
					textSizes.current,
				);
				const box = textAABB(point, size.w, size.h, candidate.angle);
				// a name crossing the viewport edge or the header reads as
				// a bug — hide it instead of clipping it
				const inside =
					box.x1 >= 0 &&
					box.y1 >= headerReservedTop &&
					box.x2 <= width &&
					box.y2 <= height;
				return inside ? { candidate, element, point, box } : null;
			})
			.filter((entry): entry is NonNullable<typeof entry> => entry !== null)
			.sort(
				(a, b) =>
					a.candidate.rank - b.candidate.rank ||
					b.candidate.lengthPx - a.candidate.lengthPx,
			);
		const show = new Map<string, { point: { x: number; y: number } }>();
		for (const entry of order) {
			if (show.size >= streetLabelMaxVisible(zoom)) break;
			if (placed.some((rect) => rectsOverlap(entry.box, rect))) continue;
			placed.push(entry.box);
			placeLabel("streets", entry.box);
			show.set(entry.candidate.name, { point: entry.point });
		}
		for (const [name, element] of elements.current) {
			const shown = show.get(name);
			const display = shown ? "" : "none";
			if (element.style.display !== display)
				element.style.display = display;
			if (shown) {
				const candidate = candidates.find((c) => c.name === name);
				element.style.transform = `translate(-50%, -50%) translate(${shown.point.x}px, ${shown.point.y}px) rotate(${((candidate?.angle ?? 0) * 180) / Math.PI}deg)`;
			}
		}
	}, [map, candidates, recompute]);

	// measure the new divs before the browser paints them (a 120 ms flash
	// at the wrong position would be visible); unhiding, measuring and
	// re-hiding inside one layout effect batches into a single layout
	useLayoutEffect(() => {
		for (const candidate of candidates) {
			const element = elements.current.get(candidate.name);
			if (!element) continue;
			const was = element.style.display;
			element.style.display = "";
			measure(candidate.name, element, textSizes.current);
			element.style.display = was;
		}
		update();
	}, [candidates, update]);

	useOverlayUpdate(map, update);

	// the settled camera gets a final, unthrottled recompute
	useEffect(() => {
		if (!map) return;
		const onMoveEnd = (): void => {
			recompute();
		};
		map.on("moveend", onMoveEnd);
		return () => {
			map.off("moveend", onMoveEnd);
		};
	}, [map, recompute]);

	return (
		<div className="street-labels" aria-hidden="true">
			{candidates.map((candidate) => (
				<div
					key={candidate.name}
					ref={(element) => {
						if (element) elements.current.set(candidate.name, element);
						else elements.current.delete(candidate.name);
					}}
					className="street-label"
					style={{ display: "none" }}
				>
					{candidate.name}
				</div>
			))}
		</div>
	);
}
