/**
 * MapView — the map entry point required by docs/SPEC.md "Contracts".
 * Owns the data pipeline (open on the suburbs, stream the rest in —
 * docs/progress/A.md REQUEST C-2, the main-content budget), the opening
 * camera (inner Melbourne) and the lazy chunk that holds MapLibre.
 * Pointer behaviours, the store wiring and the overlays live in
 * MapCanvas (loaded on demand so the heavy map code does not block the
 * first paint). Until Agent B's files appear under public/data this
 * loads the stand-in sample geometry in src/map/sample.ts.
 */
import {
        useEffect,
        useMemo,
        useState,
        type ComponentProps,
        type ComponentType,
} from "react";
import { useSelection } from "../core/store";
import { t } from "../i18n";
import { openingCamera } from "./bounds";
import { loadDetail, loadOpening, type DetailData } from "./data";
import {
        selectionCamera,
        selectionPadding,
        suburbCorners,
} from "./selection";
import type MapCanvas from "./MapCanvas";
import "./MapView.css";

/**
 * Attributions per docs/13-data-sources.md and public/data/SOURCES.md;
 * shown once real data loads. Parks are Vicmap Features of Interest
 * reserves, not VEAC (that inventory needs a Datashare login — REQUEST
 * C-4); water is Vicmap Hydro plus OSM bays, streets AND stations are
 * OSM (B's line). The full licence-requested wording lives in the
 * footer credits (Agent D) and B's SOURCES.md. The OSM segment names
 * streets, stations, landmarks and bays — B's PLAN 4.5 wording: the
 * landmarks file is published data even though its layer is a later
 * round's work.
 */
const credits = {
        live: "Suburbs: Vicmap Admin · Water: Vicmap Hydro · Parks: Vicmap Features of Interest (© The State of Victoria, DEECA 2026, CC BY 4.0) · Streets, stations, landmarks and bays: © OpenStreetMap contributors (ODbL)",
        standIn: "Preview map: stand-in sample geometry",
} as const;

/**
 * The map opens as soon as the suburbs resolve; water, parks, streets
 * and stations stream in behind. A dataset that fell back to the sample
 * switches the whole line to the stand-in credit — but while the detail
 * phase is still in flight the live line is shown (the files exist in
 * practice and arrive moments later; the attribution control is built
 * once at Map construction and does not re-render).
 */
const creditsLine = (
        openingStandIn: boolean,
        detail: DetailData | null,
): string =>
        openingStandIn ||
        (detail !== null &&
                (detail.standIn.water ||
                        detail.standIn.parks ||
                        detail.standIn.streets ||
                        detail.standIn.stations))
                ? credits.standIn
                : credits.live;

type MapCanvasComponent = ComponentType<ComponentProps<typeof MapCanvas>>;

/**
 * The MapLibre canvas module, loaded on demand (see MapCanvas). Kept in
 * component state rather than React.lazy so a failed chunk load can
 * retry once and then surface honestly in the console instead of
 * spinning forever.
 */
function useMapCanvas(): MapCanvasComponent | null {
        const [component, setComponent] = useState<MapCanvasComponent | null>(
                null,
        );

        useEffect(() => {
                let alive = true;
                const load = (attempt: number): void => {
                        import("./MapCanvas")
                                .then((module) => {
                                        if (alive)
                                                setComponent(() => module.default);
                                })
                                .catch((error: unknown) => {
                                        if (!alive) return;
                                        // one retry rides out a flaky connection
                                        if (attempt === 0) {
                                                window.setTimeout(() => load(1), 1500);
                                                return;
                                        }
                                        console.error(error);
                                });
                };
                load(0);
                return () => {
                        alive = false;
                };
        }, []);

        return component;
}

export default function MapView() {
        const hover = useSelection((s) => s.hover);
        const select = useSelection((s) => s.select);
        const [openingData, setOpeningData] = useState<Awaited<
                ReturnType<typeof loadOpening>
        > | null>(null);
        const [detail, setDetail] = useState<DetailData | null>(null);
        const mapCanvas = useMapCanvas();

        useEffect(() => {
                let alive = true;
                loadOpening().then((loaded) => {
                        if (alive) setOpeningData(loaded);
                });
                return () => {
                        alive = false;
                };
        }, []);

        /**
         * The scenery (water, parks, streets, stations) waits for the
         * canvas module, not just the suburbs: on a slow connection the
         * MapCanvas chunk and its worker asset are the gate-critical
         * bytes, and 360 KB of detail data downloading beside them would
         * push the first paint back by over a second (measured — the
         * shared-pipe window cost 6.1 s vs 4.6 s for the same tree with
         * the detail held back). The suburbs themselves are safe: they
         * are preloaded from index.html and finish early.
         */
        useEffect(() => {
                if (!mapCanvas || !openingData) return;
                let alive = true;
                loadDetail().then((loadedDetail) => {
                        if (alive) setDetail(loadedDetail);
                });
                return () => {
                        alive = false;
                };
        }, [mapCanvas, openingData]);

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
         * Opening camera: inner suburbs centred, zoom at least a floor so
         * the view reads as inner Melbourne; the phone keeps room for the
         * bottom sheet (Agent D's measurements, docs/progress/D.md: a
         * ~376 px desktop panel footprint against the 380 px assumed
         * here, a 102 px collapsed phone sheet inside the 38 % reserved).
         * The natural fit (whole inner bbox in the padded viewport) lands
         * at ~z11.2-11.4 with the metropolitan area in frame — the floor
         * tightens it a step; labels stay crowded-free via the greedy
         * placement in SuburbLabels, not by zooming out.
         *
         * A suburb can already be selected when the outlines arrive (a
         * deep link such as /suburbs/pakenham redirected home, or a return
         * from a full page): PLAN 4.2's timing case. The opening camera is
         * then computed through the same selection decision rather than
         * flashed and flown — the map opens looking at the suburb, with
         * the interface padding kept free. Read from the store without
         * subscribing: the opening is computed once, when the suburbs
         * resolve, and must not recompute on every later selection.
         */
        const opening = useMemo(() => {
                if (!openingData) return null;
                // phone breakpoint matches Agent D's bottom sheet (768 px)
                const phone = window.matchMedia("(max-width: 768px)").matches;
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
                        openingData.suburbs,
                        viewport,
                        phone ? 12.0 : 11.8,
                );
                if (!camera) return null;
                let target = {
                        longitude: camera.center[0],
                        latitude: camera.center[1],
                        zoom: camera.zoom,
                };
                const selectedId = useSelection.getState().selectedId;
                if (selectedId) {
                        const corners = suburbCorners(
                                openingData.suburbs,
                                selectedId,
                        );
                        const selected = corners
                                ? selectionCamera(
                                        corners,
                                        {
                                                center: camera.center,
                                                zoom: camera.zoom,
                                                width: window.innerWidth,
                                                height: window.innerHeight,
                                        },
                                        selectionPadding(phone),
                                )
                                : null;
                        if (selected)
                                target = {
                                        longitude: selected.center[0],
                                        latitude: selected.center[1],
                                        zoom: selected.zoom,
                                };
                }
                return target;
        }, [openingData]);

        /** The full data shape for MapCanvas; nulls until the streams land. */
        const data = useMemo(() => {
                if (!openingData) return null;
                return {
                        suburbs: openingData.suburbs,
                        water: detail?.water ?? null,
                        parks: detail?.parks ?? null,
                        streets: detail?.streets ?? null,
                        streetTiles: detail?.streetTiles ?? null,
                        stations: detail?.stations ?? null,
                        standIn: {
                                suburbs: openingData.standIn,
                                water: detail?.standIn.water ?? false,
                                parks: detail?.standIn.parks ?? false,
                                streets: detail?.standIn.streets ?? false,
                                stations: detail?.standIn.stations ?? false,
                        },
                };
        }, [openingData, detail]);

        if (!openingData || !data || !opening || !mapCanvas) {
                return (
                        <div data-testid="map" className="map-shell">
                                <p className="map-loading">{t("map.loading")}</p>
                        </div>
                );
        }

        const Canvas = mapCanvas;
        return (
                <div data-testid="map" className="map-shell">
                        <Canvas
                                data={data}
                                opening={opening}
                                credits={creditsLine(openingData.standIn, detail)}
                        />
                </div>
        );
}
