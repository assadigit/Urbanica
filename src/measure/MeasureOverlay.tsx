/**
 * The measuring drawing: an SVG overlay (spec §5) positioned with
 * map.project() on every map move through useOverlayUpdate, like the name
 * overlays. It takes no pointer events except on its drag handles (44 px
 * invisible targets over every point and over the circle centre); taps on
 * the bare map arrive through MapLibre's click event in MeasureTools, which
 * owns the shared tap logic and is called back here for a tap on a handle.
 * Its labels sit above place names (the .measure-ui stacking order) and it
 * does not join the label collision registry.
 */
import {
	useEffect,
	useRef,
	useState,
	type PointerEvent as ReactPointerEvent,
} from "react";
import { useMap, type MapRef } from "react-map-gl/maplibre";
import type { LngLat } from "../map/geometry";
import { useOverlayUpdate } from "../map/overlay";
import {
	circleOutline,
	destinationPoint,
	haversine,
	initialBearing,
	pathLength,
} from "./geodesy";
import { formatCircleLabel, formatDistance } from "./format";
import {
	CIRCLE_LABEL_GAP,
	CIRCLE_LABEL_HEIGHT,
	layoutCircleLabels,
	segmentLabelText,
	segmentLabels,
	type CircleLabel,
	type ScreenPoint,
	type SegmentLabel,
	type Viewport,
} from "./layout";
import { radiiOf, useMeasure, type MeasureState } from "./store";

/** A tap on the map (or on a handle without dragging). */
export type MeasureTap = (at: ScreenPoint, lngLat: LngLat) => void;

/** What the overlay needs from the map to place the drawing. */
export type Projector = {
	project: (lngLat: LngLat) => ScreenPoint;
	viewport: Viewport;
};

export type Scene = {
	/** circle outlines, inner first */
	rings: { radius: number; data: string }[];
	circleLabels: CircleLabel[];
	/** the filled area shape (3 points or more), as a polygon points string */
	fillPoints: string | null;
	/** the distance line, or the area outline */
	lineData: string | null;
	/** vertices of the active distance / area drawing (dots and handles) */
	points: ScreenPoint[];
	segments: SegmentLabel[];
	total: { x: number; y: number; text: string } | null;
	/** the circle centre, when placed */
	centre: ScreenPoint | null;
	/** the centre can be dragged only while the circles tool is active */
	centreHandle: boolean;
	/** the view-centre crosshair (Enter adds a point here) */
	crosshair: ScreenPoint | null;
	/** nothing to draw */
	empty: boolean;
};

const toPathData = (points: readonly ScreenPoint[], closed: boolean): string =>
	points
		.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
		.join(" ")
		.concat(closed ? " Z" : "");

const toPointsAttribute = (points: readonly ScreenPoint[]): string =>
	points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

/** The map as a projector: canvas pixels, as map.project() returns them. */
const projectorOf = (map: MapRef): Projector => {
	const canvas = map.getCanvas();
	return {
		project: (lngLat) => {
			const p = map.project(lngLat);
			return { x: p.x, y: p.y };
		},
		viewport: { width: canvas.clientWidth, height: canvas.clientHeight },
	};
};

/** Pixel drag distance after which a press on a handle counts as a drag. */
export const DRAG_THRESHOLD_PX = 3;

/**
 * Everything the overlay draws, in screen pixels. Pure: the projector stands
 * for the map so the layout can be tested without one. `mapFocused` shows
 * the centre crosshair (Enter adds a point there, spec §3.6).
 */
export function buildScene(
	state: MeasureState,
	projector: Projector,
	mapFocused: boolean,
): Scene {
	const { project, viewport } = projector;
	const { activeTool, distance, area, circles } = state;
	const scene: Scene = {
		rings: [],
		circleLabels: [],
		fillPoints: null,
		lineData: null,
		points: [],
		segments: [],
		total: null,
		centre: null,
		centreHandle: false,
		crosshair: null,
		empty: true,
	};

	if (circles?.centre) {
		const centre = circles.centre;
		const centreScreen = project(centre);
		scene.centre = centreScreen;
		scene.centreHandle = activeTool === "circles";
		scene.empty = false;
		const labels: { radius: number; text: string; x: number; y: number }[] = [];
		for (const radius of radiiOf(circles)) {
			const outline = circleOutline(centre, radius).map(project);
			scene.rings.push({ radius, data: toPathData(outline, true) });
			const north = project(destinationPoint(centre, 0, radius));
			labels.push({
				radius,
				text: formatCircleLabel(radius),
				x: north.x,
				y: north.y,
			});
		}
		scene.circleLabels = layoutCircleLabels(labels);
	}

	const path =
		activeTool === "distance"
			? distance
			: activeTool === "area"
				? area
				: (distance ?? area);
	if (path && path.points.length > 0) {
		const isArea = path === area;
		const screen = path.points.map(project);
		scene.empty = false;
		scene.lineData = toPathData(screen, isArea && path.finished);
		const lengths = path.points.slice(1).map((p, i) => haversine(path.points[i], p));
		// the bearing pill rides on every segment label, distance and area
		// both (the toolkit round's §4.1)
		const bearings = path.points
			.slice(1)
			.map((p, i) => initialBearing(path.points[i], p));
		scene.segments = segmentLabels(screen, lengths, bearings);
		if (isArea && path.points.length >= 3)
			scene.fillPoints = toPointsAttribute(screen);
		if (!isArea && path.points.length >= 2) {
			const last = screen.at(-1);
			if (last)
				scene.total = {
					x: last.x,
					y: last.y,
					text: formatDistance(pathLength(path.points)),
				};
		}
		if (activeTool === "distance" || activeTool === "area")
			scene.points = screen;
	}

	if (mapFocused && (activeTool === "distance" || activeTool === "area")) {
		scene.crosshair = { x: viewport.width / 2, y: viewport.height / 2 };
		scene.empty = false;
	}

	return scene;
}

/** Pointer capture that tolerates engines without it (jsdom) or a stale pointer. */
const capture = (element: Element, pointerId: number): void => {
	try {
		element.setPointerCapture(pointerId);
	} catch {
		// not capturable: the pointer is no longer down
	}
};
const release = (element: Element, pointerId: number): void => {
	try {
		if (element.hasPointerCapture(pointerId))
			element.releasePointerCapture(pointerId);
	} catch {
		// nothing captured
	}
};

type DragKind = "point" | "centre";
type DragSession = {
	pointerId: number;
	kind: DragKind;
	index: number;
	moved: boolean;
	start: ScreenPoint;
};

export function MeasureOverlay({
	mapFocused,
	onTap,
	onDragEnd,
}: {
	mapFocused: boolean;
	onTap: MeasureTap;
	onDragEnd: () => void;
}) {
	const { current: map } = useMap();
	const state = useMeasure();
	const svg = useRef<SVGSVGElement | null>(null);
	const drag = useRef<DragSession | null>(null);
	// bumped on every map move so the scene below is rebuilt
	const [, setTick] = useState(0);

	useOverlayUpdate(map, () => setTick((n) => (n + 1) % 1_000_000));

	// rebuilt on every render: renders happen on store changes and map moves only
	const scene = map ? buildScene(state, projectorOf(map), mapFocused) : null;

	const localPoint = (event: ReactPointerEvent<SVGElement>): ScreenPoint => {
		const rect = (svg.current ?? event.currentTarget).getBoundingClientRect();
		return { x: event.clientX - rect.left, y: event.clientY - rect.top };
	};
	const toLngLat = (at: ScreenPoint): LngLat => {
		if (!map) return [0, 0];
		const ll = map.unproject([at.x, at.y]);
		return [ll.lng, ll.lat];
	};

	const onHandleDown = (
		event: ReactPointerEvent<SVGCircleElement>,
		kind: DragKind,
		index: number,
	): void => {
		if (event.pointerType === "mouse" && event.button !== 0) return;
		if (event.pointerType === "mouse") event.preventDefault();
		capture(event.currentTarget, event.pointerId);
		drag.current = {
			pointerId: event.pointerId,
			kind,
			index,
			moved: false,
			start: localPoint(event),
		};
	};
	const onHandleMove = (
		event: ReactPointerEvent<SVGCircleElement>,
	): void => {
		const session = drag.current;
		if (!session || session.pointerId !== event.pointerId) return;
		const at = localPoint(event);
		if (
			!session.moved &&
			Math.hypot(at.x - session.start.x, at.y - session.start.y) <
				DRAG_THRESHOLD_PX
		)
			return;
		session.moved = true;
		const lngLat = toLngLat(at);
		const store = useMeasure.getState();
		if (session.kind === "point") store.movePoint(session.index, lngLat);
		else store.moveCentre(lngLat);
	};
	const onHandleUp = (event: ReactPointerEvent<SVGCircleElement>): void => {
		const session = drag.current;
		if (!session || session.pointerId !== event.pointerId) return;
		drag.current = null;
		release(event.currentTarget, event.pointerId);
		if (session.moved) onDragEnd();
		else onTap(localPoint(event), toLngLat(localPoint(event)));
	};
	const onHandleCancel = (event: ReactPointerEvent<SVGCircleElement>): void => {
		if (drag.current?.pointerId === event.pointerId) drag.current = null;
	};

	// a drag must never outlive the drawing it belongs to
	useEffect(() => {
		if (!state.activeTool) drag.current = null;
	}, [state.activeTool]);

	if (!scene || scene.empty) return null;

	const handleEvents = (kind: DragKind, index: number) => ({
		onPointerDown: (event: ReactPointerEvent<SVGCircleElement>) =>
			onHandleDown(event, kind, index),
		onPointerMove: onHandleMove,
		onPointerUp: onHandleUp,
		onPointerCancel: onHandleCancel,
	});

	return (
		<svg ref={svg} className="measure-overlay" aria-hidden="true">
			{scene.rings.map((ring) => (
				<path key={ring.radius} className="measure-circle" d={ring.data} />
			))}
			{scene.circleLabels.map((label) =>
				label.shown ? (
					<g
						key={label.radius}
						className="measure-circle-label"
						transform={`translate(${label.x - label.width / 2} ${
							label.y - CIRCLE_LABEL_HEIGHT - CIRCLE_LABEL_GAP
						})`}
					>
						<rect width={label.width} height={CIRCLE_LABEL_HEIGHT} rx={CIRCLE_LABEL_HEIGHT / 2} />
						<text x={label.width / 2} y={CIRCLE_LABEL_HEIGHT / 2}>
							{label.text}
						</text>
					</g>
				) : null,
			)}
			{scene.fillPoints ? (
				<polygon className="measure-fill" points={scene.fillPoints} />
			) : null}
			{scene.lineData ? (
				<path className="measure-line" d={scene.lineData} />
			) : null}
			{scene.segments.map((segment, i) =>
				segment.shown ? (
					// biome-ignore lint/suspicious/noArrayIndexKey: points have no id; a position-based key would remount the element on every drag frame
					<text key={i} className="measure-label" x={segment.x} y={segment.y}>
						{segmentLabelText(segment.lengthM, segment.bearing)}
					</text>
				) : null,
			)}
			{scene.total ? (
				<text className="measure-total" x={scene.total.x} y={scene.total.y - 12}>
					{scene.total.text}
				</text>
			) : null}
			{scene.centre ? (
				<circle
					className="measure-centre-dot"
					cx={scene.centre.x}
					cy={scene.centre.y}
					r={5}
				/>
			) : null}
			{scene.points.map((p, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a point has no id; a position-based key would remount the dot on every drag frame
				<circle key={i} className="measure-dot" cx={p.x} cy={p.y} r={4} />
			))}
			{scene.points.map((p, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: same reason as the dots; the handle must keep its identity (and pointer capture) while dragged
				<circle key={`handle-${i}`} className="measure-handle" cx={p.x} cy={p.y} r={22} data-point-index={i} {...handleEvents("point", i)} />
			))}
			{scene.centre && scene.centreHandle ? (
				<circle
					className="measure-handle"
					data-centre-handle=""
					cx={scene.centre.x}
					cy={scene.centre.y}
					r={22}
					{...handleEvents("centre", 0)}
				/>
			) : null}
			{scene.crosshair ? (
				<g
					className="measure-crosshair"
					transform={`translate(${scene.crosshair.x} ${scene.crosshair.y})`}
				>
					<circle r={10} />
					<line x1={-16} x2={16} y1={0} y2={0} />
					<line x1={0} x2={0} y1={-16} y2={16} />
				</g>
			) : null}
		</svg>
	);
}
