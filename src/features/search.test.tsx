// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { useSelection } from "../core/store";
import { __resetSearchIndexForTests } from "./searchIndex";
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
	/* focusing the input now starts the search-index load; every case
	   stubs fetch differently, so both caches start clean */
	__resetDataLoaderForTests();
	__resetSearchIndexForTests();
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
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

/* ---- the search-everything round: places from search-index.json ---- */

const INDEX = {
	v: 1,
	generated: "2026-12-30T00:00:00.000Z",
	kinds: ["street", "station", "park", "discount_chain"],
	near: ["Melbourne", "Docklands", "Moorabbin"],
	entries: [
		["Collins Street", 0, 144.9612, -37.8167, 0],
		["Flinders Street", 1, 144.9671, -37.8183, 0],
		["Carlton Gardens", 2, 144.9646, -37.8016, 0],
		["Costco", 3, 144.799, -37.7697, 1, "Costco"],
		["Costco Moorabbin", 3, 145.0, -37.95, 2, "Costco"],
	],
};

/** Serves `index` for /data/search-index.json (a never-resolving answer for everything else). */
const serveIndex = (index: unknown): ReturnType<typeof vi.fn> =>
	vi.fn(async (url: RequestInfo | URL) => {
		if (String(url) === "/data/search-index.json") return new Response(JSON.stringify(index), { status: 200, headers: { "Content-Type": "application/json" } });
		return new Promise<Response>(() => {});
	});

describe("SearchBox (search everything)", () => {
	it("requests the search index only after focus, exactly once", async () => {
		/* The opening view must not pay for the index (the budget gate): no
		   request at mount, one on the first focus, still one on the first
		   change (the in-flight load is shared). */
		const fetchMock = serveIndex(INDEX);
		vi.stubGlobal("fetch", fetchMock);
		renderBox();
		expect(fetchMock).not.toHaveBeenCalled();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "costco" } });
		await waitFor(() => {
			expect(fetchMock.mock.calls.map((call) => String(call[0])).filter((url) => url === "/data/search-index.json")).toHaveLength(1);
		});
	});

	it("lists place hits with the kind badge and the near suburb once the index lands", async () => {
		vi.stubGlobal("fetch", serveIndex(INDEX));
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "costco" } });
		await waitFor(() => {
			expect(options().length).toBe(2);
		});
		for (const option of options()) {
			expect(option.textContent).toContain("Discount store");
		}
		expect(options()[0].querySelector(".u-option-context")?.textContent).toBe("Docklands");
		expect(options()[1].querySelector(".u-option-context")?.textContent).toBe("Moorabbin");
		// the shopping kind dot is painted with the theme's discount colour
		expect((options()[0].querySelector(".u-option-icon") as HTMLElement | null)?.style.backgroundColor).not.toBe("");
		// no brand icon ships yet: the img errors on decode and the dot stays
		expect(options()[0].querySelector("img")?.getAttribute("src")).toBe("/brand-icons/costco.png");
	});

	it("picking a place dispatches the fly-to event, clears the selection and keeps the query", async () => {
		vi.stubGlobal("fetch", serveIndex(INDEX));
		useSelection.setState({ selectedId: "carlton" });
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "costco" } });
		await waitFor(() => {
			expect(options().length).toBe(2);
		});
		const dispatch = vi.spyOn(window, "dispatchEvent");
		fireEvent.click(options()[0]);
		const event = dispatch.mock.calls.at(-1)?.[0] as CustomEvent<{ lng: number; lat: number }>;
		expect(dispatch).toHaveBeenCalled();
		expect(event.type).toBe("urbanica:fly-to-place");
		expect(event.detail).toEqual({ lng: 144.799, lat: -37.7697 });
		// the store stays suburb-only: the place cleared the selection
		expect(useSelection.getState().selectedId).toBeNull();
		// the query and the list stay open for the next Costco of the search
		expect(box.value).toBe("costco");
		expect(options().length).toBe(2);
		dispatch.mockRestore();
	});

	it("finds a street entry", async () => {
		vi.stubGlobal("fetch", serveIndex(INDEX));
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "collins street" } });
		await waitFor(() => {
			expect(options().length).toBe(1);
		});
		expect(options()[0].textContent).toContain("Collins Street");
	});

	it("keeps the suburb first for a suburb query once the index has landed", async () => {
		vi.stubGlobal("fetch", serveIndex(INDEX));
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "carlton" } });
		// two hits once the index lands: the Carlton suburb and the Carlton
		// Gardens monument — the suburb outranks the place (an e2e types
		// "carlton" + Enter with no arrows and expects the suburb selected)
		await waitFor(() => {
			expect(options().length).toBe(2);
		});
		expect(options()[0].textContent).toContain("Carlton");
		expect(options()[0].querySelector(".u-option-badge")?.textContent).toBe("Inner Melbourne");
		fireEvent.keyDown(box, { key: "Enter" });
		expect(useSelection.getState().selectedId).toBe("carlton");
		expect(box.value).toBe("");
		expect(options().length).toBe(0);
	});

	it("hints that places are still loading, then stops once the load settles", async () => {
		/* The fetch never resolves: the query runs against the suburbs alone
		   while the hint says places are coming; a failed load (the file
		   missing) must settle the hint too — it is not a forever line. */
		vi.stubGlobal("fetch", vi.fn(async () => new Response("not found", { status: 404 })));
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "nowhere" } });
		await waitFor(() => {
			expect(document.querySelector('[role="status"]')?.textContent).toContain("nowhere");
		});
		await waitFor(() => {
			expect(document.querySelector(".u-search-hint")).toBeNull();
		});
	});

	it("shows the loading hint while the index is still on the wire", async () => {
		vi.stubGlobal("fetch", serveIndex(INDEX));
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "nowhere" } });
		// suburbs alone answer nothing for "nowhere": the hint explains the rest
		expect(document.querySelector('[role="status"]')?.textContent).toContain("nowhere");
		expect(document.querySelector(".u-search-hint")?.getAttribute("aria-live")).toBe("polite");
		await waitFor(() => {
			expect(document.querySelector(".u-search-hint")).toBeNull();
		});
	});

	it("caps the list and shows the '+n more' footer", async () => {
		const big = {
			v: 1,
			kinds: ["tram_stop"],
			near: ["Melbourne"],
			entries: Array.from({ length: 32 }, (_, i) => [`Stop ${String(i).padStart(2, "0")}`, 0, 144.9 + i / 100, -37.8 - i / 100, 0]),
		};
		vi.stubGlobal("fetch", serveIndex(big));
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "stop" } });
		await waitFor(() => {
			expect(options().length).toBe(30);
		});
		expect(document.querySelector(".u-search-more")?.textContent).toBe("+2 more results");
	});
});
