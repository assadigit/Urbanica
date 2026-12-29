// @vitest-environment jsdom
/**
 * ZoomButtons at the limits (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §3.1):
 * − at the floor and + at the ceiling are marked aria-disabled — never
 * `disabled`, so a keyboard user who reaches the limit keeps focus on the
 * button — and a press at the limit does not move the camera. react-map-gl's
 * useMap is mocked with a recording map.
 */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCouncilSelection } from "./councilSelection";
import { ZoomButtons } from "./ZoomButtons";

const fake = vi.hoisted(() => ({
	zoom: 10,
	floor: 7,
	ceiling: 19,
	zoomIn: vi.fn(),
	zoomOut: vi.fn(),
	listeners: new Map<string, Set<() => void>>(),
}));

vi.mock("react-map-gl/maplibre", () => ({
	useMap: () => ({
		current: {
			getZoom: () => fake.zoom,
			getMinZoom: () => fake.floor,
			getMaxZoom: () => fake.ceiling,
			zoomIn: fake.zoomIn,
			zoomOut: fake.zoomOut,
			on: (type: string, listener: () => void) => {
				if (!fake.listeners.has(type)) fake.listeners.set(type, new Set());
				fake.listeners.get(type)?.add(listener);
			},
			off: (type: string, listener: () => void) => {
				fake.listeners.get(type)?.delete(listener);
			},
		},
		currentMapId: "fake",
	}),
}));

const media = (): void => {
	vi.stubGlobal("matchMedia", () => ({
		matches: false,
		addEventListener: () => {},
		removeEventListener: () => {},
	}));
};

/** Moves the fake camera and delivers the zoom event the buttons listen to. */
const moveTo = (zoom: number): void => {
	act(() => {
		fake.zoom = zoom;
		for (const listener of fake.listeners.get("zoom") ?? []) listener();
	});
};

const buttons = (container: HTMLElement) => {
	const [zoomIn, zoomOut] = [...container.querySelectorAll<HTMLButtonElement>("button")];
	return { zoomIn: zoomIn as HTMLButtonElement, zoomOut: zoomOut as HTMLButtonElement };
};

beforeEach(() => {
	media();
	fake.listeners = new Map();
	fake.zoomIn.mockReset();
	fake.zoomOut.mockReset();
	useCouncilSelection.setState({ selectedLgaId: null });
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe("ZoomButtons at the limits", () => {
	it("marks − aria-disabled at the floor and + at the ceiling, and never disables either", () => {
		fake.zoom = fake.floor;
		const { container } = render(<ZoomButtons metro={null} suburbs={null} />);
		const { zoomIn, zoomOut } = buttons(container);
		expect(zoomOut.getAttribute("aria-disabled")).toBe("true");
		expect(zoomOut.hasAttribute("disabled")).toBe(false);
		expect(zoomOut.hasAttribute("data-at-floor")).toBe(true);
		expect(zoomIn.hasAttribute("aria-disabled")).toBe(false);

		moveTo(fake.ceiling);
		expect(zoomIn.getAttribute("aria-disabled")).toBe("true");
		expect(zoomIn.hasAttribute("disabled")).toBe(false);
		expect(zoomOut.hasAttribute("aria-disabled")).toBe(false);
		expect(zoomOut.hasAttribute("data-at-floor")).toBe(false);
	});

	it("marks nothing disabled between the limits", () => {
		fake.zoom = 12;
		const { container } = render(<ZoomButtons metro={null} suburbs={null} />);
		const { zoomIn, zoomOut } = buttons(container);
		expect(zoomIn.hasAttribute("aria-disabled")).toBe(false);
		expect(zoomOut.hasAttribute("aria-disabled")).toBe(false);
	});

	it("does not move the camera for a press at the limit; one step away it does", () => {
		fake.zoom = fake.ceiling;
		const { container } = render(<ZoomButtons metro={null} suburbs={null} />);
		const { zoomIn, zoomOut } = buttons(container);
		fireEvent.click(zoomIn);
		expect(fake.zoomIn).not.toHaveBeenCalled();
		/* away from the ceiling (− still enabled) the same press moves the camera */
		fireEvent.click(zoomOut);
		expect(fake.zoomOut).toHaveBeenCalledTimes(1);

		fake.zoomOut.mockReset();
		moveTo(fake.floor);
		fireEvent.click(zoomOut);
		expect(fake.zoomOut).not.toHaveBeenCalled();
		fireEvent.click(zoomIn);
		expect(fake.zoomIn).toHaveBeenCalledTimes(1);
	});

	it("reads the live limits for a press that raced the last zoom event", () => {
		/* The rendered state still says "at the floor", but the camera has
		   already moved one step up: − must move it again. */
		fake.zoom = fake.floor;
		const { container } = render(<ZoomButtons metro={null} suburbs={null} />);
		const { zoomOut } = buttons(container);
		expect(zoomOut.getAttribute("aria-disabled")).toBe("true");
		fake.zoom = fake.floor + 1;
		fireEvent.click(zoomOut);
		expect(fake.zoomOut).toHaveBeenCalledTimes(1);
	});
});
