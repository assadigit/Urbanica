// @vitest-environment jsdom
/**
 * The detail set's lazy loading (spec §7.4: the opening view loads no
 * tiles, no line files, no shopping index and no sprite): detail.json
 * fetches from zoom 13 (one zoom before the tiles), shopping.json from
 * 14.6 while the `shopping` group is on — each at most once per page,
 * whatever the camera does afterwards. The newcomer index (Round 4
 * enrichment layer) loads from 14.6 too, but always: 46 curated pins
 * are landmark-scale, not a dense overlay, so no switch gates them. The
 * everyday-services index (Round 4, the REQUEST-1 port) loads from
 * zoom 15.0 while the `services` group is on, like the shopping index.
 */
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOverlays } from "../core/store";

const loadDetailTiles = vi.fn();
const loadShopping = vi.fn();
const loadNewcomer = vi.fn();
const loadServices = vi.fn();
vi.mock("./data", () => ({
	loadDetailTiles: (...args: unknown[]) => loadDetailTiles(...args),
	loadShopping: (...args: unknown[]) => loadShopping(...args),
	loadNewcomer: (...args: unknown[]) => loadNewcomer(...args),
	loadServices: (...args: unknown[]) => loadServices(...args),
}));
vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({ current: fakeMap }),
}));

/** The fake map: a zoom the test moves and a move listener registry. */
let zoom = 9;
const listeners = new Set<() => void>();
const fakeMap = {
	getZoom: () => zoom,
	on: (_event: string, handler: () => void) => listeners.add(handler),
	off: (_event: string, handler: () => void) => listeners.delete(handler),
};
const move = () => {
	for (const handler of listeners) handler();
};

import DetailLoader from "./DetailLoader";

const props = () => ({
	onDetailTiles: vi.fn(),
	onShopping: vi.fn(),
	onNewcomer: vi.fn(),
	onServices: vi.fn(),
});

beforeEach(() => {
	zoom = 9;
	listeners.clear();
	loadDetailTiles.mockReset();
	loadShopping.mockReset();
	loadNewcomer.mockReset();
	loadServices.mockReset();
	loadDetailTiles.mockResolvedValue({ bounds: [1, 2, 3, 4], minzoom: 14, maxzoom: 15 });
	loadShopping.mockResolvedValue({ type: "FeatureCollection", features: [] });
	loadNewcomer.mockResolvedValue({ type: "FeatureCollection", features: [] });
	loadServices.mockResolvedValue({ type: "FeatureCollection", features: [] });
	// a clean store per case: shopping and services on, like the desktop default
	useOverlays.setState({ overlays: { ...useOverlays.getState().overlays, shopping: true, services: true } });
});

afterEach(cleanup);

describe("DetailLoader (the detail set's lazy zooms)", () => {
	it("loads nothing at the opening view's zoom", () => {
		render(<DetailLoader {...props()} />);
		move();
		expect(loadDetailTiles).not.toHaveBeenCalled();
		expect(loadShopping).not.toHaveBeenCalled();
		expect(loadNewcomer).not.toHaveBeenCalled();
		expect(loadServices).not.toHaveBeenCalled();
	});

	it("fetches the tile metadata from zoom 13 — before the first tile is needed", async () => {
		const callbacks = props();
		render(<DetailLoader {...callbacks} />);
		zoom = 12.9;
		move();
		expect(loadDetailTiles).not.toHaveBeenCalled();
		zoom = 13;
		move();
		await waitFor(() => expect(callbacks.onDetailTiles).toHaveBeenCalled());
	});

	it("fetches shopping only from zoom 14.6 while the group is on", async () => {
		const callbacks = props();
		render(<DetailLoader {...callbacks} />);
		zoom = 14.5;
		move();
		expect(loadShopping).not.toHaveBeenCalled();
		zoom = 14.6;
		move();
		await waitFor(() => expect(callbacks.onShopping).toHaveBeenCalled());
	});

	it("fetches the newcomer index from zoom 14.6 with no switch to turn on (Round 4: the curated pins are always on)", async () => {
		useOverlays.setState({ overlays: { ...useOverlays.getState().overlays, shopping: false } });
		const callbacks = props();
		render(<DetailLoader {...callbacks} />);
		zoom = 14.5;
		move();
		expect(loadNewcomer).not.toHaveBeenCalled();
		zoom = 14.6;
		move();
		await waitFor(() => expect(callbacks.onNewcomer).toHaveBeenCalled());
		// the shopping group being off keeps shopping off — the newcomer
		// layer is independent of every overlay flag
		expect(loadShopping).not.toHaveBeenCalled();
	});

	it("fetches the services index only from zoom 15.0 while its group is on (Round 4, the REQUEST-1 port)", async () => {
		const callbacks = props();
		render(<DetailLoader {...callbacks} />);
		zoom = 14.9;
		move();
		expect(loadServices).not.toHaveBeenCalled();
		zoom = 15.0;
		move();
		await waitFor(() => expect(callbacks.onServices).toHaveBeenCalled());
	});

	it("keeps services off while the overlay group is off, then loads at once when it comes on", async () => {
		useOverlays.setState({ overlays: { ...useOverlays.getState().overlays, services: false } });
		const callbacks = props();
		render(<DetailLoader {...callbacks} />);
		zoom = 15.6;
		move();
		expect(loadServices).not.toHaveBeenCalled();
		useOverlays.setState({ overlays: { ...useOverlays.getState().overlays, services: true } });
		await waitFor(() => expect(loadServices).toHaveBeenCalled());
	});

	it("keeps shopping off while the overlay group is off, then loads at once when it comes on", async () => {
		useOverlays.setState({ overlays: { ...useOverlays.getState().overlays, shopping: false } });
		const callbacks = props();
		render(<DetailLoader {...callbacks} />);
		zoom = 15;
		move();
		expect(loadShopping).not.toHaveBeenCalled();
		useOverlays.setState({ overlays: { ...useOverlays.getState().overlays, shopping: true } });
		await waitFor(() => expect(loadShopping).toHaveBeenCalled());
	});

	it("loads each file at most once per page, whatever the camera does", async () => {
		const callbacks = props();
		render(<DetailLoader {...callbacks} />);
		zoom = 15.6;
		move();
		move();
		move();
		await waitFor(() => expect(callbacks.onDetailTiles).toHaveBeenCalled());
		await waitFor(() => expect(callbacks.onShopping).toHaveBeenCalled());
		await waitFor(() => expect(callbacks.onNewcomer).toHaveBeenCalled());
		await waitFor(() => expect(callbacks.onServices).toHaveBeenCalled());
		expect(loadDetailTiles).toHaveBeenCalledTimes(1);
		expect(loadShopping).toHaveBeenCalledTimes(1);
		expect(loadNewcomer).toHaveBeenCalledTimes(1);
		expect(loadServices).toHaveBeenCalledTimes(1);
	});

	it("a failed metadata load reports null (fail-closed: no detail layers)", async () => {
		loadDetailTiles.mockResolvedValue(null);
		const callbacks = props();
		render(<DetailLoader {...callbacks} />);
		zoom = 13;
		move();
		await waitFor(() => expect(callbacks.onDetailTiles).toHaveBeenCalledWith(null));
	});
});
