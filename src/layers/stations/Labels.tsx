/**
 * Station names as a DOM overlay (same treatment as the water captions:
 * no glyph server, the project font stack stays). A name shows only
 * once the user has zoomed far enough in (stationLabelMinZoom) and its
 * text would sit fully inside the viewport; it hangs below-right of its
 * dot so it never covers the dot itself.
 */
import type { FeatureCollection } from "geojson";
import { useCallback, useEffect, useRef } from "react";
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
        stationLabelMinZoom,
        toStationPoints,
        type StationPoint,
} from "./index";

/** Vertical gap between the dot centre and the label's own centre. */
const LABEL_OFFSET_PX = 12;

export default function StationLabels({
        stations,
}: {
        stations: FeatureCollection | null;
}) {
        const { current: map } = useMap();
        const points = useRef<StationPoint[]>(toStationPoints(stations));
        const elements = useRef(new Map<string, HTMLDivElement>());
        /** text sizes (offsetWidth is 0 while display:none) */
        const textSizes = useRef(new Map<string, { w: number; h: number }>());

        useEffect(() => {
                points.current = toStationPoints(stations);
        }, [stations]);

        const measure = useCallback(
                (id: string, element: HTMLDivElement): { w: number; h: number } => {
                        if (element.style.display !== "none") {
                                textSizes.current.set(id, {
                                        w: element.offsetWidth,
                                        h: element.offsetHeight,
                                });
                        }
                        return textSizes.current.get(id) ?? { w: 0, h: 0 };
                },
                [],
        );

        const update = useCallback(() => {
                if (!map) return;
                clearOwnLabels("stations");
                const zoomed = map.getZoom() >= stationLabelMinZoom;
                const width = map.getCanvas().clientWidth;
                const height = map.getCanvas().clientHeight;
                if (!zoomed) {
                        for (const element of elements.current.values())
                                element.style.display = "none";
                        return;
                }
                for (const point of points.current) {
                        const element = elements.current.get(point.id);
                        if (!element) continue;
                        const projected = map.project([point.lng, point.lat]);
                        const size = measure(point.id, element);
                        const x = projected.x;
                        const y = projected.y + LABEL_OFFSET_PX;
                        // a name clipped by the viewport edge reads as a
                        // bug, and so does one showing through the header
                        const inside =
                                x - size.w / 2 >= 0 &&
                                x + size.w / 2 <= width &&
                                y + size.h / 2 <= height &&
                                y - size.h / 2 >= headerReservedTop;
                        // yield to suburb names and water captions placed
                        // earlier this frame (registry order in overlay.ts)
                        const free =
                                inside &&
                                !labelFrame("stations").some((rect) =>
                                        rectsOverlap(
                                                {
                                                        x1: x - size.w / 2,
                                                        y1: y - size.h / 2,
                                                        x2: x + size.w / 2,
                                                        y2: y + size.h / 2,
                                                },
                                                rect,
                                        ),
                                );
                        element.style.display = free ? "" : "none";
                        element.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
                        // publish for the cross-layer collision registry
                        // (park and street labels yield to station names)
                        if (free)
                                placeLabel("stations", {
                                        x1: x - size.w / 2,
                                        y1: y - size.h / 2,
                                        x2: x + size.w / 2,
                                        y2: y + size.h / 2,
                                });
                }
        }, [map, measure]);

        // seed text sizes before the first update hides elements
        useEffect(() => {
                for (const [id, element] of elements.current) {
                        measure(id, element);
                }
        }, [measure]);

        useOverlayUpdate(map, update);

        // re-measure once fonts have settled; unhide briefly so sizes are real
        useEffect(() => {
                let alive = true;
                document.fonts?.ready.then(() => {
                        if (!alive) return;
                        for (const [id, element] of elements.current) {
                                const was = element.style.display;
                                element.style.display = "";
                                measure(id, element);
                                element.style.display = was;
                        }
                        update();
                });
                return () => {
                        alive = false;
                };
        }, [update, measure]);

        return (
                <div className="station-labels" aria-hidden="true">
                        {points.current.map((point) => (
                                <div
                                        key={point.id}
                                        ref={(element) => {
                                                if (element)
                                                        elements.current.set(
                                                                point.id,
                                                                element,
                                                        );
                                                else
                                                        elements.current.delete(
                                                                point.id,
                                                        );
                                        }}
                                        className="station-label"
                                >
                                        {point.name}
                                </div>
                        ))}
                </div>
        );
}
