/**
 * Suburb names as a DOM overlay. MapLibre symbol layers would need a
 * glyph server (no third-party calls allowed by the spec), so names are
 * plain divs positioned over the canvas. Two rules keep the map calm:
 * a label only shows when its polygon is big enough on screen (the
 * threshold is zoom-aware — classic map generalisation), and a greedy
 * pass then drops any label whose text would sit on an already-placed
 * one, biggest polygon first. Hover/selection always wins via the
 * Zustand store.
 */

import type { FeatureCollection } from "geojson";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { useMap } from "react-map-gl/maplibre";
import type { SuburbProps } from "../../core/contracts";
import { useSelection } from "../../core/store";
import { labelAnchor } from "../../map/geometry";
import {
        CBD_CALLOUT_OWNER,
        clearOwnLabels,
        headerReservedTop,
        labelsOf,
        placeLabel,
        PlacementFreeze,
        rectsOverlap,
        useOverlayUpdate,
        type LabelRect,
} from "../../map/overlay";
import { localityLabelsAllowed, zoomBand } from "../../map/zoomBands";
import { CENTRE_LABELS_OWNER } from "../centres/Labels";
import { LGA_LABELS_OWNER, MARKERS_OWNER } from "../lgas/Labels";

/** Registry owner of this pass (see src/map/overlay.ts). */
export const SUBURB_LABELS_OWNER = "suburbs";


type Label = {
        id: string;
        name: string;
        anchor: [number, number] | null;
        /** geographic bbox [minLng, minLat, maxLng, maxLat] of the label polygon */
        box: [number, number, number, number] | null;
};

/**
 * A label fits when its polygon covers roughly this many pixels on
 * screen — constant at every zoom: zooming out shrinks polygons below
 * the bar and thins names naturally, zooming in admits the small ones.
 * The greedy collision pass below (not this threshold) keeps the view
 * calm, and a well-populated opening keeps the e2e gates meaningful
 * (they expect >60 names on desktop, >=20 on a phone).
 */
export const labelMinPixels = { width: 26, height: 12 } as const;

/**
 * In the transition band only localities clearly larger than this enter, so
 * the first step from the overview shows the big names while the council
 * names fade, instead of the whole locality set competing at once (spec §8.2).
 */
export const transitionLabelMinPixels = { width: 72, height: 32 } as const;

const toLabels = (suburbs: FeatureCollection): Label[] =>
        suburbs.features.map((feature) => {
                const properties = (feature.properties ?? {}) as SuburbProps;
                const ring =
                        feature.geometry?.type === "Polygon"
                                ? (feature.geometry.coordinates as number[][][])
                                : feature.geometry?.type === "MultiPolygon"
                                        ? (feature.geometry.coordinates as number[][][][]).flat()
                                        : [];
                const ring0 = ring[0] ?? [];
                let minLng = Number.POSITIVE_INFINITY;
                let minLat = Number.POSITIVE_INFINITY;
                let maxLng = Number.NEGATIVE_INFINITY;
                let maxLat = Number.NEGATIVE_INFINITY;
                for (const [lng, lat] of ring0) {
                        if (lng < minLng) minLng = lng;
                        if (lat < minLat) minLat = lat;
                        if (lng > maxLng) maxLng = lng;
                        if (lat > maxLat) maxLat = lat;
                }
                const box = ring0.length
                        ? ([minLng, minLat, maxLng, maxLat] as [number, number, number, number])
                        : null;
                return {
                        id: properties.suburbId,
                        name: properties.name,
                        anchor: labelAnchor(
                                feature as {
                                        type: string;
                                        geometry: { type: string; coordinates?: unknown };
                                },
                        ),
                        box,
                };
        });

const px = (map: MapRef, box: [number, number, number, number]) => {
        const a = map.project([box[0], box[1]]);
        const b = map.project([box[2], box[3]]);
        return { width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
};

type Rect = LabelRect;

/** toLabels is pure per dataset; cache it for suburbNameRects callers. */
const labelCache = new WeakMap<FeatureCollection, Label[]>();

/**
 * The screen rectangles around suburb-name anchors at this camera:
 * every locality whose polygon fits the band's size bar. Deliberately
 * narrower than the full text box — a picture may sit beside a name,
 * it just must not cover the name's anchor. Suburb names themselves
 * never yield to pictures (this pass does not block on landmark
 * rectangles), so a name like "Carlton" always shows. The landmark pass blocks on these so a
 * picture steps aside for a suburb name deterministically — blocking
 * on the registry instead deadlocks (a name hidden by a picture
 * publishes no rectangle, so the picture never moves and the name
 * never appears: "Carlton" behind the Melbourne Museum illustration).
 */
export function suburbNameRects(map: MapRef, suburbs: FeatureCollection): Rect[] {
        if (!localityLabelsAllowed(zoomBand(map.getZoom()))) return [];
        let labels = labelCache.get(suburbs);
        if (!labels) {
                labels = toLabels(suburbs);
                labelCache.set(suburbs, labels);
        }
        const min =
                zoomBand(map.getZoom()) === "transition"
                        ? transitionLabelMinPixels
                        : labelMinPixels;
        const width = map.getCanvas().clientWidth;
        const height = map.getCanvas().clientHeight;
        const rects: Rect[] = [];
        for (const label of labels) {
                if (!label.anchor || !label.box) continue;
                const point = map.project(label.anchor);
                if (point.x < -60 || point.y < -60 || point.x > width + 60 || point.y > height + 60)
                        continue;
                const size = px(map, label.box);
                if (size.width < min.width || size.height < min.height) continue;
                const w = Math.min(label.name.length * 6.8 + 8, 46);
                const h = 14;
                rects.push({
                        x1: point.x - w / 2,
                        y1: point.y - h / 2,
                        x2: point.x + w / 2,
                        y2: point.y + h / 2,
                });
        }
        return rects;
}

const overlaps = rectsOverlap;

/**
 * Fully inside the viewport, give or take the label glow (text-shadow
 * 6px), and below the header — names that would show through the
 * transparent header are hidden like edge-clipped ones (PLAN task 2).
 */
const insideViewport = (
        rect: Rect,
        width: number,
        height: number,
): boolean =>
        rect.x1 >= 0 &&
        rect.y1 >= headerReservedTop &&
        rect.x2 <= width &&
        rect.y2 <= height;

type Candidate = {
        label: Label;
        element: HTMLDivElement;
        point: { x: number; y: number };
        /** text box on screen, from the cached measured element size */
        text: Rect;
        /** polygon size on screen, the priority for greedy placement */
        area: number;
        highlighted: boolean;
};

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

export default function SuburbLabels({
        suburbs,
}: {
        suburbs: FeatureCollection;
}) {
        const { current: map } = useMap();
        const hoveredId = useSelection((s) => s.hoveredId);
        const selectedId = useSelection((s) => s.selectedId);
        const labels = useMemo(() => toLabels(suburbs), [suburbs]);
        const elements = useRef(new Map<string, HTMLDivElement>());
        /** measured text sizes (offsetWidth is 0 while display:none) */
        const textSizes = useRef(new Map<string, { w: number; h: number }>());
        const freeze = useRef(new PlacementFreeze());

        const update = useCallback(() => {
                if (!map) return;
                // panning at constant zoom: translate the shown names with
                // their anchors, never re-decide (see PlacementFreeze)
                if (freeze.current.apply(map, SUBURB_LABELS_OWNER)) return;
                // reclaim this layer's rectangles from the registry
                // before placing this frame's (see src/map/overlay.ts)
                clearOwnLabels(SUBURB_LABELS_OWNER);
			// overview band: no locality name at all (spec §8.1) — not even a
			// hovered or selected one; the preview panel carries the name
			if (!localityLabelsAllowed(zoomBand(map.getZoom()))) {
				for (const element of elements.current.values())
					if (element.style.display !== "none")
						element.style.display = "none";
				freeze.current.record([]);
				return;
			}
                const width = map.getCanvas().clientWidth;
                const height = map.getCanvas().clientHeight;
                const min =
				zoomBand(map.getZoom()) === "transition"
					? transitionLabelMinPixels
					: labelMinPixels;
                const margin = 60;

                // pass 1 — geometry only, no DOM writes (so offsetWidth reads
                // stay batched in one layout pass on the first update)
                const candidates: Candidate[] = [];
                for (const label of labels) {
                        const element = elements.current.get(label.id);
                        if (!element || !label.anchor) continue;
                        const point = map.project(label.anchor);
                        if (
                                point.x < -margin ||
                                point.y < -margin ||
                                point.x > width + margin ||
                                point.y > height + margin
                        ) {
                                candidates.push({
                                        label,
                                        element,
                                        point,
                                        text: { x1: 0, y1: 0, x2: 0, y2: 0 },
                                        area: -1,
                                        highlighted: false,
                                });
                                continue;
                        }
                        const size = label.box
                                ? px(map, label.box)
                                : { width: 0, height: 0 };
                        const fits =
                                size.width >= min.width && size.height >= min.height;
                        const highlighted =
                                label.id === hoveredId || label.id === selectedId;
                        if (fits || highlighted) {
                                const text = measure(
                                        label.id,
                                        element,
                                        textSizes.current,
                                );
                                const rect: Rect = {
                                        x1: point.x - text.w / 2,
                                        y1: point.y - text.h / 2,
                                        x2: point.x + text.w / 2,
                                        y2: point.y + text.h / 2,
                                };
                                // a name cut off by the viewport edge is
                                // unreadable — hide it instead of clipping
                                const fitsViewport = insideViewport(rect, width, height);
                                if (fitsViewport || highlighted) {
                                        candidates.push({
                                                label,
                                                element,
                                                point,
                                                text: rect,
                                                area: size.width * size.height,
                                                highlighted,
                                        });
                                } else {
                                        candidates.push({
                                                label,
                                                element,
                                                point,
                                                text: rect,
                                                area: -1,
                                                highlighted: false,
                                        });
                                }
                        } else {
                                candidates.push({
                                        label,
                                        element,
                                        point,
                                        text: { x1: 0, y1: 0, x2: 0, y2: 0 },
                                        area: -1,
                                        highlighted: false,
                                });
                        }
                }

                // pass 2 — greedy placement: highlighted first, then biggest;
                // a label whose text would overlap an already-placed one hides
                // Localities yield to every earlier pass (point symbols, council names,
                // the CBD callout, centre names — registry order in overlay.ts) and to
                // nothing later: water, park and precinct names run after this
                // pass and yield to suburb names, so this pass blocks on exactly
                // the earlier owners. Landmark illustrations also run earlier,
                // but they step aside for last frame's suburb rectangles, so
                // blocking on their fresh rectangles here is mutual yielding,
                // not suppression: the picture moves, the name keeps a slot.
                // Reading the whole frame would also include the later passes'
                // one-frame-old rectangles and could suppress a name for good.
                const placed: Rect[] = [
                        ...labelsOf(MARKERS_OWNER),
                        ...labelsOf(CBD_CALLOUT_OWNER),
                        ...labelsOf(LGA_LABELS_OWNER),
                        ...labelsOf(CENTRE_LABELS_OWNER),
                ];
                const order = candidates
                        .filter((c) => c.area >= 0)
                        .sort((a, b) =>
                                a.highlighted === b.highlighted
                                        ? b.area - a.area
                                        : a.highlighted
                                                ? -1
                                                : 1,
                        );
                const show = new Map<string, { point: { x: number; y: number } }>();
                for (const candidate of order) {
                        if (
                                candidate.highlighted ||
                                !placed.some((rect) => overlaps(candidate.text, rect))
                        ) {
                                placed.push(candidate.text);
                                placeLabel(SUBURB_LABELS_OWNER, candidate.text);
                                show.set(candidate.label.id, { point: candidate.point });
                        }
                }

                freeze.current.record(
                        [...show.keys()].flatMap((id) => {
                                const candidate = candidates.find((c) => c.label.id === id);
                                return candidate?.label.anchor
                                        ? [{
                                                element: candidate.element,
                                                anchor: candidate.label.anchor,
                                                dx: 0,
                                                dy: 0,
                                                w: candidate.text.x2 - candidate.text.x1,
                                                h: candidate.text.y2 - candidate.text.y1,
                                        }]
                                        : [];
                        }),
                );
                // pass 3 — one write per element
                for (const candidate of candidates) {
                        const shown = show.get(candidate.label.id);
                        candidate.element.style.display = shown ? "" : "none";
                        if (shown)
                                candidate.element.style.transform = `translate(-50%, -50%) translate3d(${shown.point.x}px, ${shown.point.y}px, 0)`;
                }
        }, [map, labels, hoveredId, selectedId]);

        // Seed text sizes before the first map update hides elements: that
        // update can fire while the map is still at its pre-view state
        // (zoom 0, every label too small to fit), and hidden elements cannot
        // be measured — offsetWidth is 0 while display:none — so without a
        // seeded cache the greedy pass would compare zero-size rects and
        // let every label through. Effects run in declaration order, so
        // this must sit above useOverlayUpdate.
        useLayoutEffect(() => {
                for (const [id, element] of elements.current) {
                        measure(id, element, textSizes.current);
                }
                // nothing shows before the first placement pass (no flash at the origin)
                for (const element of elements.current.values())
                	element.style.display = "none";
                // labels render in the same commit as their elements, so a
                // single pass at mount seeds every current element; later
                // updates measure visible elements live and self-heal the rest
        }, []);

        useOverlayUpdate(map, update);

        // Re-measure once the webfont has swapped in: unhide each element
        // briefly so its real text size can be read (offsetWidth is 0 while
        // display:none), then restore it and run one more placement pass —
        // new sizes can change who collides with whom.
        useEffect(() => {
                let alive = true;
                document.fonts?.ready.then(() => {
                        if (!alive) return;
                        textSizes.current.clear();
                        for (const [id, element] of elements.current) {
                                const was = element.style.display;
                                element.style.display = "";
                                measure(id, element, textSizes.current);
                                element.style.display = was;
                        }
                        update();
                });
                return () => {
                        alive = false;
                };
        }, [update]);

        return (
                <div className="suburb-labels" aria-hidden="true">
                        {labels.map((label) => (
                                <div
                                        key={label.id}
                                        ref={(element) => {
                                                if (element) elements.current.set(label.id, element);
                                                else elements.current.delete(label.id);
                                        }}
                                        className={[
                                                "suburb-label",
                                                label.id === hoveredId ? "is-hover" : "",
                                                label.id === selectedId ? "is-selected" : "",
                                        ]
                                                .filter(Boolean)
                                                .join(" ")}
                                >
                                        {label.name}
                                </div>
                        ))}
                </div>
        );
}
