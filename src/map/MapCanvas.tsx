/**
 * The GL canvas itself: MapLibre, the worker shim, the layer overlays
 * and the pointer behaviours. MapView loads this module dynamically: the
 * map code (maplibre, which the entry carries) is on the wire from the
 * first byte, this chunk and its worker asset follow at entry evaluation,
 * and the 655 KB suburbs fetch is held back until it lands — the
 * main-content budget on a throttled phone (docs/progress/A.md REQUEST
 * C-2; the bootstrapping order lives in src/map/MapView.tsx).
 *
 * Overlay mount order = collision registry order (src/map/overlay.ts):
 * point symbols → CBD callout → council names → centre names → locality
 * names → landmark illustrations → water → parks → precincts → the sparse "Outside metropolitan
 * Melbourne" lock markers (last: they yield to everything). Street,
 * station, tram-stop, landmark and shopping names are NATIVE MapLibre
 * symbols now (src/layers/detail, src/layers/shopping) — they collide on
 * the canvas, not in this registry.
 *
 * SearchFocus (the search-result highlight dot) mounts right after
 * FlyToEvents, before every label pass: it renders no label and joins no
 * collision pass — its overlay z-index keeps the dot above the labels.
 * Round 4 exception, in CentreLabels only: a SELECTED locality's bold
 * label (the user's locked focus) is blocked against centre names, which
 * then move to another slot of their marker or hide under it.
 */
import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection } from "geojson";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { loadLandUse, useLandUseLayer, type LandUseData } from "../features/landUse";
import { loadWalkability, useWalkabilityLayer, type WalkabilityData } from "../features/walkability";
import type { MapLayerMouseEvent, MapRef } from "react-map-gl/maplibre";
import { Map as MapCanvasGL, useMap } from "react-map-gl/maplibre";
import { useOverlays, useSelection } from "../core/store";
import { loadSeifa, type SeifaData, useSeifaLayer } from "../features/seifa";
import CbdCallout from "../layers/central-city/Callout";
import CentreLabels from "../layers/centres/Labels";
import CentreMarkers from "../layers/centres/Markers";
import LandmarkCard from "../layers/landmarks/Card";
import LandmarkMarkers from "../layers/landmarks/Markers";
import LgaLabels from "../layers/lgas/Labels";
import ParkLabels from "../layers/parks/Labels";
import PrecinctLabels from "../layers/precincts/Labels";
import RegionalLocks from "../layers/regional/Markers";
import { suburbsFillLayerId, suburbsSourceId } from "../layers/suburbs";
import SuburbLabels from "../layers/suburbs/Labels";
import WaterLabels from "../layers/water/Labels";
import MeasureTools from "../measure/MeasureTools";
import { useMeasure } from "../measure/store";
import { isPlacementFrozen } from "./overlay";
import MapToolkit from "../toolkit/ToolkitBar";
import { useToolkit } from "../toolkit/store";
import type { Camera } from "./bounds";
import CouncilSelection from "./CouncilSelection";
import DetailLoader from "./DetailLoader";
import {
	type DetailTiles,
	emptyTransit,
	type MapData,
	type TransitData,
} from "./data";
import FeatureStateSync from "./FeatureStateSync";
import FlyToSelection from "./FlyToSelection";
import {
	FlyToEvents,
	type OpeningView,
	RefineOpening,
	ZoomBandSync,
} from "./MapSync";
import { mapLib } from "./mapLib";
import { isPhone } from "./motion";
import SearchFocus from "./SearchFocus";
import { buildStyle, interactiveLayerIds } from "./style";
import TransitLoader from "./TransitLoader";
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

/** The lazily loaded detail-set slots before anything loads. */
const emptyDetailLazy = (): {
	detailTiles: DetailTiles | null;
	shopping: FeatureCollection | null;
	newcomer: FeatureCollection | null;
	services: FeatureCollection | null;
} => ({
	detailTiles: null,
	shopping: null,
	newcomer: null,
	services: null,
});

const suburbIdOf = (event: MapLayerMouseEvent): string | null =>
	featureSuburbId(event.features?.[0]);

export type MapCanvasProps = {
	data: MapData;
	/** the map's zoom floor (owner request, PR #86): the metropolitan fit */
	minZoom: number;
	/** the map has loaded (the loading state's spinner turns off) */
	onReady?: () => void;
	/** the map failed to load */
	onError?: () => void;
	opening: OpeningView;
	/** the precise metropolitan fit once the boundary arrives (null: keep the opening) */
	refinedOpening: Camera | null;
	credits: string;
};

export default function MapCanvas({
	data,
	minZoom,
	onReady,
	onError,
	opening,
	refinedOpening,
	credits,
}: MapCanvasProps) {
	const hover = useSelection((s) => s.hover);
	const select = useSelection((s) => s.select);
	/** the overlay flags drive the group layers' visibility (contract §9) */
	const overlays = useOverlays((s) => s.overlays);
	const [transit, setTransit] = useState<TransitData>(emptyTransit);
	/** the detail set's lazy slots: tile metadata (zoom 13) and shopping (14.6) */
	const [lazy, setLazy] = useState(emptyDetailLazy);
	/** a measuring tool is active: taps belong to it, not to selection */
	const activeTool = useMeasure((s) => s.activeTool);
	/** a toolkit tool owns the pointer the same way (toolkit spec §3.2) */
	const toolkitTool = useToolkit((s) => s.activeTool);
	const mapRef = useRef<MapRef | null>(null);
	/** last pointer position on the canvas, for the hover re-query below */
	const lastPointer = useRef<{ x: number; y: number } | null>(null);

	/** the lazy transit loads merge into the state behind the diffed style */
	const onTransit = useCallback((loaded: Partial<TransitData>) => {
		setTransit((previous) => ({ ...previous, ...loaded }));
	}, []);
	const onDetailTiles = useCallback((detailTiles: DetailTiles | null) => {
		setLazy((previous) => ({ ...previous, detailTiles }));
	}, []);
	const onShopping = useCallback((shopping: FeatureCollection | null) => {
		setLazy((previous) => ({ ...previous, shopping }));
	}, []);
	const onNewcomer = useCallback((newcomer: FeatureCollection | null) => {
		setLazy((previous) => ({ ...previous, newcomer }));
	}, []);
	const onServices = useCallback((services: FeatureCollection | null) => {
		setLazy((previous) => ({ ...previous, services }));
	}, []);

	/* Socio-economic profile choropleth (main's SEIFA round, kept whole by
	   the release merge): off by default; its data file loads only when
	   the legend switch first turns it on. */
	const seifaOn = useSeifaLayer((s) => s.on);
	const [seifa, setSeifa] = useState<SeifaData | null>(null);
	useEffect(() => {
		if (!seifaOn || seifa !== null) return;
		let live = true;
		loadSeifa().then((file) => {
			if (live) setSeifa(file);
		});
		return () => {
			live = false;
		};
	}, [seifaOn, seifa]);

	/* Land-use character choropleth (main's round): likewise off by default
	   and mutually exclusive with the socio-economic profile. */
	const landUseOn = useLandUseLayer((s) => s.on);
	const [landUse, setLandUse] = useState<LandUseData | null>(null);
	useEffect(() => {
		if (!landUseOn || landUse !== null) return;
		let live = true;
		loadLandUse().then((file) => {
			if (live) setLandUse(file);
		});
		return () => {
			live = false;
		};
	}, [landUseOn, landUse]);

	/* Walkability choropleth: likewise off by default and mutually
	   exclusive with the other area-character layers. */
	const walkabilityOn = useWalkabilityLayer((s) => s.on);
	const [walkability, setWalkability] = useState<WalkabilityData | null>(null);
	useEffect(() => {
		if (!walkabilityOn || walkability !== null) return;
		let live = true;
		loadWalkability().then((file) => {
			if (live) setWalkability(file);
		});
		return () => {
			live = false;
		};
	}, [walkabilityOn, walkability]);

	const style = buildStyle(
		// the lazy tile metadata joins the phased data here — whichever
		// arrived, the style shows the source once detail.json validates
		{ ...data, detailTiles: lazy.detailTiles ?? data.detailTiles },
		{
			transit,
			shopping: lazy.shopping,
			newcomer: lazy.newcomer,
			services: lazy.services,
			overlays,
			seifa: seifaOn ? seifa : null,
			landUse: landUseOn ? landUse : null,
			walkability: walkabilityOn ? walkability : null,
			// main's council-selection round: the picked council's stroke
			// widths step down on narrow screens
			phone: isPhone(),
		},
	);

	const setCursor = (id: string | null): void => {
		const canvas = mapRef.current?.getCanvas();
		if (canvas) canvas.style.cursor = id ? "pointer" : "";
	};

	const onMouseMove = (event: MapLayerMouseEvent) => {
		// a measure or toolkit tool owns the pointer: no hover, no cursor
		if (activeTool || toolkitTool) return;
		lastPointer.current = { x: event.point.x, y: event.point.y };
		// mid-drag the suburb under the cursor changes every frame;
		// chasing it bolded/unbolded names in turn and re-rendered the
		// label layer per frame — names wiggled while dragging (owner
		// report, 2026-12-31). Hover resumes on release (the next
		// mousemove) and HoverAtPointer re-queries after flights.
		if ((event.originalEvent as MouseEvent).buttons > 0) return;
		const id = suburbIdOf(event);
		hover(id);
		setCursor(id);
	};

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
		// a measure or toolkit tool owns the tap: it never selects or clears
		if (activeTool || toolkitTool) return;
		const id = suburbIdOf(event);
		// clicking a suburb locks it; clicking bare map (water, background) clears
		if (id) select(id);
		else {
			select(null);
			hover(null);
		}
	};

	return (
		<MapCanvasGL
			ref={mapRef}
			mapLib={mapLib}
			mapStyle={style}
			initialViewState={opening}
			minZoom={minZoom}
			onLoad={(event) => {
				event.target
					.getContainer()
					.closest(".map-shell")
					?.setAttribute("data-map-ready", "true");
				onReady?.();
			}}
			onError={() => onError?.()}
			maxZoom={16}
			// no symbol crossfade: MapLibre's default 300 ms fade makes
			// station/street/shopping names blink in and out as collision
			// decisions change while panning (owner report, 2026-12-31)
			fadeDuration={0}
			interactiveLayerIds={[...interactiveLayerIds]}
			attributionControl={{
				compact: true,
				customAttribution: credits,
			}}
			onMouseMove={onMouseMove}
			onMouseOut={onMouseOut}
			onClick={onClick}
		>
			<FeatureStateSync />
			{data.suburbs ? <FlyToSelection suburbs={data.suburbs} /> : null}
			<CouncilSelection
				lgas={data.lgas}
				metro={data.metroBoundary}
				suburbs={data.suburbs ?? { type: "FeatureCollection", features: [] }}
			/>
			<HoverAtPointer lastPointer={lastPointer} />
			<AttributionCollapsed />
			<ZoomBandSync />
			<RefineOpening initial={opening} target={refinedOpening} />
			<FlyToEvents lgas={data.lgas} strategicCentres={data.strategicCentres} />
			<ZoomButtons metro={data.metroBoundary} suburbs={data.suburbs} />
			{/* the contract's test hook (CONTRACTS-DETAIL §6.1): the MapLibre
			    instance on `window.__urbanicaMap` once the map has loaded.
			    Nothing in the product reads it. */}
			<TestHook />
			<MinZoomSync minZoom={minZoom} />
			{/* the search-result highlight dot (the search-everything round) */}
			<SearchFocus />
			{/* the transit line files, fetched only when their zoom and
			    overlay group ask for them (src/map/TransitLoader.tsx) */}
			<TransitLoader onLoad={onTransit} />
			{/* the detail set's own files: tile metadata from zoom 13, the
			    shopping index (and its sprite) from 14.6 while the group is
			    on (src/map/DetailLoader.tsx) */}
			<DetailLoader
				onDetailTiles={onDetailTiles}
				onShopping={onShopping}
				onNewcomer={onNewcomer}
				onServices={onServices}
			/>
			{/* registry order — point symbols first so no name covers a marker */}
			{data.strategicCentres || data.centralCity ? (
				<CentreMarkers
					centres={data.strategicCentres}
					centralCity={data.centralCity}
				/>
			) : null}
			{/* the curated landmark illustrations run before every name pass
			    so names yield to them (see LANDMARKS_OWNER in overlay.ts);
			    the tap card joins no collision pass and rides along. */}
			<LandmarkMarkers suburbs={data.suburbs} />
			<LandmarkCard />
			{/* round 2: the callout precedes the council names so the pill sits
			    beside its target (REQUEST to amend CONTRACTS §5.3's order) */}
			{data.centralCity || data.strategicCentres ? (
				<CbdCallout
					centralCity={data.centralCity}
					centres={data.strategicCentres}
				/>
			) : null}
			{data.lgas ? <LgaLabels lgas={data.lgas} /> : null}
			{data.strategicCentres ? (
				<CentreLabels centres={data.strategicCentres} suburbs={data.suburbs} />
			) : null}
			{data.suburbs ? <SuburbLabels suburbs={data.suburbs} /> : null}
			{data.water ? <WaterLabels /> : null}
			{data.parks ? <ParkLabels parks={data.parks} /> : null}
			{data.centralPrecincts ? (
				<PrecinctLabels precincts={data.centralPrecincts} />
			) : null}
			{data.regionalContext ? (
				<RegionalLocks
					metro={data.metroBoundary}
					regional={data.regionalContext}
				/>
			) : null}
			{/* the measure tools mount last so their overlay sits above every
			    name; they join no collision pass (docs/features/measure/SPEC.md §5) */}
			<MeasureTools suburbs={data.suburbs} />
			{/* the GIS toolkit bar (docs/features/toolkit/SPEC.md §5): after
			    MeasureTools so its drawings and cards stack above the names
			    too; the bar floats above the map shell, in no collision pass */}
			<MapToolkit credits={credits} suburbs={data.suburbs} />
		</MapCanvasGL>
	);
}

function HoverAtPointer({
	lastPointer,
}: {
	lastPointer: RefObject<{ x: number; y: number } | null>;
}) {
	const { current: map } = useMap();
	const hover = useSelection((s) => s.hover);
	/** a measure tool is active: the re-query must not restore the hover */
	const activeTool = useMeasure((s) => s.activeTool);
	/** a toolkit tool owns the pointer too (toolkit spec §3.2) */
	const toolkitTool = useToolkit((s) => s.activeTool);

	useEffect(() => {
		if (!map || activeTool || toolkitTool) return;
		const hoverAtPointer = (): void => {
			// never chase the cursor mid-drag: hover bolding names in
			// turn is part of the drag wiggle (owner report, 2026-12-31)
			if (isPlacementFrozen(map)) return;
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
			if (event?.sourceId === suburbsSourceId && event.isSourceLoaded)
				hoverAtPointer();
		};
		map.on("sourcedata", onSourceData);
		map.once("idle", hoverAtPointer);
		return () => {
			map.off("sourcedata", onSourceData);
			map.off("idle", hoverAtPointer);
		};
	}, [map, hover, lastPointer, activeTool, toolkitTool]);

	return null;
}

/**
 * The attribution control starts collapsed at every viewport (MapLibre opens
 * it expanded until the first drag): the credit line is four lines long and
 * would cover the map. The ⓘ toggle still opens it; the footer credits carry
 * the full wording.
 */
function AttributionCollapsed() {
	const { current: map } = useMap();

	useEffect(() => {
		if (!map) return;
		const collapse = () =>
			map
				.getContainer()
				.querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show")
				?.classList.remove("maplibregl-compact-show");
		collapse();
		map.once("load", collapse);
		const observer = new MutationObserver(collapse);
		observer.observe(map.getContainer(), {
			subtree: true,
			attributes: true,
			attributeFilter: ["class"],
		});
		const timer = window.setTimeout(() => observer.disconnect(), 10000);
		return () => {
			observer.disconnect();
			window.clearTimeout(timer);
			map.off("load", collapse);
		};
	}, [map]);

	return null;
}

/**
 * The contract's test hook (CONTRACTS-DETAIL §6.1): the MapLibre instance
 * on `window.__urbanicaMap` once the map has loaded. Nothing reads it.
 */
function TestHook() {
	const { current: map } = useMap();
	useEffect(() => {
		if (!map) return;
		const publish = () => {
			window.__urbanicaMap =
				map.getMap() as unknown as (typeof window)["__urbanicaMap"];
		};
		if (map.loaded()) publish();
		else map.once("load", publish);
		return () => {
			map.off("load", publish);
		};
	}, [map]);
	return null;
}

/** Keeps MapLibre's own minimum zoom at the metropolitan fit (owner
 * request, PR #86): the zoom-out control disables at the floor, and a
 * camera that lands below it (a deep link, a resize) is lifted. */
function MinZoomSync({ minZoom }: { minZoom: number }) {
	const { current: map } = useMap();
	useEffect(() => {
		if (!map) return;
		map.getMap().setMinZoom(minZoom);
		if (map.getZoom() < minZoom) map.setZoom(minZoom);
	}, [map, minZoom]);
	return null;
}
