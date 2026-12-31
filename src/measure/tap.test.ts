// @vitest-environment jsdom
/**
 * The pointer tap detection behind the measure/toolkit tools: a tap that
 * drifts a few px (a real finger/trackpad) must still count — MapLibre's
 * click, with its 3 px tolerance, dropped those, so elevation/corridor
 * taps added no points. A pan and a pinch must not count.
 */
import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { attachMapTap, TAP_MAX_DRIFT_PX } from "./tap";

const setup = () => {
	const canvas = document.createElement("canvas");
	document.body.appendChild(canvas);
	const onTap = vi.fn();
	const detach = attachMapTap(
		{
			getCanvas: () => canvas,
			unproject: ([x, y]) => ({ lng: x / 1000, lat: -y / 1000 }),
		},
		onTap,
	);
	return { canvas, onTap, detach };
};

const down = (
	canvas: HTMLElement,
	x: number,
	y: number,
	extra: Record<string, unknown> = {},
) =>
	fireEvent.pointerDown(canvas, {
		clientX: x,
		clientY: y,
		pointerId: 1,
		pointerType: "touch",
		button: 0,
		isPrimary: true,
		...extra,
	});

const up = (
	canvas: HTMLElement,
	x: number,
	y: number,
	extra: Record<string, unknown> = {},
) =>
	fireEvent.pointerUp(canvas, {
		clientX: x,
		clientY: y,
		pointerId: 1,
		pointerType: "touch",
		button: 0,
		isPrimary: true,
		...extra,
	});

describe("attachMapTap", () => {
	it("a clean tap reports the point and its lng/lat", () => {
		const { canvas, onTap } = setup();
		down(canvas, 300, 200);
		up(canvas, 300, 200);
		expect(onTap).toHaveBeenCalledTimes(1);
		expect(onTap).toHaveBeenCalledWith({ x: 300, y: 200 }, [0.3, -0.2]);
	});

	it("a tap drifting 8 px still counts (MapLibre's click dropped it)", () => {
		const { canvas, onTap } = setup();
		down(canvas, 300, 200);
		up(canvas, 306, 205); // ≈7.8 px of drift
		expect(onTap).toHaveBeenCalledTimes(1);
	});

	it("a drift beyond the threshold is a pan, not a tap", () => {
		const { canvas, onTap } = setup();
		down(canvas, 300, 200);
		up(canvas, 300 + TAP_MAX_DRIFT_PX + 5, 200);
		expect(onTap).not.toHaveBeenCalled();
	});

	it("a second pointer makes it a pinch, never a tap", () => {
		const { canvas, onTap } = setup();
		down(canvas, 300, 200);
		down(canvas, 340, 200, { pointerId: 2, isPrimary: false });
		up(canvas, 300, 200);
		up(canvas, 340, 200, { pointerId: 2, isPrimary: false });
		expect(onTap).not.toHaveBeenCalled();
		// and the next clean tap works again
		down(canvas, 300, 200);
		up(canvas, 300, 200);
		expect(onTap).toHaveBeenCalledTimes(1);
	});

	it("a held press released in place still taps (no duration cutoff)", () => {
		const { canvas, onTap } = setup();
		down(canvas, 300, 200);
		// jsdom stamps events on an epoch clock, browsers on a performance
		// clock: be later than either by 5 s — still a tap
		const event = new MouseEvent("pointerup", {
			bubbles: true,
			clientX: 302,
			clientY: 201,
			button: 0,
		});
		Object.defineProperties(event, {
			pointerId: { value: 1 },
			pointerType: { value: "touch" },
			timeStamp: { value: Math.max(performance.now(), Date.now()) + 5_000 },
		});
		canvas.dispatchEvent(event);
		expect(onTap).toHaveBeenCalledTimes(1);
	});

	it("a right-click is not a tap", () => {
		const { canvas, onTap } = setup();
		down(canvas, 300, 200, { pointerType: "mouse", button: 2 });
		up(canvas, 300, 200, { pointerType: "mouse", button: 2 });
		expect(onTap).not.toHaveBeenCalled();
	});

	it("an up retargeted to the canvas container still counts (MapLibre captures a drifting press there)", () => {
		const { canvas, onTap } = setup();
		down(canvas, 300, 200);
		// pointer capture: the up's target is the container, not the canvas
		up(canvas.parentElement as HTMLElement, 306, 205);
		expect(onTap).toHaveBeenCalledTimes(1);
	});

	it("a press starting off the canvas (a card, a toolbar) never taps", () => {
		const { canvas, onTap } = setup();
		const card = document.createElement("section");
		canvas.parentElement?.appendChild(card);
		down(card, 300, 200);
		up(card, 300, 200);
		expect(onTap).not.toHaveBeenCalled();
	});

	it("pointercancel abandons the press; detach stops listening", () => {
		const { canvas, onTap, detach } = setup();
		down(canvas, 300, 200);
		fireEvent.pointerCancel(canvas, { pointerId: 1 });
		up(canvas, 300, 200);
		expect(onTap).not.toHaveBeenCalled();
		detach();
		down(canvas, 300, 200);
		up(canvas, 300, 200);
		expect(onTap).not.toHaveBeenCalled();
	});
});
