// @vitest-environment jsdom
/**
 * Component tests for the coordinate readout (§3.3): the rAF-gated DOM
 * write, the cursor/centre rules, the format toggle. The map is the
 * measure round's test double (../measure/fakeMap); useMap is mocked.
 */
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeMap, emitMapEvent, type FakeMap } from "../measure/fakeMap";
import { useToolkit } from "./store";
import { CoordinateReadout, formatDd, formatPosition } from "./readout";
import { formatMga94, toMga94 } from "./mg94";

const mapRef = vi.hoisted(() => ({ current: null as FakeMap | null }));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: mapRef.current, currentMapId: "fake" }),
}));

const reset = (): void => {
	useToolkit.setState({
		activeTool: null,
		coordinateFormat: "dd",
		corridor: null,
		profile: null,
		exportOpen: false,
		announcement: null,
	});
};

/** Let the pending rAF write run, inside act(). */
const nextFrame = async (): Promise<void> => {
	await act(async () => {
		await new Promise<void>((resolve) => {
			requestAnimationFrame(() => resolve());
		});
	});
};

let map: FakeMap;

beforeEach(() => {
	reset();
	map = createFakeMap();
	mapRef.current = map;
});

afterEach(() => {
	cleanup();
	mapRef.current = null;
});

describe("formatDd / formatPosition", () => {
	it("formats the spec's DD example (§3.3)", () => {
		expect(formatDd(144.9671, -37.8183)).toBe("37.8183°S 144.9671°E");
	});

	it("west and north flip the hemisphere letters", () => {
		expect(formatDd(-0.1, 0.2)).toBe("0.2000°N 0.1000°W");
	});

	it("MGA mode formats through mg94.ts", () => {
		const text = formatPosition([144.9671, -37.8183], "mga");
		expect(text).toBe(formatMga94(toMga94(144.9671, -37.8183)));
		expect(text).toMatch(/^55 E 321,0\d\d N 5,812,39\d$/);
	});
});

describe("CoordinateReadout", () => {
	it("shows the map centre on mount (the fake map's centre)", async () => {
		render(<CoordinateReadout />);
		await nextFrame();
		// fakeMap centre is (0.4, -0.3)
		expect(screen.getByText("0.3000°S 0.4000°E")).not.toBeNull();
	});

	it("follows the cursor through the rAF gate, one write per frame", async () => {
		render(<CoordinateReadout />);
		await nextFrame();
		emitMapEvent(map, "mousemove", { lngLat: { lng: 145, lat: -37.8 } });
		emitMapEvent(map, "mousemove", { lngLat: { lng: 145.1, lat: -37.9 } });
		await nextFrame();
		expect(screen.getByText("37.9000°S 145.1000°E")).not.toBeNull();
	});

	it("falls back to the centre when the pointer leaves the map", async () => {
		render(<CoordinateReadout />);
		await nextFrame();
		emitMapEvent(map, "mousemove", { lngLat: { lng: 145, lat: -37.8 } });
		await nextFrame();
		emitMapEvent(map, "mouseout", {});
		await nextFrame();
		expect(screen.getByText("0.3000°S 0.4000°E")).not.toBeNull();
	});

	it("toggles DD ↔ MGA94 with aria-pressed buttons", async () => {
		render(<CoordinateReadout />);
		await nextFrame();
		const dd = screen.getByRole("button", { name: "DD" });
		const mga = screen.getByRole("button", { name: "MGA94" });
		expect(dd.getAttribute("aria-pressed")).toBe("true");
		expect(mga.getAttribute("aria-pressed")).toBe("false");
		expect(mga.getAttribute("title")).toBe("MGA94 zone 55 (GDA94)");

		fireEvent.click(mga);
		expect(mga.getAttribute("aria-pressed")).toBe("true");
		expect(dd.getAttribute("aria-pressed")).toBe("false");
		// the label rewrites immediately on a format change, no frame needed
		// (the fake map's centre at 0.4°E is zone 31 — the zone is computed)
		expect(screen.getByText(/^31 E /)).not.toBeNull();

		fireEvent.click(dd);
		expect(screen.getByText("0.3000°S 0.4000°E")).not.toBeNull();
	});

	it("ignores mousemove on a coarse-pointer device (§3.3: phones show the centre)", async () => {
		const coarse = vi.spyOn(window, "matchMedia");
		coarse.mockImplementation(
			(query: string) =>
				({
					matches: query.includes("pointer: coarse"),
					media: query,
					addEventListener: () => {},
					removeEventListener: () => {},
				}) as unknown as MediaQueryList,
		);
		cleanup();
		render(<CoordinateReadout />);
		await nextFrame();
		emitMapEvent(map, "mousemove", { lngLat: { lng: 145, lat: -37.8 } });
		emitMapEvent(map, "move", {});
		await nextFrame();
		expect(screen.getByText("0.3000°S 0.4000°E")).not.toBeNull();
		coarse.mockRestore();
	});

	it("updates on map moves (the centre moves under a resting cursor)", async () => {
		render(<CoordinateReadout />);
		await nextFrame();
		// the fake map's centre never changes; the move handler still fires
		// the gate, and the label keeps showing the centre
		emitMapEvent(map, "move", {});
		await nextFrame();
		expect(screen.getByText("0.3000°S 0.4000°E")).not.toBeNull();
		expect(map.listeners.get("move")?.size ?? 0).toBeGreaterThan(0);
	});

	it("never puts a live region on the readout (§3.1)", () => {
		const { container } = render(<CoordinateReadout />);
		expect(container.querySelector('[aria-live], [role="status"]')).toBeNull();
	});
});
