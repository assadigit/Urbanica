/**
 * Water names overlay: quiet italic captions for the bay and the river,
 * following the treatment of the concept art (docs/assets/concepts/03).
 * A caption hides when its anchor leaves the viewport or its text would
 * cross the viewport edge (a clipped "…Phillip B" reads as a bug).
 */
import { useCallback, useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import {
        clearOwnLabels,
        headerReservedTop,
        labelFrame,
        placeLabel,
        PlacementFreeze,
        rectsOverlap,
        useOverlayUpdate,
} from "../../map/overlay";
import { waterLabels } from "./index";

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

export default function WaterLabels() {
        const { current: map } = useMap();
        const elements = useRef(new Map<string, HTMLDivElement>());
        /** text sizes (offsetWidth is 0 while display:none) */
        const textSizes = useRef(new Map<string, { w: number; h: number }>());
        const freeze = useRef(new PlacementFreeze());

        const update = useCallback(() => {
                if (!map) return;
                if (freeze.current.apply(map, "water")) return;
                clearOwnLabels("water");
                const width = map.getCanvas().clientWidth;
                const height = map.getCanvas().clientHeight;
                const margin = 80;
                const shownEntries: Parameters<PlacementFreeze["record"]>[0] = [];
                for (const label of waterLabels) {
                        const element = elements.current.get(label.id);
                        if (!element) continue;
                        const point = map.project([label.lng, label.lat]);
                        const size = measure(label.id, element, textSizes.current);
                        const onScreen =
                                point.x > -margin &&
                                point.y > -margin &&
                                point.x < width + margin &&
                                point.y < height + margin;
                        const textInside =
                                point.x - size.w / 2 >= 0 &&
                                point.y - size.h / 2 >= headerReservedTop &&
                                point.x + size.w / 2 <= width &&
                                point.y + size.h / 2 <= height;
                        // yield to whatever the suburb pass placed this
                        // frame (the registry order in src/map/overlay.ts);
                        // the probe found the Yarra caption crossing
                        // "Southbank"/"South Wharf" at the opening
                        const free =
                                textInside &&
                                !labelFrame("water").some((rect) =>
                                        rectsOverlap(
                                                {
                                                        x1: point.x - size.w / 2,
                                                        y1: point.y - size.h / 2,
                                                        x2: point.x + size.w / 2,
                                                        y2: point.y + size.h / 2,
                                                },
                                                rect,
                                        ),
                                );
                        element.style.display = onScreen && free ? "" : "none";
                        element.style.transform = `translate(-50%, -50%) translate3d(${point.x}px, ${point.y}px, 0)`;
                        if (onScreen && free)
                                shownEntries.push({
                                        element,
                                        anchor: [label.lng, label.lat],
                                        dx: 0,
                                        dy: 0,
                                        w: size.w,
                                        h: size.h,
                                });
                        // publish for the cross-layer collision registry
                        // (park and street labels yield to water captions)
                        if (onScreen && free)
                                placeLabel("water", {
                                        x1: point.x - size.w / 2,
                                        y1: point.y - size.h / 2,
                                        x2: point.x + size.w / 2,
                                        y2: point.y + size.h / 2,
                                });
                }
                freeze.current.record(shownEntries);
        }, [map]);

        // seed text sizes before the first update hides elements
        useEffect(() => {
                for (const [id, element] of elements.current) {
                        measure(id, element, textSizes.current);
                }
        }, []);

        useOverlayUpdate(map, update);

        // re-measure once fonts have settled; unhide briefly so sizes are real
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
                <div className="water-labels" aria-hidden="true">
                        {waterLabels.map((label) => (
                                <div
                                        key={label.id}
                                        ref={(element) => {
                                                if (element) elements.current.set(label.id, element);
                                                else elements.current.delete(label.id);
                                        }}
                                        className="water-label"
                                >
                                        {label.name}
                                </div>
                        ))}
                </div>
        );
}
