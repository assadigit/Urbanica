/**
 * The GL canvas itself: MapLibre, the worker shim, the layer overlays
 * and the pointer behaviours. MapView loads this module dynamically so
 * the ~500 KB of maplibre code (plus its worker asset, see worker.ts)
 * streams in parallel with the suburbs fetch instead of blocking the
 * first paint — the main-content budget on a throttled phone
 * (docs/progress/A.md REQUEST C-2).
 */
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import type { MapLayerMouseEvent, MapRef } from "react-map-gl/maplibre";
import { Map as MapCanvasGL } from "react-map-gl/maplibre";
import { useSelection } from "../core/store";
import StationLabels from "../layers/stations/Labels";
import {
        suburbsFillLayerId,
        suburbsSourceId,
} from "../layers/suburbs";
import SuburbLabels from "../layers/suburbs/Labels";
import WaterLabels from "../layers/water/Labels";
import type { MapData } from "./data";
import FeatureStateSync from "./FeatureStateSync";
import { mapLib } from "./mapLib";
import { buildStyle } from "./style";
import { setupMapLibreWorker } from "./worker";
import { ZoomButtons } from "./ZoomButtons";

// before any Map instance exists (workers are created at Map construction)
setupMapLibreWorker();

const featureSuburbId = (
        feature: { properties?: { suburbId?: unknown } } | undefined,
): string | null =>
        typeof feature?.properties?.suburbId === "string"
                ? feature.properties.suburbId
                : null;

const suburbIdOf = (event: MapLayerMouseEvent): string | null =>
        featureSuburbId(event.features?.[0]);

export type MapCanvasProps = {
        data: MapData;
        opening: { longitude: number; latitude: number; zoom: number };
        credits: string;
};

export default function MapCanvas({
        data,
        opening,
        credits,
}: MapCanvasProps) {
        const hover = useSelection((s) => s.hover);
        const select = useSelection((s) => s.select);
        const mapRef = useRef<MapRef | null>(null);
        /** last pointer position on the canvas, for the hover re-query below */
        const lastPointer = useRef<{ x: number; y: number } | null>(null);

        const style = buildStyle(data);

        const setCursor = (id: string | null): void => {
                const canvas = mapRef.current?.getCanvas();
                if (canvas) canvas.style.cursor = id ? "pointer" : "";
        };

        /**
         * Hover previews. react-map-gl 8.1.1 fires onMouseEnter/Leave only
         * when the pointer crosses between interactive features and bare map,
         * not when it moves between features, so hover is tracked per mouse
         * move — the freshest features win.
         */
        const onMouseMove = (event: MapLayerMouseEvent) => {
                lastPointer.current = { x: event.point.x, y: event.point.y };
                const id = suburbIdOf(event);
                hover(id);
                setCursor(id);
        };

        /** pointer left the map: drop the hover preview and the cursor */
        const onMouseOut = (event: MapLayerMouseEvent) => {
                lastPointer.current = null;
                hover(null);
                const canvas = (
                        event.target as {
                                getCanvas?: () => { style: CSSStyleDeclaration };
                        }
                ).getCanvas?.();
                if (canvas) canvas.style.cursor = "";
        };

        const onClick = (event: MapLayerMouseEvent) => {
                const id = suburbIdOf(event);
                // clicking a suburb locks it; clicking bare map (water, background) clears
                if (id) select(id);
                else {
                        select(null);
                        hover(null);
                }
        };

        /**
         * The map mounts before the suburbs source has loaded (the opening
         * renders as soon as the file resolves — see MapView), so a pointer
         * sitting still on the canvas would otherwise wait for its next
         * move before hover works: the interactive query finds no features
         * until the first render. Re-run the hover query at the last known
         * pointer position whenever the suburbs source delivers data, and
         * once when the map first goes idle — hover then activates the
         * moment polygons appear under the pointer.
         */
        useEffect(() => {
                const map = mapRef.current;
                if (!map) return;
                const hoverAtPointer = (): void => {
                        const point = lastPointer.current;
                        if (!point) return;
                        const feature = map
                                .queryRenderedFeatures([point.x, point.y], {
                                        layers: [suburbsFillLayerId],
                                })
                                .at(0);
                        const id = featureSuburbId(feature);
                        hover(id);
                        const canvas = map.getCanvas();
                        if (canvas) canvas.style.cursor = id ? "pointer" : "";
                };
                const onSourceData = (
                        event: { sourceId?: string; isSourceLoaded?: boolean } | undefined,
                ): void => {
                        if (
                                event?.sourceId === suburbsSourceId &&
                                event.isSourceLoaded
                        )
                                hoverAtPointer();
                };
                map.on("sourcedata", onSourceData);
                map.once("idle", hoverAtPointer);
                return () => {
                        map.off("sourcedata", onSourceData);
                        map.off("idle", hoverAtPointer);
                };
        }, [hover]);

        return (
                <MapCanvasGL
                        ref={mapRef}
                        mapLib={mapLib}
                        mapStyle={style}
                        initialViewState={opening}
                        minZoom={8}
                        maxZoom={16}
                        interactiveLayerIds={[suburbsFillLayerId]}
                        attributionControl={{
                                compact: true,
                                customAttribution: credits,
                        }}
                        onMouseMove={onMouseMove}
                        onMouseOut={onMouseOut}
                        onClick={onClick}
                >
                        <FeatureStateSync />
                        <ZoomButtons />
                        <SuburbLabels suburbs={data.suburbs} />
                        {data.water ? <WaterLabels /> : null}
                        {data.stations ? (
                                <StationLabels stations={data.stations} />
                        ) : null}
                </MapCanvasGL>
        );
}
