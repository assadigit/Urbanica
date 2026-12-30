/**
 * The GL canvas itself: MapLibre, the worker shim, the layer overlays
 * and the pointer behaviours. MapView loads this module dynamically so
 * the ~500 KB of maplibre code (plus its worker asset, see worker.ts)
 * streams in parallel with the suburbs fetch instead of blocking the
 * first paint — the main-content budget on a throttled phone
 * (docs/progress/A.md REQUEST C-2).
 *
 * Overlay mount order = collision registry order (src/map/overlay.ts):
 * point symbols → CBD callout → council names → centre names → locality
 * names → water → stations → parks → precincts → streets → the sparse
 * "Outside metropolitan Melbourne" lock markers (last: they yield to everything).
 * Round 4 exception, in CentreLabels only: a SELECTED locality's bold
 * label (the user's locked focus) is blocked against centre names, which
 * then move to another slot of their marker or hide under it.
 * SearchFocus (the search-result highlight dot) mounts right after
 * FlyToEvents, before every label pass: it renders no label and joins no
 * collision pass — its overlay z-index keeps the dot above the labels.
 */
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState, type RefObject } from "react";
import { loadLandUse, useLandUseLayer, type LandUseData } from "../features/landUse";
import { loadSeifa, useSeifaLayer, type SeifaData } from "../features/seifa";
import type { MapLayerMouseEvent, MapRef } from "react-map-gl/maplibre";
import { Map as MapCanvasGL, useMap } from "react-map-gl/maplibre";
import type { FeatureCollection } from "geojson";
import { useSelection, useTransit } from "../core/store";
import MeasureTools from "../measure/MeasureTools";
import { useMeasure } from "../measure/store";
import type { TransitMode } from "../core/contracts";
import { LandmarkLabels, ShoppingLabels, StationLabels, StreetLabels } from "../layers/detail/Labels";
import TransitLoader from "../layers/transit/Loader";
import CbdCallout from "../layers/central-city/Callout";
import CentreLabels from "../layers/centres/Labels";
import CentreMarkers from "../layers/centres/Markers";
import LgaLabels from "../layers/lgas/Labels";
import ParkLabels from "../layers/parks/Labels";
import PrecinctLabels from "../layers/precincts/Labels";
import RegionalLocks from "../layers/regional/Markers";
import { suburbsFillLayerId, suburbsSourceId } from "../layers/suburbs";
import SearchFocus from "./SearchFocus";
import SuburbLabels from "../layers/suburbs/Labels";
import WaterLabels from "../layers/water/Labels";
import type { Camera } from "./bounds";
import type { MapData } from "./data";
import CouncilSelection from "./CouncilSelection";
import FeatureStateSync from "./FeatureStateSync";
import FlyToSelection from "./FlyToSelection";
import { mapLib } from "./mapLib";
import { isPhone } from "./motion";
import {
	FlyToEvents,
	RefineOpening,
	ZoomBandSync,
	type OpeningView,
} from "./MapSync";
import { buildStyle, interactiveLayerIds } from "./style";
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
	opening: OpeningView;
	/** the precise metropolitan fit once the boundary arrives (null: keep the opening) */
	refinedOpening: Camera | null;
	credits: string;
	minZoom: number;
	onReady?: () => void;
	onError?: () => void;
	/** a transit line file has landed (or failed: null) — the style adds its layers */
	onTransitLoaded: (mode: TransitMode, lines: FeatureCollection | null) => void;
};

export default function MapCanvas({
	data,
	opening,
	refinedOpening,
	credits,
	minZoom,
	onReady,
	onError,
	onTransitLoaded,
}: MapCanvasProps) {
	const hover = useSelection((s) => s.hover);
	const busRoutes = useTransit((s) => s.busRoutes);
	const select = useSelection((s) => s.select);
	/** a measuring tool is active: taps belong to it, not to selection */
	const activeTool = useMeasure((s) => s.activeTool);
	const mapRef = useRef<MapRef | null>(null);
	/** last pointer position on the canvas, for the hover re-query below */
	const lastPointer = useRef<{ x: number; y: number } | null>(null);

	/* Socio-economic profile choropleth: off by default; its data file
	   loads only when the legend switch first turns it on. */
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

	/* Land-use character choropleth: likewise off by default and
	   mutually exclusive with the socio-economic profile. */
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

	const style = buildStyle(data, {
		busRoutes,
		// the picked council's stroke widths step down on narrow screens
		phone: isPhone(),
		seifa: seifaOn ? seifa : null,
		landUse: landUseOn ? landUse : null,
	});

	const setCursor = (id: string | null): void => {
		const canvas = mapRef.current?.getCanvas();
		if (canvas) canvas.style.cursor = id ? "pointer" : "";
	};

	const onMouseMove = (event: MapLayerMouseEvent) => {
		// a measure tool owns the pointer: no hover highlight, no cursor change
		if (activeTool) return;
		lastPointer.current = { x: event.point.x, y: event.point.y };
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
		// a measure tool owns the tap: it never selects or clears a suburb
		if (activeTool) return;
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
			maxZoom={16}
			interactiveLayerIds={[...interactiveLayerIds]}
			attributionControl={{
				compact: true,
				customAttribution: credits,
			}}
			onLoad={(event) => {
				event.target.getContainer().closest(".map-shell")?.setAttribute("data-map-ready", "true");
				onReady?.();
			}}
			onError={() => onError?.()}
			onMouseMove={onMouseMove}
			onMouseOut={onMouseOut}
			onClick={onClick}
		>
			<FeatureStateSync />
			<TestHook />
			<TransitLoader onLoaded={onTransitLoaded} />
			{data.suburbs ? <FlyToSelection suburbs={data.suburbs} /> : null}
			<CouncilSelection
				lgas={data.lgas}
				metro={data.metroBoundary}
				suburbs={data.suburbs ?? { type: "FeatureCollection", features: [] }}
			/>
			<HoverAtPointer lastPointer={lastPointer} />
			<AttributionCollapsed />
			<MinZoomSync minZoom={minZoom} />
			<ZoomBandSync />
			<RefineOpening initial={opening} target={refinedOpening} />
			<FlyToEvents lgas={data.lgas} strategicCentres={data.strategicCentres} />
			<SearchFocus />
			<ZoomButtons metro={data.metroBoundary} suburbs={data.suburbs} />
			{/* registry order — point symbols first so no name covers a marker */}
			{data.strategicCentres || data.centralCity ? (
				<CentreMarkers
					centres={data.strategicCentres}
					centralCity={data.centralCity}
				/>
			) : null}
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
			{data.detailTiles ? <StationLabels /> : null}
			{data.detailTiles ? <LandmarkLabels /> : null}
			{data.parks ? <ParkLabels parks={data.parks} /> : null}
			{data.centralPrecincts ? (
				<PrecinctLabels precincts={data.centralPrecincts} />
			) : null}
			{data.detailTiles ? <ShoppingLabels /> : null}
			{data.detailTiles ? <StreetLabels /> : null}
			{data.regionalContext ? (
				<RegionalLocks
					metro={data.metroBoundary}
					regional={data.regionalContext}
				/>
			) : null}
			{/* the measure tools mount last so their overlay sits above every
			    name; they join no collision pass (docs/features/measure/SPEC.md §5) */}
			<MeasureTools suburbs={data.suburbs} />
		</MapCanvasGL>
	);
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
			window.__urbanicaMap = map.getMap() as unknown as typeof window.__urbanicaMap;
		};
		if (map.loaded()) publish();
		else map.once("load", publish);
		return () => { map.off("load", publish); };
	}, [map]);
	return null;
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

	useEffect(() => {
		if (!map || activeTool) return;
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
			if (event?.sourceId === suburbsSourceId && event.isSourceLoaded)
				hoverAtPointer();
		};
		map.on("sourcedata", onSourceData);
		map.once("idle", hoverAtPointer);
		return () => {
			map.off("sourcedata", onSourceData);
			map.off("idle", hoverAtPointer);
		};
	}, [map, hover, lastPointer, activeTool]);

	return null;
}

/**
 * The attribution control starts collapsed at every viewport (MapLibre opens
 * it expanded until the first drag): the credit line is four lines long and
 * would cover the map. The ⓘ toggle still opens it; the footer credits carry
 * the full wording.
 */
function MinZoomSync({ minZoom }: { minZoom: number }) {
	const { current: map } = useMap();
	useEffect(() => {
		if (!map) return;
		map.getMap().setMinZoom(minZoom);
		if (map.getZoom() < minZoom) map.setZoom(minZoom);
	}, [map, minZoom]);
	return null;
}

function AttributionCollapsed() {
	const { current: map } = useMap();

	useEffect(() => {
		if (!map) return;
		const collapse = () =>
			map.getContainer().querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show")?.classList.remove("maplibregl-compact-show");
		collapse();
		map.once("load", collapse);
		const observer = new MutationObserver(collapse);
		observer.observe(map.getContainer(), { subtree: true, attributes: true, attributeFilter: ["class"] });
		const timer = window.setTimeout(() => observer.disconnect(), 10000);
		return () => { observer.disconnect(); window.clearTimeout(timer); map.off("load", collapse); };
	}, [map]);

	return null;
}
