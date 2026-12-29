// @vitest-environment jsdom
/**
 * CouncilSelectionSync mirrors the selected council into MapLibre
 * feature-state on the councils source (spec §4.3): the write, the
 * previous council written back to false, the re-apply after a style
 * rebuild, the suburb clearing rule, and the guard while the source is
 * missing. react-map-gl's useMap is mocked with a recording map.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSelection } from "../core/store";
import CouncilSelectionSync from "./CouncilSelectionSync";
import { useCouncilSelection } from "./councilSelection";

type Write = { id: string; state: Record<string, boolean> };

const fake = vi.hoisted(() => ({
	map: {
		sourcePresent: true,
		writes: [] as unknown[],
		listeners: new Map<string, Set<() => void>>(),
		getSource: (): unknown => undefined,
		setFeatureState: (_target: unknown, _state: unknown) => {},
		on: (_type: string, _listener: () => void) => {},
		off: (_type: string, _listener: () => void) => {},
	},
}));

vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: fake.map, currentMapId: "fake" }),
}));

const writes = () => fake.map.writes as Write[];

beforeEach(() => {
	fake.map.sourcePresent = true;
	fake.map.writes = [];
	fake.map.listeners = new Map();
	fake.map.getSource = () => (fake.map.sourcePresent ? {} : undefined);
	fake.map.setFeatureState = (target, state) => {
		fake.map.writes.push({ ...(target as { id: string }), state: state as Write["state"] });
	};
	fake.map.on = (type, listener) => {
		if (!fake.map.listeners.has(type)) fake.map.listeners.set(type, new Set());
		fake.map.listeners.get(type)?.add(listener);
	};
	fake.map.off = (type, listener) => {
		fake.map.listeners.get(type)?.delete(listener);
	};
	useCouncilSelection.setState({ selectedLgaId: null });
	useSelection.setState({ hoveredId: null, selectedId: null });
});

afterEach(() => {
	cleanup();
});

const select = (lgaId: string | null): void => {
	act(() => {
		if (lgaId) useCouncilSelection.getState().select(lgaId);
		else useCouncilSelection.getState().clear();
	});
};

describe("CouncilSelectionSync", () => {
	it("writes selected on the council and moves it when another is chosen", () => {
		render(<CouncilSelectionSync />);
		expect(writes()).toEqual([]);
		select("lga-326");
		expect(writes()).toEqual([
			{ source: "lgas", id: "lga-326", state: { selected: true } },
		]);
		select("lga-311");
		expect(writes().slice(1)).toEqual([
			{ source: "lgas", id: "lga-326", state: { selected: false } },
			{ source: "lgas", id: "lga-311", state: { selected: true } },
		]);
	});

	it("clearing writes false on the council that was selected", () => {
		render(<CouncilSelectionSync />);
		select("lga-326");
		select(null);
		expect(writes().at(-1)).toEqual({
			source: "lgas",
			id: "lga-326",
			state: { selected: false },
		});
	});

	it("a suburb selection clears the council highlight (spec §4.1)", () => {
		render(<CouncilSelectionSync />);
		select("lga-326");
		expect(useCouncilSelection.getState().selectedLgaId).toBe("lga-326");
		act(() => {
			useSelection.setState({ selectedId: "carlton" });
		});
		expect(useCouncilSelection.getState().selectedLgaId).toBeNull();
		expect(writes().at(-1)).toMatchObject({ id: "lga-326", state: { selected: false } });
	});

	it("re-applies the current council when style data lands (a style rebuild resets feature-state)", () => {
		render(<CouncilSelectionSync />);
		select("lga-326");
		const reapply = [...(fake.map.listeners.get("styledata") ?? [])];
		expect(reapply).toHaveLength(1);
		act(() => {
			for (const listener of reapply) listener();
		});
		expect(writes().at(-1)).toEqual({
			source: "lgas",
			id: "lga-326",
			state: { selected: true },
		});
	});

	it("writes nothing while the councils source is absent, and re-applies once it exists", () => {
		fake.map.sourcePresent = false;
		render(<CouncilSelectionSync />);
		select("lga-326");
		expect(writes()).toEqual([]);
		fake.map.sourcePresent = true;
		act(() => {
			for (const listener of fake.map.listeners.get("styledata") ?? []) listener();
		});
		expect(writes()).toEqual([
			{ source: "lgas", id: "lga-326", state: { selected: true } },
		]);
	});
});
