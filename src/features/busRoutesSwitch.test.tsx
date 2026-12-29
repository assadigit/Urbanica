// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ScopeData } from "./scope";

/**
 * The bus-route switch of the legend (orchestrator/CONTRACTS-DETAIL.md §8):
 * a checkbox in the Public transport group, bound to the transit store.
 * The store decides its opening value once, from the viewport width, when
 * it is created — so each case sets `window.innerWidth` first and then
 * imports the store and the card afresh (`vi.resetModules()`), the way the
 * browser would evaluate them on a phone or a desktop.
 */

const scope: ScopeData = {
	councils: [],
	centres: [],
	centralCity: [],
	generatedAt: null,
	localities: null,
	covered: false,
};

const setViewport = (width: number) => {
	vi.resetModules();
	Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
};

/** Mounts the card with a store created under the given viewport width. */
const mount = async (width: number) => {
	setViewport(width);
	const { useTransit } = await import("../core/store");
	const { ScopeCard } = await import("./ScopeCard");
	const view = render(<ScopeCard scope={scope} />);
	const box = () => view.getByTestId("bus-routes-switch") as HTMLInputElement;
	return { view, box, useTransit };
};

afterEach(() => {
	cleanup();
	vi.resetModules();
});

describe("bus-route switch — opening state (§8: on from 768 px, off on phones)", () => {
	it("is checked when the viewport is at least 768 px wide", async () => {
		const { box, useTransit } = await mount(1280);
		expect(useTransit.getState().busRoutes).toBe(true);
		expect(box().checked).toBe(true);
	});

	it("is checked at exactly 768 px (the threshold is inclusive)", async () => {
		const { box } = await mount(768);
		expect(box().checked).toBe(true);
	});

	it("is unchecked below 768 px", async () => {
		const { box, useTransit } = await mount(390);
		expect(useTransit.getState().busRoutes).toBe(false);
		expect(box().checked).toBe(false);
	});

	it("is unchecked at 767 px", async () => {
		const { box } = await mount(767);
		expect(box().checked).toBe(false);
	});
});

describe("bus-route switch — the control", () => {
	it("is a checkbox in the Public transport group, named by its label text", async () => {
		const { view, box } = await mount(1280);
		expect(box().type).toBe("checkbox");
		const group = view.container.querySelector('[data-group="transit"]');
		expect(group?.contains(box())).toBe(true);
		/* the accessible name is the label text and nothing else */
		expect(box().getAttribute("aria-label")).toBeNull();
		expect(box().closest("label")?.textContent).toBe("Bus routes");
		expect(view.getByRole("checkbox", { name: "Bus routes" })).toBe(box());
		/* the row carries the bus-line swatch: the symbol and its control are one row */
		const row = box().closest("li");
		expect(row?.dataset.entry).toBe("bus-route");
		expect(row?.querySelector(".u-swatch")?.className).toContain("u-swatch-line");
	});

	it("is rendered at every zoom: nothing hides the row", async () => {
		const { box } = await mount(390);
		expect(box().hidden).toBe(false);
		expect(box().closest("[hidden]")).toBeNull();
	});

	it("toggles the store when clicked, and follows the store back", async () => {
		const { box, useTransit } = await mount(1280);
		fireEvent.click(box());
		expect(useTransit.getState().busRoutes).toBe(false);
		expect(box().checked).toBe(false);
		fireEvent.click(box());
		expect(useTransit.getState().busRoutes).toBe(true);
		expect(box().checked).toBe(true);
		/* the store is the source of truth: a change from elsewhere (a
		   deep link, another control) moves the checkbox too */
		act(() => useTransit.getState().setBusRoutes(false));
		expect(box().checked).toBe(false);
	});

	it("is a focusable, enabled native checkbox, so Space toggles it in the browser", async () => {
		const { box, useTransit } = await mount(1280);
		expect(box().disabled).toBe(false);
		expect(box().tabIndex).toBeGreaterThanOrEqual(0);
		box().focus();
		expect(document.activeElement).toBe(box());
		/* A Space press on a focused checkbox dispatches a click; jsdom does
		   not synthesise one from the key, so the click is sent directly —
		   what the component owns is the handler the click ends in. */
		fireEvent.click(box());
		expect(useTransit.getState().busRoutes).toBe(false);
		expect(box().checked).toBe(false);
	});

	it("does not touch the selection store", async () => {
		const { useTransit } = await mount(1280);
		const { useSelection } = await import("../core/store");
		useSelection.getState().select("carlton");
		useTransit.getState().setBusRoutes(false);
		expect(useSelection.getState().selectedId).toBe("carlton");
	});
});
