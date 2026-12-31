/**
 * The GIS toolkit (docs/features/toolkit/SPEC.md §3–§4): the bottom-centre
 * floating bar — the coordinate readout, the scale bar, the tool buttons —
 * and the bridge between the toolkit's tools and the map, in the
 * MeasureTools pattern: canvas pointer taps (../measure/tap — MapLibre's
 * click drops any tap that drifts ≥3 px), the window capture-phase
 * keyboard, the double-click zoom, the crosshair cursor (the shared
 * `is-measuring` container class) and the pointer-tool coordination with
 * the measure store (§3.2). The corridor and profile drawings render in
 * the SVG overlay here; their cards sit in the stack above the bar.
 *
 * Rendered by MapCanvas inside <MapCanvasGL> after MeasureTools (§5).
 */
import type { FeatureCollection } from "geojson";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMap, type MapRef } from "react-map-gl/maplibre";
import type { LngLat } from "../map/geometry";
import { useOverlayUpdate } from "../map/overlay";
import { hitRadius, nearestPoint, type ScreenPoint } from "../measure/layout";
import { useMeasure } from "../measure/store";
import { attachMapTap } from "../measure/tap";
import { formatCircleLabel } from "../measure/format";
import { corridorRing } from "./corridor";
import { CorridorTool, describeCorridor } from "./CorridorTool";
import {
	buildFooter,
	collectScene,
	DEFAULT_EXPORT_OVERLAYS,
	embedLandmarkImages,
	hideNativeLayers,
	withNativeLayersHidden,
	type ExportOverlays,
	type NativeLayerMap,
} from "./export/scene";
import { ElevationCard, describeProfile } from "./elevation/Chart";
import { buildProfile } from "./elevation/profile";
import { composePng } from "./export/compose-png";
import { composeSvg } from "./export/compose-svg";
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
		? describeProfile(state.profile)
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

/* ---- the export glue (§4.3) ------------------------------------------ */

/**
 * The canvas captured without preserveDrawingBuffer (§4.3):
 * triggerRepaint, then once("render"), then toDataURL inside the callback.
 * The handler lives on the MapLibre Map through getMap() — the ref copies
 * function methods only.
 */
export function captureCanvas(map: MapRef): Promise<string> {
	return new Promise((resolve, reject) => {
		try {
			const target = map.getMap() as unknown as {
				triggerRepaint: () => void;
				once: (type: string, listener: () => void) => void;
			};
			target.triggerRepaint();
			target.once("render", () => {
				try {
					resolve(map.getCanvas().toDataURL("image/png"));
				} catch (error) {
					reject(error as Error);
				}
			});
		} catch (error) {
			reject(error as Error);
		}
	});
}

/** Trigger a browser download of `blob` as `filename` (§4.3's blob anchor). */
export function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.download = filename;
	anchor.rel = "noopener";
	document.body.appendChild(anchor);
	anchor.click();
	anchor.remove();
	window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const slug = (name: string): string =>
	name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");

/** `urbanica-<suburb|map>-YYYYMMDD.png` (§4.3). */
export function exportFilename(title: string, ext: "png" | "svg"): string {
	const now = new Date();
	const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
		now.getDate(),
	).padStart(2, "0")}`;
	return `urbanica-${slug(title) || "map"}-${stamp}.${ext}`;
}

export default function MapToolkit(props: MapToolkitProps) {
	const { current: map } = useMap();
	const { credits, suburbs } = props;
	// a measure tool activating takes the pointer back: the toolkit's tool
	// deactivates, its drawing stays (§3.2)
	const measureTool = useMeasure((s) => s.activeTool);
	const open = useToolkit((s) => s.open);
	const activeTool = useToolkit((s) => s.activeTool);
	const announcement = useToolkit((s) => s.announcement);
	const exportOpen = useToolkit((s) => s.exportOpen);
	const profileState = useToolkit((s) => s.profile);
	const [mapFocused, setMapFocused] = useState(false);
	// the export checkboxes: every overlay included unless unticked
	const [exportOverlays, setExportOverlays] = useState<ExportOverlays>(
		DEFAULT_EXPORT_OVERLAYS,
	);
	const printLine = useRef<HTMLParagraphElement>(null);
	const printCredits = useRef<HTMLParagraphElement>(null);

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

	// taps: our own pointer tap detection (../measure/tap), not MapLibre's
	// click — that drops any tap drifting ≥3 px, which is most real
	// finger/trackpad taps, so no point was ever added. A drift over the
	// tap threshold is still a pan and adds nothing.
	useEffect(() => {
		if (!map || !tap || !activeTool) return;
		return attachMapTap(map, tap);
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

	/* ---- the elevation fetch (§4.4): a finished line, sampled once ------ */

	/* The effect re-runs only when one of these three primitives changes
	   (finished, status, the points array's identity) — the deliberately
	   narrow deps of the subscribed slice. The body reads each one, so the
	   exhaustive-deps rule holds without a suppression. */
	const profileFinished = profileState?.finished;
	const profileStatus = profileState?.status;
	const profilePoints = profileState?.points;
	useEffect(() => {
		if (!profileFinished || !profilePoints || profileStatus !== "drawing")
			return;
		// the fetch owns this exact line: a redraw replaces the points array
		// and the stale result is dropped. The guard is the array's identity —
		// the status updates below replace the state object but keep the
		// points, so they must not read as a redraw (and no cleanup flag:
		// this effect's own "loading" write re-runs it, which would cancel
		// the fetch it started).
		const points = profilePoints;
		const state = useToolkit.getState();
		state.setProfileStatus("loading");
		buildProfile(points).then((result) => {
			const current = useToolkit.getState();
			if (current.profile?.points !== points) return;
			if (result.kind === "ready") {
				current.setProfileStatus("ready", result.samples);
				current.announce(tk("tk.announceReady"));
			} else if (result.kind === "tooLong") {
				current.setProfileStatus("tooLong");
				current.announce(tk("tk.announceTooLong"));
			} else {
				current.setProfileStatus("unavailable");
				current.announce(tk("tk.announceUnavailable"));
			}
		});
	}, [profileFinished, profileStatus, profilePoints]);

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

	/** The compact "Tools" button / the bar's hide control. */
	const setOpen = (next: boolean) => (): void => {
		const state = useToolkit.getState();
		state.setOpen(next);
		state.announce(
			tk(next ? "tk.announceToolsShown" : "tk.announceToolsHidden"),
		);
	};

	/* ---- the export actions (§4.3): one-shot, never toggles ------------- */

	const gatherScene = async (): Promise<
		Awaited<ReturnType<typeof collectScene>>
	> => {
		if (!map) throw new Error("no map");
		// native in-canvas labels are baked into the capture, so an
		// unticked Labels/Landmarks hides those layers first and the
		// screen map is restored straight after the capture
		const canvasDataUrl = await withNativeLayersHidden(
			map.getMap() as unknown as NativeLayerMap,
			exportOverlays,
			() => captureCanvas(map),
		);
		const scene = collectScene({
			map,
			canvasDataUrl,
			credits,
			suburbs,
			format: useToolkit.getState().coordinateFormat,
			overlays: exportOverlays,
		});
		// landmark pictures become data URLs so PNG and SVG stand alone
		return embedLandmarkImages(scene);
	};

	const exportPng = async (): Promise<void> => {
		try {
			const scene = await gatherScene();
			const composed = await composePng(scene, window.devicePixelRatio || 1);
			const blob = await new Promise<Blob | null>((resolve) =>
				composed.toBlob(resolve, "image/png"),
			);
			if (!blob) throw new Error("toBlob returned nothing");
			downloadBlob(blob, exportFilename(scene.footer.title, "png"));
			useToolkit.getState().announce(tk("tk.announceExported"));
		} catch {
			useToolkit.getState().announce(tk("tk.exportFailed"));
		}
	};

	const exportSvg = async (): Promise<void> => {
		try {
			const scene = await gatherScene();
			const svg = composeSvg(scene);
			downloadBlob(
				new Blob([svg], { type: "image/svg+xml" }),
				exportFilename(scene.footer.title, "svg"),
			);
			useToolkit.getState().announce(tk("tk.announceExported"));
		} catch {
			useToolkit.getState().announce(tk("tk.exportFailed"));
		}
	};

	/**
	 * Print: the same footer text as a header block above the map (§4.3),
	 * honouring the same checkboxes — unticked overlays hide through
	 * print-only classes (DOM overlays) and hidden native layers
	 * (in-canvas labels), restored when printing finishes.
	 */
	const printMap = async (): Promise<void> => {
		if (map) {
			const footer = buildFooter({
				map,
				credits,
				suburbs,
				format: useToolkit.getState().coordinateFormat,
			});
			if (printLine.current)
				printLine.current.textContent = `${footer.title}  ·  ${footer.date}  ·  ${footer.rf}  ·  ${footer.centre}`;
			if (printCredits.current)
				printCredits.current.textContent = footer.credits;
		}
		const root = document.documentElement;
		const classes: string[] = [];
		if (!exportOverlays.landmarks) classes.push("export-hide-landmarks");
		if (!exportOverlays.labels) classes.push("export-hide-labels");
		if (!exportOverlays.drawings) classes.push("export-hide-drawings");
		root.classList.add(...classes);
		const restoreLayers = map
			? hideNativeLayers(map.getMap() as unknown as NativeLayerMap, exportOverlays)
			: () => {};
		let restored = false;
		const restore = (): void => {
			if (restored) return;
			restored = true;
			root.classList.remove(...classes);
			restoreLayers();
			window.removeEventListener("afterprint", restore);
		};
		window.addEventListener("afterprint", restore);
		// safety net if afterprint never fires (some print-to-PDF paths)
		window.setTimeout(restore, 60_000);
		if (classes.length > 0 || !exportOverlays.labels) {
			// let the hidden native layers repaint before the snapshot
			await new Promise((resolve) => window.setTimeout(resolve, 50));
		}
		window.print();
	};

	return (
		<div className="toolkit-ui">
			<ToolkitDrawing mapFocused={mapFocused} />
			{/* the print header block: filled at print time, hidden on screen */}
			<div className="toolkit-print-header" aria-hidden="true">
				<p className="toolkit-print-line" ref={printLine} />
				<p className="toolkit-print-credits" ref={printCredits} />
			</div>
			<div className={`toolkit-stack${open ? "" : " is-closed"}`}>
				{!open ? (
					/* hidden by default: one compact button, nothing else */
					<button
						type="button"
						className="toolkit-open-button"
						aria-expanded={false}
						onClick={setOpen(true)}
					>
						{tk("tk.tools")}
					</button>
				) : null}
				{open && activeTool === "corridor" ? (
					<CorridorTool onTurnOff={turnOff} />
				) : null}
				{open && activeTool === "profile" ? (
					<ElevationCard onTurnOff={turnOff} />
				) : null}
				{open && exportOpen ? (
					<section
						className="toolkit-card"
						aria-label={tk("tk.export")}
						data-toolkit-card="export"
					>
						<button
							type="button"
							className="toolkit-card-close"
							aria-label={tk("tk.exportClose")}
							title={tk("tk.exportClose")}
							onClick={() => useToolkit.getState().setExportOpen(false)}
						>
							<span aria-hidden="true">×</span>
						</button>
						<div className="toolkit-result">{tk("tk.export")}</div>
						<fieldset className="toolkit-export-overlays">
							<legend>{tk("tk.includeInExport")}</legend>
							<label className="toolkit-export-overlay">
								<input
									type="checkbox"
									checked={
										exportOverlays.landmarks &&
										exportOverlays.labels &&
										exportOverlays.drawings
									}
									onChange={(event) => {
										const on = event.target.checked;
										setExportOverlays({
											landmarks: on,
											labels: on,
											drawings: on,
										});
									}}
								/>
								{tk("tk.allOverlays")}
							</label>
							{(
								[
									["landmarks", "tk.overlayLandmarks"],
									["labels", "tk.overlayLabels"],
									["drawings", "tk.overlayDrawings"],
								] as const
							).map(([key, labelKey]) => (
								<label key={key} className="toolkit-export-overlay">
									<input
										type="checkbox"
										checked={exportOverlays[key]}
										onChange={(event) =>
											setExportOverlays((current) => ({
												...current,
												[key]: event.target.checked,
											}))
										}
									/>
									{tk(labelKey)}
								</label>
							))}
						</fieldset>
						<div className="toolkit-controls toolkit-export-actions">
							<button type="button" onClick={() => void exportPng()}>
								{tk("tk.downloadPng")}
							</button>
							<button type="button" onClick={() => void exportSvg()}>
								{tk("tk.downloadSvg")}
							</button>
							<button type="button" onClick={() => void printMap()}>
								{tk("tk.print")}
							</button>
						</div>
					</section>
				) : null}
				{open ? (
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
						<button
							type="button"
							className="toolkit-button"
							aria-pressed={activeTool === "profile"}
							aria-label={tk("tk.elevation")}
							title={tk("tk.elevation")}
							data-toolkit-tool="profile"
							onClick={press("profile")}
						>
							<ElevationGlyph />
						</button>
						<button
							type="button"
							className="toolkit-button"
							aria-expanded={exportOpen}
							aria-label={tk("tk.export")}
							title={tk("tk.export")}
							data-toolkit-tool="export"
							onClick={() => useToolkit.getState().setExportOpen(!exportOpen)}
						>
							<ExportGlyph />
						</button>
						<button
							type="button"
							className="toolkit-button toolkit-hide-button"
							aria-expanded={true}
							aria-label={tk("tk.hideTools")}
							title={tk("tk.hideTools")}
							onClick={setOpen(false)}
						>
							<span aria-hidden="true">×</span>
						</button>
					</div>
				</fieldset>
				) : null}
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

/** A mountain skyline: the elevation profile's horizon. */
function ElevationGlyph() {
	return (
		<svg {...iconProps} aria-hidden="true">
			<path d="M3 15.5 8 8l3 4 2.5-4L17 15.5" />
			<path d="M3 15.5h14" />
		</svg>
	);
}

/** A download out of a tray (the export card's one-shot actions). */
function ExportGlyph() {
	return (
		<svg {...iconProps} aria-hidden="true">
			<path d="M10 3.5v8m0 0 3-3m-3 3-3-3" />
			<path d="M4 13.5v1.5a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-1.5" />
		</svg>
	);
}
