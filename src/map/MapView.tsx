/**
 * MapView — the map entry point required by docs/SPEC.md "Contracts".
 * Owns the phased data pipeline (src/map/data.ts), the opening camera (the
 * full metropolitan overview, CONTRACTS §5.4) and the lazy chunk that holds
 * MapLibre. Pointer behaviours, the store wiring and the overlays live in
 * MapCanvas (loaded on demand so the heavy map code does not block the
 * first paint).
 *
 * Phases: the map opens as soon as the suburbs resolve (their bbox stands in
 * for the metropolitan extent); once the canvas module and the suburbs have
 * landed, the overview hierarchy (councils, perimeter, CBD, centres) streams
 * in and the camera is refined to the derived boundary in place; the scenery
 * (regional context, water, parks, the detail-tile metadata) follows;
 * transit line files load lazily by zoom (src/layers/transit/Loader.tsx).
 */
import type { FeatureCollection } from "geojson";
import type { TransitMode } from "../core/contracts";
import {
	useCallback,
	useEffect,
	useMemo,
	useState,
	type ComponentProps,
	type ComponentType,
} from "react";
import { useSelection } from "../core/store";
import { t } from "../i18n";
import {
	metroFitZoom,
	metroOpeningCamera,
	type Camera,
	type Corners,
} from "./bounds";

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
import {
	loadDetail,
	loadHierarchy,
	loadOpening,
	type DetailData,
	type HierarchyData,
	type MapData,
	type TransitData,
	emptyTransit,
} from "./data";
import { isPhone } from "./motion";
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
 * reserves; water is Vicmap Hydro plus OSM bays; streets AND stations are
 * OSM. The council boundaries, the derived perimeter and the regional
 * context are Vicmap Admin LGA boundaries (property-aligned). The wording
 * for the central-city and strategic-centre sources comes from Agent D via
 * the orchestrator (CONTRACTS §4.4); until it lands the line points at the
 * Credits panel rather than guessing a citation. The control is built once
 * at Map construction, so the line is static.
 */
const credits = {
	live: "Locality, council and metropolitan perimeter boundaries: Vicmap (© The State of Victoria, Department of Transport and Planning 2026), CC BY 4.0. The metropolitan perimeter is derived by dissolving the boundaries of the 31 metropolitan councils · Regional context: same source, context only · Water: Vicmap Hydro · Parks: Vicmap Features of Interest (© The State of Victoria, DEECA 2026, CC BY 4.0) · Map detail, public-transport stop locations and affordable shopping: © OpenStreetMap contributors (ODbL) · Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning, Victoria (CC BY 4.0) · Metropolitan Activity Centre markers: © The State of Victoria, Department of Transport and Planning 2026 (Vicmap Planning — activity centre zones), CC BY 4.0; centre names and status from Plan for Victoria (Victorian Government, 2025) · Box Hill, Broadmeadows, Dandenong, Cobblebank and Melbourne central city markers: interior points of the gazetted localities of the same name, © The State of Victoria, Department of Energy, Environment and Climate Action 2026 (Vicmap Admin), CC BY 4.0 — locality anchors, not activity-centre or central-city boundaries · CBD extent: derived by Urbanica from OpenStreetMap street centrelines (© OpenStreetMap contributors, ODbL) between the boundary streets named by Plan Melbourne (Victorian Government, 2017) — an indicative extent, not a planning-scheme or gazetted boundary",
	standIn: "Preview map: stand-in sample geometry",
} as const;

const creditsLine = (
	openingStandIn: boolean,
	detail: DetailData | null,
): string =>
	openingStandIn ||
	(detail !== null && (detail.standIn.water || detail.standIn.parks))
		? credits.standIn
		: credits.live;

type MapCanvasComponent = ComponentType<ComponentProps<typeof MapCanvas>>;

function useMapCanvas(): [MapCanvasComponent | null, boolean] {
	const [component, setComponent] = useState<MapCanvasComponent | null>(null);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		let alive = true;
		const load = (attempt: number): void => {
			import("./MapCanvas")
				.then((module) => {
					if (alive) setComponent(() => module.default);
				})
				.catch((error: unknown) => {
					if (!alive) return;
					if (attempt === 0) {
						window.setTimeout(() => load(1), 1500);
						return;
					}
					console.error(error);
					if (alive) setFailed(true);
				});
		};
		load(0);
		return () => {
			alive = false;
		};
	}, []);

	return [component, failed];
}

export default function MapView() {
	const hover = useSelection((s) => s.hover);
	const select = useSelection((s) => s.select);
	const [openingData, setOpeningData] = useState<Awaited<
		ReturnType<typeof loadOpening>
	> | null>(null);
	const [hierarchy, setHierarchy] = useState<HierarchyData | null>(null);
	const [detail, setDetail] = useState<DetailData | null>(null);
	const [transit, setTransit] = useState<TransitData>(emptyTransit);
	const [mapCanvas, canvasFailed] = useMapCanvas();
	const [mapReady, setMapReady] = useState(false);
	const [mapError, setMapError] = useState(false);
	const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
	useEffect(() => { const onResize=()=>setViewport({width:window.innerWidth,height:window.innerHeight}); window.addEventListener("resize",onResize); return ()=>window.removeEventListener("resize",onResize); }, []);

		// phase 1 — the overview hierarchy (small, preloaded): the map opens on it
	useEffect(() => {
		let alive = true;
		loadHierarchy().then((loaded) => {
			if (alive) setHierarchy(loaded);
		});
		return () => {
			alive = false;
		};
	}, []);

	// phase 2 — the localities stream in behind the overview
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
	 * Phase 3 — the scenery waits for the canvas module and the localities
	 * (docs/progress/C.md session 3) so it never competes with the overview.
	 */
	useEffect(() => {
		if (!mapCanvas || !openingData) return;
		let alive = true;
		(async () => {
			const loadedDetail = await loadDetail();
			if (alive) setDetail(loadedDetail);
		})();
		return () => {
			alive = false;
		};
	}, [mapCanvas, openingData]);

	/** docs/SPEC.md: "Escape clears" — hover, selection and the picked
	 * council (the store's select() clears the council, and clearing the
	 * council restores the metropolitan overview: CouncilSelection). */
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
	 * Opening camera: the metropolitan overview — the suburb outlines' extent
	 * fitted into the padded viewport (refined to the derived boundary once
	 * it arrives, see refinedOpening below). A suburb that is already
	 * selected (a deep link such as /suburbs/pakenham redirected home, or a
	 * return from a full page) still opens on that suburb through the
	 * selection camera, and the refine is then skipped. Read from the store
	 * without subscribing: computed once, when the suburbs resolve.
	 */
	const openedOnSelection = useMemo(
		() => useSelection.getState().selectedId !== null,
		[],
	);
	const opening = useMemo(() => {
		const suburbs = openingData?.suburbs ?? null;
		const metro = hierarchy?.metroBoundary ?? null;
		if (!metro && !suburbs) return null; // nothing to frame yet
		// a deep link (a selection that predates the canvas) opens ON the suburb:
		// wait for the localities rather than flashing the overview first (§5.4)
		if (openedOnSelection && !suburbs) return null;
		const view = { width: window.innerWidth, height: window.innerHeight };
		const phone = isPhone();
		const camera = metroOpeningCamera(metro, suburbs ?? EMPTY, view, phone);
		if (!camera) return null;
		let target = {
			longitude: camera.center[0],
			latitude: camera.center[1],
			zoom: camera.zoom,
		};
		const selectedId = useSelection.getState().selectedId;
		if (selectedId && suburbs) {
			const corners: Corners | null = suburbCorners(
				suburbs,
				selectedId,
			);
			const selected = corners
				? selectionCamera(
						corners,
						{
							center: camera.center,
							zoom: camera.zoom,
							width: view.width,
							height: view.height,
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
	}, [openingData, hierarchy, openedOnSelection]); // viewport deliberately excluded: opening is computed once

	/** The precise fit once the derived boundary lands (skipped after a deep link). */
	const refinedOpening = useMemo<Camera | null>(() => {
		if (!hierarchy?.metroBoundary || !openingData || openedOnSelection)
			return null;
		return metroOpeningCamera(
			hierarchy.metroBoundary,
			openingData.suburbs,
			{ width: window.innerWidth, height: window.innerHeight },
			isPhone(),
		);
	}, [hierarchy, openingData, openedOnSelection]);

	const onTransitLoaded = useCallback(
		(mode: TransitMode, lines: FeatureCollection | null) => {
			setTransit((current) => ({ ...current, [mode]: lines }));
		},
		[],
	);

	const minZoom = useMemo(() => metroFitZoom(hierarchy?.metroBoundary ?? null, openingData?.suburbs ?? EMPTY, viewport, isPhone()), [hierarchy, openingData, viewport]);

	/** The full data shape for MapCanvas; nulls until the streams land. */
	const data = useMemo<MapData | null>(() => {
		if (!openingData) return null;
		return {
			lgas: hierarchy?.lgas ?? null,
			metroBoundary: hierarchy?.metroBoundary ?? null,
			centralCity: hierarchy?.centralCity ?? null,
			strategicCentres: hierarchy?.strategicCentres ?? null,
			centralPrecincts: hierarchy?.centralPrecincts ?? null,
			suburbs: openingData?.suburbs ?? null,
			regionalContext: detail?.regionalContext ?? null,
			water: detail?.water ?? null,
			parks: detail?.parks ?? null,
			detailTiles: detail?.detailTiles ?? null,
			transit,
			standIn: {
				suburbs: openingData?.standIn ?? false,
				water: detail?.standIn.water ?? false,
				parks: detail?.standIn.parks ?? false,
			},
		};
	}, [openingData, hierarchy, detail, transit]);

	const failed = canvasFailed || mapError;
	if (!openingData || !data || !opening || !mapCanvas) {
		return (
			<div data-testid="map" className="map-shell" data-map-ready="false">
				<MapLoading failed={failed} />
			</div>
		);
	}

	const Canvas = mapCanvas;
	return (
		<div data-testid="map" className="map-shell" data-map-ready={mapReady ? "true" : "false"}>
			<Canvas
				data={data}
				opening={opening}
				refinedOpening={refinedOpening}
				credits={creditsLine(openingData?.standIn ?? false, detail)}
				minZoom={minZoom}
				onReady={() => setMapReady(true)}
				onError={() => setMapError(true)}
				onTransitLoaded={onTransitLoaded}
			/>
			{!mapReady && <MapLoading failed={failed} />}
		</div>
	);
}

function MapLoading({ failed }: { failed: boolean }) {
	return (
		<div className="map-loading-overlay" role={failed ? "alert" : "status"}>
			{failed ? <p className="map-loading-text">{t("map.loadError")}</p> : (<><span className="map-spinner" aria-hidden="true" /><p className="map-loading-text">{t("map.loading")}</p></>)}
		</div>
	);
}
