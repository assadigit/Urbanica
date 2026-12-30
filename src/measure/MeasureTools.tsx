/**
 * The measuring tools (docs/features/measure/SPEC.md §3): a vertical toolbar
 * at the map's top right, a result card beside it, and the bridge between
 * the tools and the map — MapLibre's click (taps), the keyboard, the
 * double-click zoom, the crosshair cursor and the search-driven circle
 * centre. The drawing itself is MeasureOverlay, rendered here.
 *
 * State lives in the zustand store (memory only): it survives a visit to a
 * suburb page and is gone on reload. With no tool active nothing here
 * touches the map.
 */
import type { FeatureCollection } from "geojson";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMap } from "react-map-gl/maplibre";
import { useSelection } from "../core/store";
import { labelAnchor, type LngLat } from "../map/geometry";
import { circleOutline, pathLength, ringPerimeter, ringSelfIntersects, sphericalArea } from "./geodesy";
import { formatArea, formatCircleLabel, formatDistance } from "./format";
import { classifyTarget, decideKey, isFocusVisible } from "./keyboard";
import { hitRadius, initialSpacing, nearestPoint, type ScreenPoint } from "./layout";
import { MeasureOverlay } from "./MeasureOverlay";
import { radiiOf, SPACINGS_M, useMeasure, type CirclesState, type PathState, type Tool } from "./store";
import { tm } from "./strings";
import "./measure.css";

export type MeasureToolsProps = {
	/** the localities, for the search-driven circle centre (label anchors) */
	suburbs: FeatureCollection | null;
};

const TOOL_KEY = {
	distance: "measure.distance",
	area: "measure.area",
	circles: "measure.circles",
} as const;
const HELP_KEY = {
	distance: "measure.helpDistance",
	area: "measure.helpArea",
	circles: "measure.helpCircles",
} as const;

const joinRadii = (circles: CirclesState): string =>
	radiiOf(circles)
		.map(formatCircleLabel)
		.join(", ");

const circleCountText = (circles: CirclesState): string =>
	circles.count === 1
		? tm("measure.oneCircle")
		: tm("measure.circleCount", { count: circles.count });

export type Description = {
	/** the result line */
	primary: string;
	/** a second line under it, when there is one */
	secondary: string | null;
	/** the same result as one sentence for the live region */
	announce: string;
};

const pointCountText = (path: PathState): string =>
	path.points.length === 1
		? tm("measure.onePoint")
		: tm("measure.pointCount", { count: path.points.length });

/** The distance or area result for the card and the live region. */
export function describePath(
	tool: "distance" | "area",
	path: PathState | null,
): Description {
	if (!path || path.points.length === 0)
		return {
			primary: tm("measure.noPoints"),
			secondary: null,
			announce: tm("measure.noPoints"),
		};
	if (tool === "distance") {
		if (path.points.length < 2)
			return {
				primary: pointCountText(path),
				secondary: null,
				announce: pointCountText(path),
			};
		const distance = formatDistance(pathLength(path.points));
		return {
			primary: tm("measure.total", { distance }),
			secondary: null,
			announce: tm("measure.distanceResult", { distance }),
		};
	}
	const perimeter = formatDistance(ringPerimeter(path.points));
	if (path.points.length < 3)
		return {
			primary: pointCountText(path),
			secondary: null,
			announce: pointCountText(path),
		};
	const perimeterText = tm("measure.perimeter", { perimeter });
	if (ringSelfIntersects(path.points)) {
		const crossing = tm("measure.selfCrossing");
		return {
			primary: crossing,
			secondary: perimeterText,
			announce: `${crossing}. ${perimeterText}`,
		};
	}
	const area = formatArea(sphericalArea(path.points));
	return {
		primary: tm("measure.areaResult", { area }),
		secondary: perimeterText,
		announce: tm("measure.areaAnnounce", { area, perimeter }),
	};
}

/** The circles result for the card and the live region. */
export function describeCircles(circles: CirclesState | null): Description {
	if (!circles?.centre)
		return {
			primary: tm("measure.noCentre"),
			secondary: null,
			announce: tm("measure.noCentre"),
		};
	const radii = tm("measure.radii", { radii: joinRadii(circles) });
	const where = circles.suburb
		? tm("measure.centredOn", { name: circles.suburb })
		: circleCountText(circles);
	return { primary: where, secondary: radii, announce: `${where}. ${radii}` };
}

/**
 * A tap or click on the map while a tool is active (spec §3.2–3.5): circles
 * place or move the centre; distance and area add a point, except within the
 * hit radius of an existing point — the finish point finishes, any other
 * point moves there.
 */
export function makeTap(map: {
	project: (lngLat: LngLat) => ScreenPoint;
	unproject: (at: ScreenPoint) => LngLat;
	getCanvas: () => { clientWidth: number; clientHeight: number };
}): (at: ScreenPoint, lngLat: LngLat) => void {
	return (at, lngLat) => {
		const state = useMeasure.getState();
		const tool = state.activeTool;
		if (!tool) return;
		if (tool === "circles") {
			const first = state.circles?.centre == null;
			const { clientWidth, clientHeight } = map.getCanvas();
			const viewport = { width: clientWidth, height: clientHeight };
			const spacing = first
				? initialSpacing(
						(radius) => circleOutline(lngLat, radius).map(map.project),
						viewport,
					)
				: undefined;
			state.placeCentre(lngLat, spacing);
			const { announce } = describeCircles(useMeasure.getState().circles);
			state.announce(
				tm(first ? "measure.announceCentrePlaced" : "measure.announceCentreMoved", {
					result: announce,
				}),
			);
			return;
		}
		const path = tool === "distance" ? state.distance : state.area;
		if (!path) return;
		if (!path.finished) {
			const hit = nearestPoint(
				path.points.map(map.project),
				at,
				hitRadius(coarsePointer()),
			);
			const finishIndex = tool === "distance" ? path.points.length - 1 : 0;
			const enough = tool === "distance" ? 2 : 3;
			if (hit >= 0 && hit === finishIndex && path.points.length >= enough) {
				state.finish();
				state.announce(
					tm("measure.announceFinished", {
						result: describePath(tool, useMeasure.getState()[tool]).announce,
					}),
				);
				return;
			}
			if (hit >= 0) {
				state.movePoint(hit, lngLat);
				state.announce(
					tm("measure.announcePointMoved", {
						result: describePath(tool, useMeasure.getState()[tool]).announce,
					}),
				);
				return;
			}
		}
		state.addPoint(lngLat);
		state.announce(
			tm("measure.announcePointAdded", {
				result: describePath(tool, useMeasure.getState()[tool]).announce,
			}),
		);
	};
}

const coarsePointer = (): boolean =>
	typeof window !== "undefined" &&
	window.matchMedia("(pointer: coarse)").matches;

/** The suburb feature's label anchor and name, for the circles centre. */
const suburbAnchor = (
	suburbs: FeatureCollection,
	suburbId: string,
): { anchor: LngLat; name: string } | null => {
	const feature = suburbs.features.find(
		(candidate) => candidate.properties?.suburbId === suburbId,
	);
	if (!feature) return null;
	const anchor = labelAnchor(feature);
	const name = feature.properties?.name;
	if (!anchor || typeof name !== "string") return null;
	return { anchor, name };
};

export default function MeasureTools({ suburbs }: MeasureToolsProps) {
	const { current: map } = useMap();
	const activeTool = useMeasure((s) => s.activeTool);
	const hasDrawing = useMeasure((s) => s.hasDrawing());
	const announcement = useMeasure((s) => s.announcement);
	const selectedId = useSelection((s) => s.selectedId);
	const coarse = useMemo(() => coarsePointer(), []);
	const [mapFocused, setMapFocused] = useState(false);
	/** when Space was last handled as "add a circle" (ms), to ignore the click a focused button may still fire */
	const spaceHandledAt = useRef(0);
	/** the selection already seen by the circles tool (activation is not a pick) */
	const seenSelection = useRef<string | null>(selectedId);

	const tap = useMemo(
		() =>
			map
				? makeTap({
						project: (lngLat) => {
							const p = map.project(lngLat);
							return { x: p.x, y: p.y };
						},
						unproject: (at) => {
							const ll = map.unproject([at.x, at.y]);
							return [ll.lng, ll.lat];
						},
						getCanvas: () => map.getCanvas(),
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

	// taps: MapLibre's click already ignores drags (its click tolerance) and
	// fires for touch taps too
	useEffect(() => {
		if (!map || !tap || !activeTool) return;
		const onClick = (event: { point: ScreenPoint; lngLat: { lng: number; lat: number } }): void => {
			tap(event.point, [event.lngLat.lng, event.lngLat.lat]);
		};
		map.on("click", onClick);
		return () => {
			map.off("click", onClick);
		};
	}, [map, tap, activeTool]);

	// double-click zoom is off while a tool is active; restored after.
	// The handler lives on the MapLibre Map, not on the react-map-gl ref:
	// the ref copies the Map's function methods only (createRef), so
	// `map.doubleClickZoom` is undefined — reach it through getMap().
	useEffect(() => {
		if (!map || !activeTool) return;
		const doubleClickZoom = map.getMap().doubleClickZoom;
		const wasEnabled = doubleClickZoom.isEnabled();
		if (wasEnabled) doubleClickZoom.disable();
		return () => {
			if (wasEnabled) doubleClickZoom.enable();
		};
	}, [map, activeTool]);

	// crosshair cursor and pass-through markers (measure.css, .is-measuring)
	useEffect(() => {
		if (!map) return;
		const container = map.getContainer();
		if (activeTool) container.classList.add("is-measuring");
		else container.classList.remove("is-measuring");
		return () => {
			container.classList.remove("is-measuring");
		};
	}, [map, activeTool]);

	// the keyboard (spec §3.6): capture phase on window, only while a tool is active
	useEffect(() => {
		if (!activeTool) return;
		let spaceHandled = false;
		const onKeyDown = (event: KeyboardEvent): void => {
			const target = classifyTarget(event.target);
			const action = decideKey({
				key: event.key,
				tool: useMeasure.getState().activeTool,
				target,
				focusVisible: isFocusVisible(event.target),
				mapFocused: map ? document.activeElement === map.getCanvas() : false,
			});
			if (action.type === "none") return;
			event.preventDefault();
			event.stopPropagation();
			const state = useMeasure.getState();
			if (event.key === " ") {
				spaceHandled = true;
				spaceHandledAt.current = Date.now();
			}
			switch (action.type) {
				case "off":
					state.turnOff();
					state.announce(tm("measure.announceOff"));
					break;
				case "undo": {
					const tool = state.activeTool;
					state.undo();
					if (tool === "distance" || tool === "area")
						state.announce(
							tm("measure.announceUndo", {
								result: describePath(tool, useMeasure.getState()[tool]).announce,
							}),
						);
					break;
				}
				case "addCircle":
					state.addCircle();
					state.announce(
						tm("measure.announceCircles", {
							result: describeCircles(useMeasure.getState().circles).announce,
						}),
					);
					break;
				case "removeCircle":
					state.removeCircle();
					state.announce(
						tm("measure.announceCircles", {
							result: describeCircles(useMeasure.getState().circles).announce,
						}),
					);
					break;
				case "addCentrePoint": {
					if (!map) break;
					const centre = map.getCenter();
					state.addPoint([centre.lng, centre.lat]);
					const tool = state.activeTool;
					if (tool === "distance" || tool === "area")
						state.announce(
							tm("measure.announcePointAdded", {
								result: describePath(tool, useMeasure.getState()[tool]).announce,
							}),
						);
					break;
				}
				default:
					break;
			}
		};
		// a button that holds focus after a mouse click would still fire its
		// click on Space keyup: swallow that too
		const onKeyUp = (event: KeyboardEvent): void => {
			if (event.key !== " " || !spaceHandled) return;
			spaceHandled = false;
			event.preventDefault();
			event.stopPropagation();
		};
		window.addEventListener("keydown", onKeyDown, { capture: true });
		window.addEventListener("keyup", onKeyUp, { capture: true });
		return () => {
			window.removeEventListener("keydown", onKeyDown, { capture: true });
			window.removeEventListener("keyup", onKeyUp, { capture: true });
		};
	}, [activeTool, map]);

	// circles follow the search box: picking a suburb moves the centre to
	// its label anchor (spec §3.5). Search behaviour itself is unchanged.
	useEffect(() => {
		if (activeTool !== "circles") {
			// not ours: just keep up, so activating the tool is not a "pick"
			seenSelection.current = selectedId;
			return;
		}
		if (seenSelection.current === selectedId) return;
		seenSelection.current = selectedId;
		if (!selectedId || !suburbs) return;
		const found = suburbAnchor(suburbs, selectedId);
		if (!found) return;
		useMeasure.getState().centreOnSuburb(found.anchor, found.name);
		useMeasure.getState().announce(
			tm("measure.announceCentreMoved", {
				result: describeCircles(useMeasure.getState().circles).announce,
			}),
		);
	}, [activeTool, selectedId, suburbs]);

	const announceAfterDrag = useCallback(() => {
		const state = useMeasure.getState();
		const tool = state.activeTool;
		if (tool === "circles") {
			state.announce(
				tm("measure.announceCentreMoved", {
					result: describeCircles(state.circles).announce,
				}),
			);
		} else if (tool) {
			state.announce(
				tm("measure.announcePointMoved", {
					result: describePath(tool, state[tool]).announce,
				}),
			);
		}
	}, []);

	/** A toolbar press: ignore the click a mouse-focused button fires for a Space we already handled. */
	const press = (tool: Tool) => (event: { detail: number }) => {
		if (event.detail === 0 && Date.now() - spaceHandledAt.current < 500) return;
		const state = useMeasure.getState();
		const wasActive = state.activeTool === tool;
		state.toggle(tool);
		if (wasActive) state.announce(tm("measure.announceOff"));
	};

	const turnOff = (): void => {
		const state = useMeasure.getState();
		state.turnOff();
		state.announce(tm("measure.announceOff"));
	};
	const clearAll = (): void => {
		const state = useMeasure.getState();
		state.clearAll();
		state.announce(tm("measure.announceCleared"));
	};

	return (
		<div className={`measure-ui${activeTool ? " is-measuring" : ""}`}>
			<MeasureOverlay mapFocused={mapFocused} onTap={tap ?? noopTap} onDragEnd={announceAfterDrag} />
			<fieldset className="measure-toolbar">
				<legend className="measure-legend">{tm("measure.toolbar")}</legend>
				<ToolButton tool="distance" active={activeTool === "distance"} onPress={press("distance")} />
				<ToolButton tool="area" active={activeTool === "area"} onPress={press("area")} />
				<ToolButton tool="circles" active={activeTool === "circles"} onPress={press("circles")} />
				{hasDrawing ? (
					<button
						type="button"
						className="measure-button measure-clear"
						aria-label={tm("measure.clearAll")}
						title={tm("measure.clearAll")}
						onClick={clearAll}
					>
						<ClearGlyph />
					</button>
				) : null}
			</fieldset>
			{activeTool ? <MeasureCard tool={activeTool} coarse={coarse} onTurnOff={turnOff} /> : null}
			<div className="measure-live" role="status" aria-live="polite">
				{announcement ? <span key={announcement.id}>{announcement.text}</span> : null}
			</div>
		</div>
	);
}

const noopTap = (): void => {};

function ToolButton({
	tool,
	active,
	onPress,
}: {
	tool: Tool;
	active: boolean;
	onPress: (event: { detail: number }) => void;
}) {
	return (
		<button
			type="button"
			className="measure-button"
			aria-pressed={active}
			aria-label={tm(TOOL_KEY[tool])}
			title={tm(TOOL_KEY[tool])}
			data-measure-tool={tool}
			onClick={onPress}
		>
			{tool === "distance" ? <DistanceGlyph /> : tool === "area" ? <AreaGlyph /> : <CirclesGlyph />}
		</button>
	);
}

function MeasureCard({
	tool,
	coarse,
	onTurnOff,
}: {
	tool: Tool;
	coarse: boolean;
	onTurnOff: () => void;
}) {
	const distance = useMeasure((s) => s.distance);
	const area = useMeasure((s) => s.area);
	const circles = useMeasure((s) => s.circles);
	const path = tool === "distance" ? distance : tool === "area" ? area : null;
	const description =
		tool === "circles" ? describeCircles(circles) : describePath(tool, path);
	const canFinish = path
		? path.points.length >= (tool === "distance" ? 2 : 3) && !path.finished
		: false;

	// these controls exist on the distance and area cards only
	const pathTool = tool === "area" ? "area" : "distance";
	const undo = (): void => {
		const state = useMeasure.getState();
		state.undo();
		state.announce(
			tm("measure.announceUndo", {
				result: describePath(pathTool, useMeasure.getState()[pathTool]).announce,
			}),
		);
	};
	const finish = (): void => {
		const state = useMeasure.getState();
		state.finish();
		state.announce(
			tm("measure.announceFinished", {
				result: describePath(pathTool, useMeasure.getState()[pathTool]).announce,
			}),
		);
	};
	const step = (direction: 1 | -1): void => {
		const state = useMeasure.getState();
		if (direction === 1) state.addCircle();
		else state.removeCircle();
		state.announce(
			tm("measure.announceCircles", {
				result: describeCircles(useMeasure.getState().circles).announce,
			}),
		);
	};

	return (
		<section className="measure-card" aria-label={tm(TOOL_KEY[tool])} data-measure-card={tool}>
			<button
				type="button"
				className="measure-card-close"
				aria-label={tm("measure.turnOff")}
				title={tm("measure.turnOff")}
				onClick={onTurnOff}
			>
				<span aria-hidden="true">×</span>
			</button>
			<div className="measure-result">
				{description.primary}
				{description.secondary ? (
					<span className="measure-result-secondary">{description.secondary}</span>
				) : null}
			</div>
			<p className="measure-help">{tm(HELP_KEY[tool])}</p>
			{tool === "circles" && circles ? (
				<>
					<div className="measure-controls">
						<button
							type="button"
							className="measure-step"
							aria-label={tm("measure.removeCircle")}
							title={tm("measure.removeCircle")}
							disabled={circles.count <= 1}
							onClick={() => step(-1)}
						>
							<span aria-hidden="true">−</span>
						</button>
						<span className="measure-circle-count" aria-hidden="true">
							{circles.count}
						</span>
						<button
							type="button"
							className="measure-step"
							aria-label={tm("measure.addCircle")}
							title={tm("measure.addCircle")}
							aria-keyshortcuts="Space"
							disabled={circles.count >= 10}
							onClick={() => step(1)}
						>
							<span aria-hidden="true">+</span>
							{coarse ? null : <kbd className="measure-key-hint">{tm("measure.spaceHint")}</kbd>}
						</button>
					</div>
					<label className="measure-spacing">
						<span>{tm("measure.spacing")}</span>
						<select
							aria-label={tm("measure.spacing")}
							value={circles.spacing}
							onChange={(event) => useMeasure.getState().setSpacing(Number(event.target.value))}
						>
							{SPACINGS_M.map((spacing) => (
								<option key={spacing} value={spacing}>
									{formatCircleLabel(spacing)}
								</option>
							))}
						</select>
					</label>
				</>
			) : (
				<div className="measure-controls">
					<button
						type="button"
						onClick={undo}
						disabled={!path || path.points.length === 0}
					>
						{tm("measure.undo")}
					</button>
					<button type="button" className="measure-done" onClick={finish} disabled={!canFinish}>
						{tm("measure.done")}
					</button>
				</div>
			)}
		</section>
	);
}

/* ---- inline icons (20 px, stroke follows the button colour) ------------ */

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

function DistanceGlyph() {
	return (
		<svg {...iconProps} aria-hidden="true">
			<path d="M5.5 14.5 14.5 5.5" />
			<circle cx="5" cy="15" r="2" fill="currentColor" />
			<circle cx="15" cy="5" r="2" fill="currentColor" />
		</svg>
	);
}

function AreaGlyph() {
	return (
		<svg {...iconProps} aria-hidden="true">
			<path
				d="M5 15.5 7.5 5.5 15.5 7 14.5 15.5Z"
				fill="currentColor"
				fillOpacity="0.15"
			/>
		</svg>
	);
}

function CirclesGlyph() {
	return (
		<svg {...iconProps} aria-hidden="true">
			<circle cx="10" cy="10" r="8" />
			<circle cx="10" cy="10" r="4.5" />
			<circle cx="10" cy="10" r="1" fill="currentColor" />
		</svg>
	);
}

function ClearGlyph() {
	return (
		<svg {...iconProps} aria-hidden="true">
			<path d="M4 6h12M8 6V4.5h4V6M6 6l1 10.5h6L14 6M8.5 9v4.5M11.5 9v4.5" />
		</svg>
	);
}
