// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useSelection } from "../core/store";
import { SearchBox } from "./SearchBox";
import type { SuburbMeta } from "./suburbs";

const suburbs: SuburbMeta[] = [
	{ suburbId: "carlton", name: "Carlton", inner: true },
	{ suburbId: "melbourne", name: "Melbourne", inner: true },
	{ suburbId: "richmond", name: "Richmond", inner: true },
	{ suburbId: "st-kilda", name: "St Kilda", inner: false },
];

const renderBox = () =>
	render(
		<MemoryRouter>
			<SearchBox suburbs={suburbs} inputId="u-search" />
		</MemoryRouter>,
	);

beforeEach(() => {
	useSelection.setState({ hoveredId: null, selectedId: null });
});

afterEach(() => {
	cleanup();
	useSelection.setState({ hoveredId: null, selectedId: null });
});

const input = () => document.querySelector<HTMLInputElement>("#u-search");
const options = () => [...document.querySelectorAll('[role="option"]')];

describe("SearchBox", () => {
	it("lists every suburb while the query is empty (keyboard list alternative)", () => {
		renderBox();
		fireEvent.focus(input() as HTMLInputElement);
		expect(options().length).toBe(suburbs.length);
	});

	it("filters as you type and marks the first result active", () => {
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "car" } });
		expect(options().length).toBe(1);
		expect(options()[0].textContent).toContain("Carlton");
		expect(box.getAttribute("aria-activedescendant")).toBe(options()[0].id);
	});

	it("shows a no-results status instead of an empty listbox", () => {
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "nowhere" } });
		expect(options().length).toBe(0);
		expect(document.querySelector('[role="status"]')?.textContent).toContain("nowhere");
	});

	it("moves through the list with arrow keys and picks with Enter", () => {
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.keyDown(box, { key: "ArrowDown" });
		expect(box.getAttribute("aria-activedescendant")).toBe(options()[1].id);
		fireEvent.keyDown(box, { key: "ArrowDown" });
		expect(box.getAttribute("aria-activedescendant")).toBe(options()[2].id);
		fireEvent.keyDown(box, { key: "Enter" });
		expect(useSelection.getState().selectedId).toBe(suburbs[2].suburbId);
		expect(box.value).toBe("");
		expect(options().length).toBe(0);
	});

	it("picks a suburb by clicking an option", () => {
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.click(options()[3]);
		expect(useSelection.getState().selectedId).toBe("st-kilda");
	});

	it("closes the list on Escape inside the input", () => {
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.keyDown(box, { key: "ArrowDown" });
		fireEvent.keyDown(box, { key: "Escape" });
		expect(options().length).toBe(0);
	});

	it("keeps the scrollable option list out of the tab order", () => {
		/* Browsers make a scrollable box a sequential focus stop; without
		   tabIndex -1 a Tab from the input drops focus onto <body> for one
		   key press (measured in Chromium with the full 489-option list). */
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		expect(options().length).toBeGreaterThan(0);
		const listbox = document.querySelector('[role="listbox"]');
		expect(listbox?.getAttribute("tabindex")).toBe("-1");

		fireEvent.change(box, { target: { value: "zzzz" } });
		const noResults = document.querySelector('[role="status"]');
		expect(noResults?.getAttribute("tabindex")).toBe("-1");
	});
});
