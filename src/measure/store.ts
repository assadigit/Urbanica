/**
 * State for the measuring tools: distance, area and distance circles.
 *
 * Memory only. Nothing here is persisted (no localStorage, no URL), so a
 * reload leaves a clean map. At most one tool is active and receives taps;
 * the other tools' drawings stay on the map until they are turned off or
 * cleared (see docs/features/measure/SPEC.md section 3.1).
 */
import { create } from "zustand";
import type { LngLat } from "../map/geometry";

export type Tool = "distance" | "area" | "circles";

/** A polyline (distance) or polygon outline (area). `finished` = distance line finished / area shape closed. */
export type PathState = { points: LngLat[]; finished: boolean };

export type CirclesState = {
	/** null until the centre is first placed */
	centre: LngLat | null;
	/** metres between neighbouring circles */
	spacing: number;
	/** number of circles, MIN_CIRCLES..MAX_CIRCLES */
	count: number;
	/** name of the suburb the centre was moved to via search, else null */
	suburb: string | null;
};

export const MIN_CIRCLES = 1;
export const MAX_CIRCLES = 10;
export const DEFAULT_CIRCLES = 3;
export const DEFAULT_SPACING_M = 250;
/** spacing choices, ascending */
export const SPACINGS_M = [250, 500, 1000, 2000, 5000, 10000] as const;

export type Announcement = { id: number; text: string };

export type MeasureState = {
	/** The tool that receives taps, or null when none does. */
	activeTool: Tool | null;
	/** null means the distance tool has no drawing. */
	distance: PathState | null;
	area: PathState | null;
	circles: CirclesState | null;
	/** Latest text for an aria-live region. `id` changes on every announce so identical texts re-announce. */
	announcement: Announcement | null;
	/** True when distance or area has a point, or circles has a centre. */
	hasDrawing: () => boolean;

	/** A toolbar button press: turns the tool off if it is active, otherwise makes it active. */
	toggle: (tool: Tool) => void;
	/** What × and Esc do: remove the active tool's drawing and deactivate it. */
	turnOff: () => void;
	/** Remove every drawing and deactivate every tool. */
	clearAll: () => void;

	/** Add a point to the active distance/area path, or start a new path after a finished one. */
	addPoint: (lngLat: LngLat) => void;
	/** Finish the distance line (2+ points) or close the area shape (3+ points). */
	finish: () => void;
	/** Remove the last point; the path becomes unfinished. */
	undo: () => void;
	/** Replace `points[index]`; an index out of range is ignored. */
	movePoint: (index: number, lngLat: LngLat) => void;

	/** Place the centre (adopting `initialSpacing` on the first placement only) or move an existing one. */
	placeCentre: (lngLat: LngLat, initialSpacing?: number) => void;
	/** Move the centre, creating it if there is none. */
	moveCentre: (lngLat: LngLat) => void;
	/** Move the centre to a suburb's anchor and remember the suburb's name. */
	centreOnSuburb: (anchor: LngLat, name: string) => void;
	/** Only a member of SPACINGS_M is accepted. */
	setSpacing: (metres: number) => void;
	addCircle: () => void;
	removeCircle: () => void;
	/** Store `text` for the live region with a fresh `id`. */
	announce: (text: string) => void;
};

type Spacing = (typeof SPACINGS_M)[number];

const isSpacing = (value: number | undefined): value is Spacing =>
	value !== undefined && (SPACINGS_M as readonly number[]).includes(value);

/** The radius of every circle: `[spacing, 2·spacing, …, count·spacing]`, outermost last. */
export function radiiOf(circles: CirclesState): number[] {
	return Array.from(
		{ length: circles.count },
		(_, i) => (i + 1) * circles.spacing,
	);
}

export const useMeasure = create<MeasureState>()((set, get) => {
	/**
	 * Rewrites the path of the active distance/area tool. With any other
	 * tool active (or no path) the action is a no-op, as it is when
	 * `update` hands back the path unchanged.
	 */
	const updatePath = (update: (path: PathState) => PathState) => {
		const { activeTool } = get();
		if (activeTool !== "distance" && activeTool !== "area") return;
		const path = get()[activeTool];
		if (!path) return;
		const next = update(path);
		if (next === path) return;
		if (activeTool === "distance") set({ distance: next });
		else set({ area: next });
	};

	/** The same for the circles, which must be the active tool. */
	const updateCircles = (update: (circles: CirclesState) => CirclesState) => {
		const { activeTool, circles } = get();
		if (activeTool !== "circles" || !circles) return;
		const next = update(circles);
		if (next !== circles) set({ circles: next });
	};

	return {
		activeTool: null,
		distance: null,
		area: null,
		circles: null,
		announcement: null,

		hasDrawing: () => {
			const { distance, area, circles } = get();
			const hasPoints = (path: PathState | null) =>
				(path?.points.length ?? 0) > 0;
			return (
				hasPoints(distance) ||
				hasPoints(area) ||
				(circles?.centre ?? null) !== null
			);
		},

		toggle: (tool) => {
			const state = get();
			if (state.activeTool === tool) {
				state.turnOff();
				return;
			}
			switch (tool) {
				case "distance":
					// Distance and area replace each other.
					set({
						activeTool: "distance",
						area: null,
						distance: state.distance ?? { points: [], finished: false },
					});
					break;
				case "area":
					set({
						activeTool: "area",
						distance: null,
						area: state.area ?? { points: [], finished: false },
					});
					break;
				case "circles":
					// Circles never touch a distance or area drawing, so both can be used together.
					set({
						activeTool: "circles",
						circles: state.circles ?? {
							centre: null,
							spacing: DEFAULT_SPACING_M,
							count: DEFAULT_CIRCLES,
							suburb: null,
						},
					});
					break;
			}
		},

		turnOff: () => {
			const { activeTool } = get();
			if (activeTool === "distance") {
				set({ activeTool: null, distance: null });
			} else if (activeTool === "area") {
				set({ activeTool: null, area: null });
			} else if (activeTool === "circles") {
				set({ activeTool: null, circles: null });
			}
		},

		clearAll: () =>
			set({ activeTool: null, distance: null, area: null, circles: null }),

		addPoint: (lngLat) =>
			updatePath((path) =>
				path.finished
					? { points: [lngLat], finished: false }
					: { ...path, points: [...path.points, lngLat] },
			),

		finish: () => {
			// A line needs two points; a closed shape needs three.
			const minimum = get().activeTool === "distance" ? 2 : 3;
			updatePath((path) =>
				path.finished || path.points.length < minimum
					? path
					: { ...path, finished: true },
			);
		},

		undo: () =>
			updatePath((path) =>
				path.points.length === 0
					? path
					: { points: path.points.slice(0, -1), finished: false },
			),

		movePoint: (index, lngLat) =>
			updatePath((path) => {
				if (
					!Number.isInteger(index) ||
					index < 0 ||
					index >= path.points.length
				) {
					return path;
				}
				const points = [...path.points];
				points[index] = lngLat;
				return { ...path, points };
			}),

		placeCentre: (lngLat, initialSpacing) =>
			updateCircles((circles) => ({
				// The viewport-based default applies to the first placement only.
				spacing:
					circles.centre === null && isSpacing(initialSpacing)
						? initialSpacing
						: circles.spacing,
				centre: lngLat,
				count: circles.count,
				suburb: null,
			})),

		moveCentre: (lngLat) =>
			updateCircles((circles) => ({
				...circles,
				centre: lngLat,
				suburb: null,
			})),

		centreOnSuburb: (anchor, name) =>
			updateCircles((circles) => ({
				...circles,
				centre: anchor,
				suburb: name,
			})),

		setSpacing: (metres) => {
			if (!isSpacing(metres)) return;
			updateCircles((circles) =>
				circles.spacing === metres ? circles : { ...circles, spacing: metres },
			);
		},

		addCircle: () =>
			updateCircles((circles) =>
				circles.count >= MAX_CIRCLES
					? circles
					: { ...circles, count: circles.count + 1 },
			),

		removeCircle: () =>
			updateCircles((circles) =>
				circles.count <= MIN_CIRCLES
					? circles
					: { ...circles, count: circles.count - 1 },
			),

		announce: (text) =>
			set({ announcement: { id: (get().announcement?.id ?? 0) + 1, text } }),
	};
});
