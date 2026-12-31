import { beforeEach, describe, expect, it } from "vitest";
import { useMeasure } from "../measure/store";
import {
	CORRIDOR_WIDTHS_M,
	DEFAULT_CORRIDOR_WIDTH_M,
	useToolkit,
} from "./store";

const reset = (): void => {
	useToolkit.setState({
		open: false,
		activeTool: null,
		coordinateFormat: "dd",
		corridor: null,
		profile: null,
		exportOpen: false,
		announcement: null,
	});
	useMeasure.setState({
		activeTool: null,
		distance: null,
		area: null,
		circles: null,
		announcement: null,
	});
};

beforeEach(reset);

describe("useToolkit — one pointer tool at a time (§3.2)", () => {
	it("toggleTool activates with a fresh line and the default width", () => {
		useToolkit.getState().toggleTool("corridor");
		const state = useToolkit.getState();
		expect(state.activeTool).toBe("corridor");
		expect(state.corridor).toEqual({
			points: [],
			finished: false,
			width: DEFAULT_CORRIDOR_WIDTH_M,
		});
	});

	it("toggleTool on the active tool removes its drawing (the × rule)", () => {
		useToolkit.getState().toggleTool("corridor");
		useToolkit.getState().addPoint([144.9, -37.8]);
		useToolkit.getState().toggleTool("corridor");
		const state = useToolkit.getState();
		expect(state.activeTool).toBeNull();
		expect(state.corridor).toBeNull();
	});

	it("activating a toolkit tool turns the measure tool off (§3.2's letter)", () => {
		useMeasure.getState().toggle("distance");
		useMeasure.getState().addPoint([144.9, -37.8]);
		expect(useMeasure.getState().activeTool).toBe("distance");
		useToolkit.getState().toggleTool("corridor");
		expect(useMeasure.getState().activeTool).toBeNull();
		// the active measure drawing is removed with it (turnOff semantics)
		expect(useMeasure.getState().distance).toBeNull();
	});

	it("an inactive measure drawing survives a toolkit activation (the circles rule)", () => {
		// circles drawn, then distance active, then corridor takes over
		useMeasure.getState().toggle("circles");
		useMeasure.getState().placeCentre([144.9, -37.8]);
		useMeasure.getState().toggle("distance");
		useToolkit.getState().toggleTool("corridor");
		expect(useMeasure.getState().activeTool).toBeNull();
		expect(useMeasure.getState().distance).toBeNull();
		// the circles drawing persists while the corridor is active
		expect(useMeasure.getState().circles?.centre).toEqual([144.9, -37.8]);
	});

	it("deactivate keeps the drawing (a measure tool took the pointer back)", () => {
		useToolkit.getState().toggleTool("corridor");
		useToolkit.getState().addPoint([144.9, -37.8]);
		useToolkit.getState().deactivate();
		const state = useToolkit.getState();
		expect(state.activeTool).toBeNull();
		expect(state.corridor?.points).toHaveLength(1);
	});

	it("re-activating keeps the existing drawing (the measure toggle rule)", () => {
		useToolkit.getState().toggleTool("corridor");
		useToolkit.getState().addPoint([144.9, -37.8]);
		useToolkit.getState().setWidth(500);
		useToolkit.getState().deactivate();
		useToolkit.getState().toggleTool("corridor");
		const state = useToolkit.getState();
		expect(state.corridor?.points).toHaveLength(1);
		expect(state.corridor?.width).toBe(500);
	});
});

describe("useToolkit — the line (§4.2)", () => {
	it("adds points, finishes at two, undoes, and moves", () => {
		useToolkit.getState().toggleTool("corridor");
		const state = useToolkit.getState();
		state.addPoint([144.9, -37.8]);
		state.addPoint([144.91, -37.81]);
		expect(useToolkit.getState().corridor?.points).toHaveLength(2);
		expect(() => useToolkit.getState().finishLine()).not.toThrow();
		expect(useToolkit.getState().corridor?.finished).toBe(true);
		useToolkit.getState().movePoint(0, [144.92, -37.82]);
		expect(useToolkit.getState().corridor?.points[0]).toEqual([144.92, -37.82]);
		useToolkit.getState().undoPoint();
		expect(useToolkit.getState().corridor?.points).toHaveLength(1);
		expect(useToolkit.getState().corridor?.finished).toBe(false);
	});

	it("a tap after finishing starts a new line", () => {
		useToolkit.getState().toggleTool("corridor");
		const state = useToolkit.getState();
		state.addPoint([144.9, -37.8]);
		state.addPoint([144.91, -37.81]);
		state.finishLine();
		useToolkit.getState().addPoint([145, -37.9]);
		expect(useToolkit.getState().corridor?.points).toEqual([[145, -37.9]]);
		expect(useToolkit.getState().corridor?.finished).toBe(false);
	});

	it("finishLine needs two points; one is not enough", () => {
		useToolkit.getState().toggleTool("corridor");
		useToolkit.getState().addPoint([144.9, -37.8]);
		useToolkit.getState().finishLine();
		expect(useToolkit.getState().corridor?.finished).toBe(false);
	});

	it("line actions are no-ops with no tool active", () => {
		useToolkit.getState().addPoint([144.9, -37.8]);
		useToolkit.getState().finishLine();
		useToolkit.getState().undoPoint();
		expect(useToolkit.getState().corridor).toBeNull();
	});
});

describe("useToolkit — the width (§4.2)", () => {
	it("only accepts members of the width list", () => {
		useToolkit.getState().toggleTool("corridor");
		useToolkit.getState().setWidth(300);
		expect(useToolkit.getState().corridor?.width).toBe(
			DEFAULT_CORRIDOR_WIDTH_M,
		);
		useToolkit.getState().setWidth(250);
		expect(useToolkit.getState().corridor?.width).toBe(250);
	});

	it("steps up and down through the list, clamped at the ends", () => {
		useToolkit.getState().toggleTool("corridor");
		const state = useToolkit.getState();
		state.stepWidth(1);
		expect(useToolkit.getState().corridor?.width).toBe(250);
		useToolkit.getState().stepWidth(-1);
		useToolkit.getState().stepWidth(-1);
		expect(useToolkit.getState().corridor?.width).toBe(CORRIDOR_WIDTHS_M[0]);
		for (let i = 0; i < 10; i++) useToolkit.getState().stepWidth(1);
		expect(useToolkit.getState().corridor?.width).toBe(
			CORRIDOR_WIDTHS_M[CORRIDOR_WIDTHS_M.length - 1],
		);
	});

	it("width changes need no points drawn", () => {
		useToolkit.getState().toggleTool("corridor");
		useToolkit.getState().stepWidth(1);
		expect(useToolkit.getState().corridor?.width).toBe(250);
	});
});

describe("useToolkit — the profile state (§4.4)", () => {
	it("tracks the fetch status and drops stale samples on redraw", () => {
		useToolkit.getState().toggleTool("profile");
		const state = useToolkit.getState();
		state.addPoint([144.9, -37.8]);
		state.addPoint([144.91, -37.81]);
		state.finishLine();
		useToolkit.getState().setProfileStatus("ready", [
			{ distance: 0, elevation: 10 },
			{ distance: 100, elevation: 12 },
		]);
		expect(useToolkit.getState().profile?.status).toBe("ready");
		expect(useToolkit.getState().profile?.samples).toHaveLength(2);
		// redrawing clears the old profile
		useToolkit.getState().addPoint([145, -37.9]);
		expect(useToolkit.getState().profile?.status).toBe("drawing");
		expect(useToolkit.getState().profile?.samples).toBeNull();
	});

	it("setProfileStatus is a no-op with no profile", () => {
		expect(() =>
			useToolkit.getState().setProfileStatus("unavailable"),
		).not.toThrow();
	});
});

describe("useToolkit — the coordinate format", () => {
	it("switches DD ↔ MGA94", () => {
		expect(useToolkit.getState().coordinateFormat).toBe("dd");
		useToolkit.getState().setFormat("mga");
		expect(useToolkit.getState().coordinateFormat).toBe("mga");
	});
});

describe("useToolkit — hidden by default (owner request, 2026-12-31)", () => {
	it("the initial state is closed, so a fresh load shows no toolkit", () => {
		expect(useToolkit.getInitialState().open).toBe(false);
	});

	it("setOpen(false) deactivates the tool, closes export, keeps drawings", () => {
		useToolkit.getState().setOpen(true);
		useToolkit.getState().toggleTool("profile");
		useToolkit.getState().addPoint([144.9, -37.8]);
		useToolkit.getState().setExportOpen(true);
		useToolkit.getState().setOpen(false);
		const state = useToolkit.getState();
		expect(state.open).toBe(false);
		expect(state.activeTool).toBeNull();
		expect(state.exportOpen).toBe(false);
		expect(state.profile?.points).toHaveLength(1);
	});

	it("activating a tool or opening export implies the bar is showing", () => {
		useToolkit.getState().toggleTool("corridor");
		expect(useToolkit.getState().open).toBe(true);
		useToolkit.getState().setOpen(false);
		useToolkit.getState().setExportOpen(true);
		expect(useToolkit.getState().open).toBe(true);
	});
});
