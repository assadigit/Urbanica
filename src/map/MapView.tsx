/**
 * MapView — the map entry point required by docs/SPEC.md "Contracts".
 * Owns: opening view (inner Melbourne), layer assembly, and the pointer
 * behaviours (hover previews, click locks, double-click zooms, zoom
 * buttons, Escape clears) — all selection state flows through the shared
 * Zustand store in src/core/store.ts so other lanes can read and drive
 * the same highlight. Until Agent B's files appear under public/data this
 * loads the stand-in sample geometry in src/map/sample.ts.
 */
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useState } from "react";
import type { MapLayerMouseEvent } from "react-map-gl/maplibre";
import { Map as MapCanvas } from "react-map-gl/maplibre";
import { useSelection } from "../core/store";
import { suburbsFillLayerId } from "../layers/suburbs";
import SuburbLabels from "../layers/suburbs/Labels";
import WaterLabels from "../layers/water/Labels";
import { openingCamera } from "./bounds";
import { loadMapData, loadOpeningData, type MapData } from "./data";
import FeatureStateSync from "./FeatureStateSync";
import { mapLib } from "./mapLib";
import { buildStyle } from "./style";
import { setupMapLibreWorker } from "./worker";
import { ZoomButtons } from "./ZoomButtons";
import "./MapView.css";

// before any Map instance exists (workers are created at Map construction)
setupMapLibreWorker();

/**
 * Attributions per docs/13-data-sources.md and public/data/SOURCES.md;
 * shown once real data loads. Parks are Vicmap Features of Interest
 * reserves, not VEAC (that inventory needs a Datashare login — REQUEST
 * C-4); water is Vicmap Hydro plus OSM bays.
 */
const credits = {
        live: "Suburbs: Vicmap Admin · Water: Vicmap Hydro · Parks: Vicmap Features of Interest (© The State of Victoria, DEECA 2026, CC BY 4.0) · Streets © OpenStreetMap contributors (ODbL)",
        standIn: "Preview map: stand-in sample geometry",
} as const;

const suburbIdOf = (event: MapLayerMouseEvent): string | null => {
        const feature = event.features?.[0];
        const id = feature?.properties?.suburbId;
        return typeof id === "string" ? id : null;
};

export default function MapView() {
        const hover = useSelection((s) => s.hover);
        const select = useSelection((s) => s.select);
        const [data, setData] = useState<MapData | null>(null);

        useEffect(() => {
                let alive = true;
                // REQUEST C-2: paint as soon as the suburb boundaries resolve,
                // then stream the scenery in (suburbs come from the shared
                // loader's cache on the second pass)
                loadOpeningData().then((opening) => {
                        if (!alive) return;
                        setData(opening);
                        loadMapData().then((full) => {
                                if (alive) setData(full);
                        });
                });
                return () => {
                        alive = false;
                };
        }, []);

        const style = useMemo(() => (data ? buildStyle(data) : null), [data]);

        /**
         * Opening camera: inner suburbs centred, zoom at least a floor so
         * the view reads as inner Melbourne; the phone keeps room for the
         * bottom sheet. The natural fit (whole inner bbox in the padded
         * viewport) lands at ~z11.2-11.4 with the metro filling the frame
         * — the floor tightens it a step; labels stay crowded-free via the
         * greedy placement in SuburbLabels, not by zooming out.
         */
        const opening = useMemo(() => {
                if (!data) return null;
                const phone = window.matchMedia("(max-width: 700px)").matches;
                const viewport = phone
                        ? {
                                        width: window.innerWidth - 32,
                                        height: Math.round(window.innerHeight * 0.62) - 20,
                                }
                        : {
                                        width: window.innerWidth - 380 - 96,
                                        height: window.innerHeight - 128,
                                };
                const camera = openingCamera(
                        data.suburbs,
                        viewport,
                        phone ? 12.0 : 11.8,
                );
                if (!camera) return null;
                return {
                        longitude: camera.center[0],
                        latitude: camera.center[1],
                        zoom: camera.zoom,
                };
        }, [data]);

        /** docs/SPEC.md: "Escape clears" — works for hover and selection. */
        useEffect(() => {
                const onKey = (event: KeyboardEvent) => {
                        if (event.key === "Escape") {
                                select(null);
                                hover(null);
                        }
                };
                window.addEventListener("keydown", onKey);
                return () => window.removeEventListener("keydown", onKey);
        }, [select, hover]);

        /**
         * Hover previews. react-map-gl 8.1.1 fires onMouseEnter/Leave only
         * when the pointer crosses between interactive features and bare map,
         * not when it moves between features, so hover is tracked per mouse
         * move — the freshest features win.
         */
        const onMouseMove = (event: MapLayerMouseEvent) => {
                const id = suburbIdOf(event);
                hover(id);
                const canvas = (
                        event.target as { getCanvas?: () => { style: CSSStyleDeclaration } }
                ).getCanvas?.();
                if (canvas) canvas.style.cursor = id ? "pointer" : "";
        };

        /** pointer left the map: drop the hover preview and the cursor */
        const onMouseOut = (event: MapLayerMouseEvent) => {
                hover(null);
                const canvas = (
                        event.target as { getCanvas?: () => { style: CSSStyleDeclaration } }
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

        if (!data || !style || !opening) {
                return (
                        <div data-testid="map" className="map-shell">
                                <p className="map-loading">Loading the map…</p>
                        </div>
                );
        }

        return (
                <div data-testid="map" className="map-shell">
                        <MapCanvas
                                mapLib={mapLib}
                                mapStyle={style}
                                initialViewState={opening}
                                minZoom={8}
                                maxZoom={16}
                                interactiveLayerIds={[suburbsFillLayerId]}
                                attributionControl={{
                                        compact: true,
                                        customAttribution:
                                                data.standIn.suburbs ||
                                                data.standIn.water ||
                                                data.standIn.parks ||
                                                data.standIn.streets
                                                        ? credits.standIn
                                                        : credits.live,
                                }}
                                onMouseMove={onMouseMove}
                                onMouseOut={onMouseOut}
                                onClick={onClick}
                        >
                                <FeatureStateSync />
                                <ZoomButtons />
                                <SuburbLabels suburbs={data.suburbs} />
                                <WaterLabels />
                        </MapCanvas>
                </div>
        );
}
