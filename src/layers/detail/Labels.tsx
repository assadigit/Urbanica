/**
 * Names of the detail set as DOM overlays (no glyph server): street names
 * along their roads, and station, landmark and shopping names beside their
 * symbols, each pass its own owner in the shared collision registry
 * (src/map/overlay.ts). Point labels take the first free slot around the
 * symbol (right, left, below, above) and never overlap any other overlay
 * label; street names yield to everything placed before them. Names show
 * from LABEL_MIN_ZOOM (15.5) and only when fully inside the viewport below
 * the header. Features are read back from the rendered layers through
 * queryRenderedFeatures, so nothing new is downloaded.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMap } from "react-map-gl/maplibre";
import { measureLabel, placeGreedy, pointSlots, rectInsideViewport } from "../../map/labelPlacement";
import { clearOwnLabels, labelFrame, placeLabel, rectsOverlap, useOverlayUpdate } from "../../map/overlay";
import { detailSourceId } from "./index";
import { LABEL_MIN_ZOOM, landmarkRank, serviceRank, shoppingRank, textAABB, toNamePoints, toStreetCandidates, type NamePoint, type StreetCandidate } from "./labels";

/** Point symbol clears the dot/pin (not the 44 px hit area). */
const GAP = 8;
/** Most point names one screen shows per pass. */
const MAX_POINTS = 28;
const MAX_STREETS = 24;
const RECOMPUTE_MS = 120;

/**
 * Recompute when the camera settles, when the detail source has loaded a
 * batch of tiles, and when the map goes idle. A camera jump fires its
 * moveend before the new tiles arrive, so moveend alone would read an
 * empty layer and never run again (Agent B's Session 1 blocker).
 */
function useRecompute(map: ReturnType<typeof useMap>["current"], recompute: () => void): void {
	useEffect(() => {
		if (!map) return;
		const onData = (event: { sourceId?: string; isSourceLoaded?: boolean }) => {
			if (event.sourceId === detailSourceId && event.isSourceLoaded) recompute();
		};
		map.on("moveend", recompute);
		map.on("sourcedata", onData);
		map.on("idle", recompute);
		return () => {
			map.off("moveend", recompute);
			map.off("sourcedata", onData);
			map.off("idle", recompute);
		};
	}, [map, recompute]);
}

/** A point-label pass over the given rendered layers. */
export function PointLabels({ owner, layers, rank, className, max = MAX_POINTS, minSeparationM = 0 }: { owner: string; layers: string[]; rank: (p: Record<string, unknown>) => number; className: string; max?: number; minSeparationM?: number }) {
	const { current: map } = useMap();
	const [points, setPoints] = useState<NamePoint[]>([]);
	const elements = useRef(new Map<string, HTMLDivElement>());
	const sizes = useRef(new Map<string, { w: number; h: number }>());
	const lastZoom = useRef(Number.NaN);
	const last = useRef(0);

	const recompute = useCallback(() => {
		if (!map) return;
		lastZoom.current = map.getZoom();
		last.current = performance.now();
		const present = layers.filter((id) => map.getLayer(id));
		const features = present.length ? map.queryRenderedFeatures(undefined, { layers: present, filter: ["has", "name"] as never }) : [];
		setPoints(toNamePoints(features as never[], rank, minSeparationM));
	}, [map, layers, rank, minSeparationM]);

	const update = useCallback(() => {
		if (!map) return;
		clearOwnLabels(owner);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const zoom = map.getZoom();
		if (zoom < LABEL_MIN_ZOOM) {
			for (const element of elements.current.values()) element.style.display = "none";
			return;
		}
		if (performance.now() - last.current > RECOMPUTE_MS || Math.abs(zoom - lastZoom.current) > 0.05) {
			last.current = performance.now();
			recompute();
		}
		const blocked = labelFrame(owner);
		const candidates = [];
		const skipped: HTMLDivElement[] = [];
		for (const point of points) {
			const element = elements.current.get(point.key);
			if (!element) continue;
			const projected = map.project([point.lng, point.lat]);
			const size = measureLabel(point.key, element, sizes.current);
			const slots = pointSlots(projected, size.w, size.h, GAP).filter((slot) => rectInsideViewport(slot.rect, width, height));
			if (slots.length === 0) { skipped.push(element); continue; }
			candidates.push({ key: point.key, element, priority: -point.priority, slots });
		}
		const placed = placeGreedy(candidates, blocked);
		for (const element of skipped) element.style.display = "none";
		const byKey = new Map(candidates.map((candidate) => [candidate.key, candidate]));
		// The cap keeps the names that matter: `placed` iterates in placement
		// order (forced first, then priority — placeGreedy's own sort), so its
		// first `max` entries are the highest-priority names on screen. The
		// candidates array is in query order (tile-load order, which nothing
		// controls), and capping that list hid a pinned Iranian grocer —
		// second-highest priority — behind a Brunswick Street strip's fast
		// food while the gate waited ten seconds for its name.
		let shown = 0;
		for (const [key, slot] of placed) {
			const candidate = byKey.get(key);
			if (!candidate) continue;
			if (shown >= max) {
				candidate.element.style.display = "none";
				continue;
			}
			shown += 1;
			candidate.element.style.display = "";
			candidate.element.style.transform = `translate(-50%, -50%) translate(${slot.point.x}px, ${slot.point.y}px)`;
			placeLabel(owner, slot.rect);
		}
		for (const candidate of candidates) {
			if (!placed.has(candidate.key)) candidate.element.style.display = "none";
		}
	}, [map, owner, points, max, recompute]);

	useLayoutEffect(() => {
		// Measure every label the moment its element exists — including the
		// ones still hidden, by showing them for the measurement and
		// restoring (the street pass's own trick): measureLabel reads 0 px
		// from a display:none element, and a zero-size rectangle places at
		// the home slot colliding with nothing. Without this, the labels of
		// the LAST recompute (a food court's cluster, say) place as
		// zero-size rects and no later event ever fixes them — the CBD
		// overlap gate caught exactly that in Firefox.
		for (const point of points) {
			const element = elements.current.get(point.key);
			if (!element) continue;
			const was = element.style.display;
			element.style.display = "";
			measureLabel(point.key, element, sizes.current);
			element.style.display = was;
		}
		update();
	}, [points, update]);
	useOverlayUpdate(map, update);
	useRecompute(map, recompute);

	return (
		<div className={`${className}s point-labels`} aria-hidden="true">
			{points.map((point) => (
				<div key={point.key} ref={(element) => { if (element) elements.current.set(point.key, element); else elements.current.delete(point.key); }} className={className} style={{ display: "none" }}>
					{point.name}
				</div>
			))}
		</div>
	);
}

const STATION_LAYERS = ["detail-station-dot"];
const LANDMARK_LAYERS = ["detail-landmark-dot"];
/** Supermarkets are never named: the pass reads only the pin and fruit-vegetable layers, never detail-supermarket-dot. */
const SHOPPING_LAYERS = [
	"detail-shopping-pin",
	"detail-fruit-veg-dot",
	"detail-cheap-eats-dot",
	"detail-budget-supermarket-dot",
];
/** Round 4: the services pass — named dots and the government pins, capped tighter than shopping (services are looked up, not browsed). */
const SERVICE_LAYERS = ["detail-service-dot", "detail-government-pin"];
const stationRank = () => 0;
const landmarkPriority = (p: Record<string, unknown>) => landmarkRank(p.class);
const shoppingPriority = (p: Record<string, unknown>) => shoppingRank(p.kind);
const servicePriority = (p: Record<string, unknown>) => serviceRank(p.kind);

export const StationLabels = () => <PointLabels owner="stations" layers={STATION_LAYERS} rank={stationRank} className="station-label" />;
export const LandmarkLabels = () => <PointLabels owner="landmarks" layers={LANDMARK_LAYERS} rank={landmarkPriority} className="landmark-label" />;
export const ShoppingLabels = () => <PointLabels owner="shopping" layers={SHOPPING_LAYERS} rank={shoppingPriority} className="shopping-label" />;
export const ServiceLabels = () => <PointLabels owner="services" layers={SERVICE_LAYERS} rank={servicePriority} className="service-label" max={16} />;

/** Street names along named freeways, arterials and streets; majors first. */
export function StreetLabels() {
	const { current: map } = useMap();
	const [candidates, setCandidates] = useState<StreetCandidate[]>([]);
	const elements = useRef(new Map<string, HTMLDivElement>());
	const sizes = useRef(new Map<string, { w: number; h: number }>());
	const last = useRef(0);
	const lastZoom = useRef(Number.NaN);
	const recompute = useCallback(() => {
		if (!map) return;
		last.current = performance.now();
		lastZoom.current = map.getZoom();
		const present = ["detail-freeway-fill", "detail-arterial-fill", "detail-street-fill"].filter((id) => map.getLayer(id));
		const features = present.length ? map.queryRenderedFeatures(undefined, { layers: present }) : [];
		setCandidates(toStreetCandidates(features as never[], (lngLat) => map.project(lngLat)));
	}, [map]);
	const update = useCallback(() => {
		if (!map) return;
		clearOwnLabels("streets");
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const zoom = map.getZoom();
		if (zoom < LABEL_MIN_ZOOM) {
			for (const element of elements.current.values()) element.style.display = "none";
			return;
		}
		if (performance.now() - last.current > RECOMPUTE_MS || Math.abs(zoom - lastZoom.current) > 0.05) recompute();
		const placed = [...labelFrame("streets")];
		const order = candidates.map((candidate) => {
			const element = elements.current.get(candidate.name);
			if (!element) return null;
			const point = map.project(candidate.anchor);
			const size = measureLabel(candidate.name, element, sizes.current);
			const box = textAABB(point, size.w, size.h, candidate.angle);
			return rectInsideViewport(box, width, height) ? { candidate, element, point, box } : null;
		}).filter((entry): entry is NonNullable<typeof entry> => entry !== null).sort((a, b) => a.candidate.rank - b.candidate.rank || b.candidate.lengthPx - a.candidate.lengthPx);
		const show = new Map<string, { x: number; y: number }>();
		for (const entry of order) {
			if (show.size >= MAX_STREETS) break;
			if (placed.some((rect) => rectsOverlap(entry.box, rect))) continue;
			placed.push(entry.box);
			placeLabel("streets", entry.box);
			show.set(entry.candidate.name, entry.point);
		}
		for (const [name, element] of elements.current) {
			const shown = show.get(name);
			const display = shown ? "" : "none";
			if (element.style.display !== display) element.style.display = display;
			if (shown) element.style.transform = `translate(-50%, -50%) translate(${shown.x}px, ${shown.y}px) rotate(${((candidates.find((c) => c.name === name)?.angle ?? 0) * 180) / Math.PI}deg)`;
		}
	}, [map, candidates, recompute]);
	useLayoutEffect(() => {
		for (const candidate of candidates) {
			const element = elements.current.get(candidate.name);
			if (!element) continue;
			const was = element.style.display;
			element.style.display = "";
			measureLabel(candidate.name, element, sizes.current);
			element.style.display = was;
		}
		update();
	}, [candidates, update]);
	useOverlayUpdate(map, update);
	useRecompute(map, recompute);
	return (
		<div className="street-labels" aria-hidden="true">
			{candidates.map((candidate) => (
				<div key={candidate.name} ref={(element) => { if (element) elements.current.set(candidate.name, element); else elements.current.delete(candidate.name); }} className="street-label" style={{ display: "none" }}>{candidate.name}</div>
			))}
		</div>
	);
}
