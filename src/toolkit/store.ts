/**
 * State for the GIS toolkit (docs/features/toolkit/SPEC.md §3.2, §4.2,
 * §4.4): the coordinate format, the corridor buffer, the elevation profile
 * line and which toolkit tool owns the pointer.
 *
 * Memory only, like the measure store — nothing survives a reload.
 *
 * One pointer tool at a time across the whole map (§3.2): activating a
 * toolkit tool calls the measure store's `turnOff()` (the spec's letter —
 * an active measure drawing is removed with it, exactly as × does there,
 * while any *inactive* measure drawing, the circles rule, persists);
 * activating a measure tool deactivates the toolkit's tool but keeps its
 * drawing — the corridor ring and the profile line stay visible while
 * measuring distance, and vice versa.
 */
import { create } from "zustand";
import type { LngLat } from "../map/geometry";
import { useMeasure } from "../measure/store";

export type ToolkitTool = "corridor" | "profile";
export type CoordinateFormat = "dd" | "mga";

/** Corridor buffer widths, ascending (§4.2 — the circles spacing pattern). */
export const CORRIDOR_WIDTHS_M = [50, 100, 250, 500, 1000, 2000] as const;
/** The §6 closed-form gate's width is the default. */
export const DEFAULT_CORRIDOR_WIDTH_M = 100;

export type LineState = { points: LngLat[]; finished: boolean };

export type CorridorState = LineState & {
	/** half-width of the buffer, metres (a CORRIDOR_WIDTHS_M member) */
	width: number;
};

export type ProfileStatus =
	"drawing" | "loading" | "ready" | "unavailable" | "tooLong";

export type ProfileSample = {
	/** cumulative ground distance along the line, metres */
	distance: number;
	/** elevation, metres (negative is bathymetry, shown as-is) */
	elevation: number;
};

export type ProfileState = LineState & {
	status: ProfileStatus;
	/** the sampled profile once status is "ready" */
	samples: ProfileSample[] | null;
};

export type Announcement = { id: number; text: string };

const isWidth = (value: number): value is (typeof CORRIDOR_WIDTHS_M)[number] =>
	(CORRIDOR_WIDTHS_M as readonly number[]).includes(value);

export type ToolkitState = {
	/**
	 * The toolkit bar is showing. Hidden by default (owner request,
	 * 2026-12-31): the GIS tools are a technical, optional extra, so a
	 * fresh load shows only the compact "Tools" button. Memory only like
	 * the rest of this store — nothing is persisted, so no stored state
	 * can force it open on a fresh load.
	 */
	open: boolean;
	/** The toolkit tool that receives taps, or null when none does. */
	activeTool: ToolkitTool | null;
	coordinateFormat: CoordinateFormat;
	/** Persists while other tools are active (the circles rule, §3.2). */
	corridor: CorridorState | null;
	profile: ProfileState | null;
	/** The export card is open (a one-shot menu, not a pointer tool). */
	exportOpen: boolean;
	/** Latest text for the aria-live region, the measure pattern. */
	announcement: Announcement | null;

	setFormat: (format: CoordinateFormat) => void;
	/**
	 * Show or hide the bar. Hiding releases the pointer (the active tool
	 * deactivates, its drawing stays — the circles rule) and closes the
	 * export card, so nothing toolkit-shaped owns taps while hidden.
	 */
	setOpen: (open: boolean) => void;
	/** A toolbar press: turns the tool off if it is active, otherwise activates it (§3.2). */
	toggleTool: (tool: ToolkitTool) => void;
	/** What a measure tool activating does: release the pointer, keep the drawings. */
	deactivate: () => void;
	/** What × and Esc do: remove the active tool's drawing and deactivate (§4.2). */
	turnOff: () => void;

	addPoint: (lngLat: LngLat) => void;
	/** Finish the line (2+ points). The profile fetch is triggered by this. */
	finishLine: () => void;
	undoPoint: () => void;
	movePoint: (index: number, lngLat: LngLat) => void;

	/** Only a CORRIDOR_WIDTHS_M member is accepted. */
	setWidth: (metres: number) => void;
	/** Step through CORRIDOR_WIDTHS_M; clamped at the ends. */
	stepWidth: (direction: 1 | -1) => void;

	/** The profile fetch's result. Stale results are dropped by the caller. */
	setProfileStatus: (status: ProfileStatus, samples?: ProfileSample[]) => void;

	setExportOpen: (open: boolean) => void;
	/** Store `text` for the live region with a fresh `id`. */
	announce: (text: string) => void;
};

export const useToolkit = create<ToolkitState>()((set, get) => {
	/**
	 * Rewrites the active tool's line. With no tool active (or no line) it
	 * is a no-op, as it is when `update` hands the line back unchanged.
	 */
	const updateLine = (update: (line: LineState) => LineState | null): void => {
		const { activeTool, corridor, profile } = get();
		if (activeTool === "corridor" && corridor) {
			const next = update(corridor);
			if (next && next !== corridor)
				set({ corridor: { ...corridor, ...next, width: corridor.width } });
		} else if (activeTool === "profile" && profile) {
			const next = update(profile);
			if (next && next !== profile)
				set({
					profile: { ...profile, ...next, status: "drawing", samples: null },
				});
		}
	};

	return {
		open: false,
		activeTool: null,
		coordinateFormat: "dd",
		corridor: null,
		profile: null,
		exportOpen: false,
		announcement: null,

		setFormat: (format) => set({ coordinateFormat: format }),

		setOpen: (open) =>
			set(
				open
					? { open: true }
					: { open: false, activeTool: null, exportOpen: false },
			),

		toggleTool: (tool) => {
			const state = get();
			if (state.activeTool === tool) {
				state.turnOff();
				return;
			}
			// §3.2: a toolkit tool takes the pointer from any active measure tool.
			useMeasure.getState().turnOff();
			set({
				open: true,
				activeTool: tool,
				exportOpen: false,
				corridor:
					tool === "corridor"
						? (state.corridor ?? {
								points: [],
								finished: false,
								width: DEFAULT_CORRIDOR_WIDTH_M,
							})
						: state.corridor,
				profile:
					tool === "profile"
						? (state.profile ?? {
								points: [],
								finished: false,
								status: "drawing",
								samples: null,
							})
						: state.profile,
			});
		},

		deactivate: () => {
			if (get().activeTool) set({ activeTool: null });
		},

		turnOff: () => {
			const { activeTool } = get();
			if (activeTool === "corridor") {
				set({ activeTool: null, corridor: null });
			} else if (activeTool === "profile") {
				set({ activeTool: null, profile: null });
			}
		},

		addPoint: (lngLat) =>
			updateLine((line) =>
				line.finished
					? // a tap after finishing starts a new line (the measure rule);
						// the profile drops its old samples and goes back to drawing
						{ points: [lngLat], finished: false }
					: { points: [...line.points, lngLat], finished: false },
			),

		finishLine: () =>
			updateLine((line) =>
				line.finished || line.points.length < 2
					? null
					: { ...line, finished: true },
			),

		undoPoint: () =>
			updateLine((line) =>
				line.points.length === 0
					? null
					: { points: line.points.slice(0, -1), finished: false },
			),

		movePoint: (index, lngLat) =>
			updateLine((line) => {
				if (
					!Number.isInteger(index) ||
					index < 0 ||
					index >= line.points.length
				) {
					return null;
				}
				const points = [...line.points];
				points[index] = lngLat;
				return { points, finished: line.finished };
			}),

		setWidth: (metres) => {
			if (!isWidth(metres)) return;
			const { corridor } = get();
			if (corridor && corridor.width !== metres)
				set({ corridor: { ...corridor, width: metres } });
		},

		stepWidth: (direction) => {
			const { corridor } = get();
			if (!corridor) return;
			const index = CORRIDOR_WIDTHS_M.indexOf(
				corridor.width as (typeof CORRIDOR_WIDTHS_M)[number],
			);
			if (index < 0) return;
			const next = CORRIDOR_WIDTHS_M[
				Math.min(CORRIDOR_WIDTHS_M.length - 1, Math.max(0, index + direction))
			] as number;
			set({ corridor: { ...corridor, width: next } });
		},

		setProfileStatus: (status, samples) => {
			const { profile } = get();
			if (!profile) return;
			set({
				profile: {
					...profile,
					status,
					samples: samples ?? (status === "ready" ? profile.samples : null),
				},
			});
		},

		setExportOpen: (open) =>
			set(open ? { exportOpen: true, open: true } : { exportOpen: false }),

		announce: (text) =>
			set({ announcement: { id: (get().announcement?.id ?? 0) + 1, text } }),
	};
});
