/**
 * The GIS toolkit (docs/features/toolkit/SPEC.md §3–§4): the bottom-centre
 * floating bar — the coordinate readout, the scale bar, the tool buttons —
 * and the bridge between the toolkit's tools and the map, in the
 * MeasureTools pattern: MapLibre's click (taps), the window capture-phase
 * keyboard, the double-click zoom, the crosshair cursor (the shared
 * `is-measuring` container class) and the pointer-tool coordination with
 * the measure store (§3.2). The corridor and profile drawings render in
 * the SVG overlay here; their cards sit in the stack above the bar.
 *
 * Rendered by MapCanvas inside <MapCanvasGL> after MeasureTools (§5).
 */
import type { FeatureCollection } from "geojson";
import { useEffect, useMemo, useState } from "react";
import { useMap, type MapRef } from "react-map-gl/maplibre";
import type { LngLat } from "../map/geometry";
import { useOverlayUpdate } from "../map/overlay";
import { hitRadius, nearestPoint, type ScreenPoint } from "../measure/layout";
import { useMeasure } from "../measure/store";
import { formatCircleLabel } from "../measure/format";
import { corridorRing } from "./corridor";
import { CorridorTool, describeCorridor } from "./CorridorTool";
import { classifyTarget, decideToolkitKey } from "./keyboard";
import { useToolkit, type ToolkitState, type ToolkitTool } from "./store";
import { tk } from "./strings";
import { CoordinateReadout } from "./readout";
import { ScaleBar } from "./ScaleBar";
import "./toolkit.css";

export type MapToolkitProps = {
	/** the map's credit line, verbatim into every export footer (§4.3) */
	credits: string;
	/** the localities, for the export footer's selected-suburb title (§4.3) */
	suburbs: FeatureCollection | null;
};

/* ---- the drawing scene (pure: the projector stands for the map) ------ */

type Projector = {
	project: (lngLat: LngLat) => ScreenPoint;
	viewport: { width: number; height: number };
};

const toPathData = (points: readonly ScreenPoint[], closed: boolean): string =>
	points
		.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
		.join(" ")
		.concat(closed ? " Z" : "");

export type ToolkitScene = {
	/** the corridor ring, closed (fill-rule evenodd in the CSS, §4.2) */
	corridorRingData: string | null;
	/** the corridor centerline, dashed navy */
	corridorLineData: string | null;
	/** the profile line */
	profileLineData: string | null;
	/** vertices of the active tool's line (dots only while it is active) */
	dots: ScreenPoint[];
	/** the view-centre crosshair (Enter adds a point here) */
	crosshair: ScreenPoint | null;
	empty: boolean;
};

/**
 * Everything the toolkit's overlay draws, in screen pixels. The corridor
 * ring and the profile line persist while other tools are active (§3.2's
 * circles rule); the dots and the crosshair belong to the active tool.
 */
export function buildToolkitScene(
	state: ToolkitState,
	projector: Projector,
	mapFocused: boolean,
): ToolkitScene {
	const { project, viewport } = projector;
	const scene: ToolkitScene = {
		corridorRingData: null,
		corridorLineData: null,
		profileLineData: null,
		dots: [],
		crosshair: null,
		empty: true,
	};

	if (state.corridor && state.corridor.points.length > 0) {
		const screen = state.corridor.points.map(project);
		scene.empty = false;
		scene.corridorLineData = toPathData(screen, false);
		if (state.corridor.points.length >= 2) {
			const ring = corridorRing(
				state.corridor.points,
				state.corridor.width,
			).map(project);
			scene.corridorRingData = toPathData(ring, true);
		}
		if (state.activeTool === "corridor") scene.dots = screen;
	}

	if (state.profile && state.profile.points.length > 0) {
		const screen = state.profile.points.map(project);
		scene.empty = false;
		scene.profileLineData = toPathData(screen, false);
		if (state.activeTool === "profile") scene.dots = screen;
	}

	if (
		mapFocused &&
		(state.activeTool === "corridor" || state.activeTool === "profile")
	) {
		scene.crosshair = { x: viewport.width / 2, y: viewport.height / 2 };
		scene.empty = false;
	}

	return scene;
}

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

function ToolkitDrawing({ mapFocused }: { mapFocused: boolean }) {
	const { current: map } = useMap();
	const state = useToolkit();
	// bumped on every map move so the scene below is rebuilt
	const [, setTick] = useState(0);
	useOverlayUpdate(map, () => setTick((n) => (n + 1) % 1_000_000));

	const scene = map
		? buildToolkitScene(state, projectorOf(map), mapFocused)
		: null;
	if (!scene || scene.empty) return null;
	return (
		<svg className="toolkit-overlay" aria-hidden="true">
			{scene.corridorRingData ? (
				<path className="toolkit-corridor-fill" d={scene.corridorRingData} />
			) : null}
			{scene.corridorLineData ? (
				<path className="toolkit-corridor-line" d={scene.corridorLineData} />
			) : null}
			{scene.profileLineData ? (
				<path className="toolkit-profile-line" d={scene.profileLineData} />
			) : null}
			{scene.dots.map((p, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a point has no id; a position-based key would remount the dot on every frame
				<circle key={i} className="toolkit-dot" cx={p.x} cy={p.y} r={4} />
			))}
			{scene.crosshair ? (
				<g
					className="toolkit-crosshair"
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

/* ---- the tap bridge (the measure makeTap pattern) -------------------- */

const coarsePointer = (): boolean =>
	typeof window !== "undefined" &&
	window.matchMedia("(pointer: coarse)").matches;

/** The result line for the live region, per tool. */
const describeActive = (state: ToolkitState): { announce: string } =>
	state.activeTool === "profile"
		? { announce: "" } // the profile's description lands with Phase 5's chart
		: describeCorridor(state.corridor);

/**
 * A tap or click on the map while a toolkit tool is active (§4.2's drawing
 * rules, the measure layout.ts rules imported, not copied): within the hit
 * radius the last point finishes and any other point moves; elsewhere a
 * point is added. A tap after finishing starts a new line.
 */
export function makeToolkitTap(map: {
	project: (lngLat: LngLat) => ScreenPoint;
}): (at: ScreenPoint, lngLat: LngLat) => void {
	return (at, lngLat) => {
		const state = useToolkit.getState();
		const tool = state.activeTool;
		if (tool !== "corridor" && tool !== "profile") return;
		const line = state[tool];
		if (!line) return;
		if (!line.finished) {
			const hit = nearestPoint(
				line.points.map(map.project),
				at,
				hitRadius(coarsePointer()),
			);
			const finishIndex = line.points.length - 1;
			if (hit >= 0 && hit === finishIndex && line.points.length >= 2) {
				state.finishLine();
				state.announce(
					tk("tk.announceFinished", {
						result: describeActive(useToolkit.getState()).announce,
					}),
				);
				return;
			}
			if (hit >= 0) {
				state.movePoint(hit, lngLat);
				state.announce(
					tk("tk.announcePointMoved", {
						result: describeActive(useToolkit.getState()).announce,
					}),
				);
				return;
			}
		}
		state.addPoint(lngLat);
		state.announce(
			tk("tk.announcePointAdded", {
				result: describeActive(useToolkit.getState()).announce,
			}),
		);
	};
}

const TOOL_KEY: Record<ToolkitTool, "tk.corridor" | "tk.elevation"> = {
	corridor: "tk.corridor",
	profile: "tk.elevation",
};

export default function MapToolkit(_props: MapToolkitProps) {
	const { current: map } = useMap();
	// a measure tool activating takes the pointer back: the toolkit's tool
	// deactivates, its drawing stays (§3.2)
	const measureTool = useMeasure((s) => s.activeTool);
	const activeTool = useToolkit((s) => s.activeTool);
	const announcement = useToolkit((s) => s.announcement);
	const [mapFocused, setMapFocused] = useState(false);

	useEffect(() => {
		if (measureTool) useToolkit.getState().deactivate();
	}, [measureTool]);

	const tap = useMemo(
		() =>
			map
				? makeToolkitTap({
						project: (lngLat) => {
							const p = map.project(lngLat);
							return { x: p.x, y: p.y };
						},
					})
				: null,
		[map],
	);

	// the map canvas has focus: Enter adds a point at the middle of the view
	useEffect(() => {
		if (!map) return;
		const canvas = map.getCanvas();
		const onFocus = (): void => setMapFocused(true);
		const onBlur = (): void => setMapFocused(false);
		canvas.addEventListener("focus", onFocus);
		canvas.addEventListener("blur", onBlur);
		return () => {
			canvas.removeEventListener("focus", onFocus);
			canvas.removeEventListener("blur", onBlur);
		};
	}, [map]);

	// taps: MapLibre's click already ignores drags and fires for touch too
	useEffect(() => {
		if (!map || !tap || !activeTool) return;
		const onClick = (event: {
			point: ScreenPoint;
			lngLat: { lng: number; lat: number };
		}): void => {
			tap(event.point, [event.lngLat.lng, event.lngLat.lat]);
		};
		map.on("click", onClick);
		return () => {
			map.off("click", onClick);
		};
	}, [map, tap, activeTool]);

	// double-click zoom is off while a tool is active; restored after.
	// The handler lives on the MapLibre Map, not on the react-map-gl ref
	// (the measure round's lesson: reach it through getMap()).
	useEffect(() => {
		if (!map || !activeTool) return;
		const doubleClickZoom = map.getMap().doubleClickZoom;
		const wasEnabled = doubleClickZoom.isEnabled();
		if (wasEnabled) doubleClickZoom.disable();
		return () => {
			if (wasEnabled) doubleClickZoom.enable();
		};
	}, [map, activeTool]);

	// the crosshair cursor and marker pass-through: the same `is-measuring`
	// container class the measure tools set (measure.css owns its rules)
	useEffect(() => {
		if (!map) return;
		const container = map.getContainer();
		if (activeTool) container.classList.add("is-measuring");
		else container.classList.remove("is-measuring");
		return () => {
			container.classList.remove("is-measuring");
		};
	}, [map, activeTool]);

	// the keyboard (§4.2): capture phase on window, only while a tool is active
	useEffect(() => {
		if (!activeTool) return;
		const onKeyDown = (event: KeyboardEvent): void => {
			const action = decideToolkitKey({
				key: event.key,
				tool: useToolkit.getState().activeTool,
				target: classifyTarget(event.target),
				mapFocused: map ? document.activeElement === map.getCanvas() : false,
			});
			if (action.type === "none") return;
			event.preventDefault();
			event.stopPropagation();
			const state = useToolkit.getState();
			switch (action.type) {
				case "off":
					state.turnOff();
					state.announce(tk("tk.announceCleared"));
					break;
				case "undo":
					state.undoPoint();
					state.announce(
						tk("tk.announceUndo", {
							result: describeActive(useToolkit.getState()).announce,
						}),
					);
					break;
				case "addCentrePoint": {
					if (!map) break;
					const centre = map.getCenter();
					state.addPoint([centre.lng, centre.lat]);
					state.announce(
						tk("tk.announcePointAdded", {
							result: describeActive(useToolkit.getState()).announce,
						}),
					);
					break;
				}
				case "widthUp":
				case "widthDown": {
					state.stepWidth(action.type === "widthUp" ? 1 : -1);
					state.announce(
						tk("tk.announceWidth", {
							width: formatCircleLabel(
								useToolkit.getState().corridor?.width ?? 0,
							),
						}),
					);
					break;
				}
			}
		};
		window.addEventListener("keydown", onKeyDown, { capture: true });
		return () => {
			window.removeEventListener("keydown", onKeyDown, { capture: true });
		};
	}, [activeTool, map]);

	/** A toolbar press: turn the tool on, or off if it is already active. */
	const press = (tool: ToolkitTool) => (): void => {
		const state = useToolkit.getState();
		const wasActive = state.activeTool === tool;
		state.toggleTool(tool);
		state.announce(
			wasActive
				? tk("tk.announceOff", { tool: tk(TOOL_KEY[tool]) })
				: tk("tk.announceOn", { tool: tk(TOOL_KEY[tool]) }),
		);
	};

	const turnOff = (): void => {
		const state = useToolkit.getState();
		state.turnOff();
		state.announce(tk("tk.announceCleared"));
	};

	return (
		<div className="toolkit-ui">
			<ToolkitDrawing mapFocused={mapFocused} />
			<div className="toolkit-stack">
				{activeTool === "corridor" ? (
					<CorridorTool onTurnOff={turnOff} />
				) : null}
				<fieldset className="toolkit-bar">
					<legend className="toolkit-legend">{tk("tk.legend")}</legend>
					<CoordinateReadout />
					<ScaleBar />
					<div className="toolkit-tools">
						<button
							type="button"
							className="toolkit-button"
							aria-pressed={activeTool === "corridor"}
							aria-label={tk("tk.corridor")}
							title={tk("tk.corridor")}
							data-toolkit-tool="corridor"
							onClick={press("corridor")}
						>
							<CorridorGlyph />
						</button>
					</div>
				</fieldset>
			</div>
			<div className="toolkit-live" role="status" aria-live="polite">
				{announcement ? (
					<span key={announcement.id}>{announcement.text}</span>
				) : null}
			</div>
		</div>
	);
}

/* ---- inline icon (20 px, stroke follows the button colour) ------------ */

const iconProps = {
	width: 20,
	height: 20,
	viewBox: "0 0 20 20",
	fill: "none",
	stroke: "currentColor",
	strokeWidth: 1.75,
	strokeLinecap: "round" as const,
	strokeLinejoin: "round" as const,
	focusable: false,
};

/** A buffered line: the dashed centerline inside a rounded band. */
function CorridorGlyph() {
	return (
		<svg {...iconProps} aria-hidden="true">
			<rect
				x="3.5"
				y="7"
				width="13"
				height="6"
				rx={3}
				fill="currentColor"
				fillOpacity={0.15}
				stroke="none"
			/>
			<path d="M4 10h12" strokeDasharray="2.5 2.5" />
		</svg>
	);
}
