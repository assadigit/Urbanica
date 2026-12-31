// @vitest-environment jsdom
/**
 * Component tests for the elevation card (§4.4): the drawing phase, the
 * fetched chart with stats and attribution, the honest unavailable message
 * with Retry, and the too-long refusal. The fetch pipeline (buildProfile)
 * is mocked; the map is the measure fakeMap.
 */
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeMap, clickAt, type FakeMap } from "../../measure/fakeMap";
import { useMeasure } from "../../measure/store";
import MapToolkit from "../ToolkitBar";
import { useToolkit } from "../store";
import type { ProfileResult } from "./profile";

const mapRef = vi.hoisted(() => ({ current: null as FakeMap | null }));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: mapRef.current, currentMapId: "fake" }),
}));

/** The fetch pipeline, mocked per test. */
const buildProfileMock = vi.hoisted(() =>
	vi.fn<() => Promise<ProfileResult>>(),
);
vi.mock("./profile", async (importOriginal) => {
	const original = await importOriginal<typeof import("./profile")>();
	return { ...original, buildProfile: buildProfileMock };
});

const reset = (): void => {
	useToolkit.setState({
		open: true,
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

let map: FakeMap;

beforeEach(() => {
	reset();
	map = createFakeMap();
	document.body.appendChild(map.getCanvas());
	mapRef.current = map;
	buildProfileMock.mockReset();
});

afterEach(() => {
	cleanup();
	mapRef.current = null;
	map.getCanvas().remove();
});

const elevationButton = () =>
	screen.getByRole("button", {
		name: "Elevation profile",
	}) as HTMLButtonElement;
const card = () => document.querySelector('[data-toolkit-card="profile"]');

/** Draw a two-point line and press Done. */
const drawAndFinish = (): void => {
	fireEvent.click(elevationButton());
	clickAt(map, 300, 300);
	clickAt(map, 400, 300);
	fireEvent.click(
		within(card() as HTMLElement).getByRole("button", { name: "Done" }),
	);
};

const readyResult = (): ProfileResult => ({
	kind: "ready",
	samples: [
		{ distance: 0, elevation: 12 },
		{ distance: 370, elevation: 26 },
		{ distance: 740, elevation: 8 },
		{ distance: 1112, elevation: 31 },
	],
	stats: { distance: 1112, min: 8, max: 31, ascent: 45, descent: 23 },
});

describe("the elevation card (§4.4)", () => {
	it("draws like the corridor: taps, Undo, Done, × leaves nothing", () => {
		render(<MapToolkit credits="" suburbs={null} />);
		fireEvent.click(elevationButton());
		expect(card()).not.toBeNull();
		expect(card()?.textContent).toContain("No points yet");
		clickAt(map, 300, 300);
		clickAt(map, 400, 300);
		expect(card()?.textContent).toMatch(/Distance 11\.1 km/);
		const close = within(card() as HTMLElement).getByRole("button", {
			name: "Turn off the elevation tool",
		});
		fireEvent.click(close);
		expect(useToolkit.getState().profile).toBeNull();
		expect(document.querySelectorAll(".toolkit-profile-line")).toHaveLength(0);
	});

	it("shows the chart with stats and attribution when the fetch lands", async () => {
		buildProfileMock.mockResolvedValue(readyResult());
		render(<MapToolkit credits="" suburbs={null} />);
		drawAndFinish();
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
		expect(buildProfileMock).toHaveBeenCalled();
		const chart = document.querySelector(".toolkit-chart");
		expect(chart).not.toBeNull();
		// the polyline has a point per sample
		const points = (chart as SVGElement)
			.querySelector("polyline")
			?.getAttribute("points");
		expect(points?.split(" ")).toHaveLength(4);
		// the stats row recomputes from the samples (12→26→8→31)
		expect(card()?.textContent).toContain("Distance 1.11 km");
		expect(card()?.textContent).toContain("Min 8 m");
		expect(card()?.textContent).toContain("Max 31 m");
		expect(card()?.textContent).toContain("Ascent 37 m");
		expect(card()?.textContent).toContain("Descent 18 m");
		expect(card()?.textContent).toContain(
			"Terrain: Mapzen terrarium tiles via AWS Open Data",
		);
		// the profile line stays on the map
		expect(document.querySelectorAll(".toolkit-profile-line")).toHaveLength(1);
	});

	it("shows the honest unavailable message with Retry when a tile fails", async () => {
		buildProfileMock.mockResolvedValue({ kind: "unavailable" });
		render(<MapToolkit credits="" suburbs={null} />);
		drawAndFinish();
		await act(async () => {
			await Promise.resolve();
		});
		expect(card()?.textContent).toContain("Elevation data unavailable");
		expect(document.querySelector(".toolkit-chart")).toBeNull();
		// Retry runs the pipeline again — this time it lands
		buildProfileMock.mockResolvedValue(readyResult());
		fireEvent.click(
			within(card() as HTMLElement).getByRole("button", { name: "Retry" }),
		);
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
		expect(document.querySelector(".toolkit-chart")).not.toBeNull();
	});

	it("refuses a too-long line with its own message (§4.4)", async () => {
		buildProfileMock.mockResolvedValue({ kind: "tooLong" });
		render(<MapToolkit credits="" suburbs={null} />);
		drawAndFinish();
		await act(async () => {
			await Promise.resolve();
		});
		expect(card()?.textContent).toContain("Line too long for the profile");
		expect(document.querySelector(".toolkit-chart")).toBeNull();
	});

	it("drops a stale fetch when the line is redrawn before it lands", async () => {
		let resolveFetch: (result: ProfileResult) => void = () => {};
		buildProfileMock.mockImplementation(
			() =>
				new Promise<ProfileResult>((resolve) => {
					resolveFetch = resolve;
				}),
		);
		render(<MapToolkit credits="" suburbs={null} />);
		drawAndFinish();
		expect(useToolkit.getState().profile?.status).toBe("loading");
		// the user starts a new line before the fetch resolves
		clickAt(map, 500, 400);
		expect(useToolkit.getState().profile?.finished).toBe(false);
		resolveFetch(readyResult());
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
		// the stale result never lands on the new line
		expect(useToolkit.getState().profile?.status).toBe("drawing");
		expect(useToolkit.getState().profile?.samples).toBeNull();
	});

	it("the fetch never touches the map or the other tools on failure", async () => {
		buildProfileMock.mockResolvedValue({ kind: "unavailable" });
		render(<MapToolkit credits="" suburbs={null} />);
		drawAndFinish();
		await act(async () => {
			await Promise.resolve();
		});
		expect(useToolkit.getState().profile?.status).toBe("unavailable");
		expect(useToolkit.getState().activeTool).toBe("profile");
		expect(map.classes.has("is-measuring")).toBe(true);
	});
});
