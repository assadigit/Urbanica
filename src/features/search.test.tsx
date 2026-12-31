// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { defaultOverlays, useOverlays, useSelection } from "../core/store";
import { theme } from "../map/theme";
import { __resetLandmarksForTests, useLandmarks } from "./landmarks";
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
	__resetLandmarksForTests();
	useOverlays.setState({ overlays: defaultOverlays() });
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	useSelection.setState({ hoveredId: null, selectedId: null });
});

const input = () => document.querySelector<HTMLInputElement>("#u-search");
const options = () => [...document.querySelectorAll('[role="option"]')];

/** jsdom stores inline colours in rgb() form; the theme's tokens are hex. */
const asRgb = (hex: string): string => {
	const digits = hex.replace("#", "");
	const [r, g, b] = [0, 2, 4].map((at) => Number.parseInt(digits.slice(at, at + 2), 16));
	return `rgb(${r}, ${g}, ${b})`;
};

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
	v: 2,
	generated: "2026-12-30T00:00:00.000Z",
	kinds: ["street", "station", "park", "discount_chain"],
	near: ["Melbourne", "Docklands", "Moorabbin"],
	streets: ["Flinders Street", "Esmond Street", "Rathdowne Street"],
	entries: [
		["Collins Street", 0, 144.9612, -37.8167, 0],
		["Flinders Street", 1, 144.9671, -37.8183, 0, 0],
		["Carlton Gardens", 2, 144.9646, -37.8016, 0, 2],
		["Costco", 3, 144.799, -37.7697, 1, 1, "Costco"],
		["Costco Moorabbin", 3, 145.0, -37.95, 2, -1, "Costco"],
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
		// the kind glyph replaces the old dot: the option icon slot renders
		// the kind's Tabler svg, tinted with the theme's discount colour
		expect(options()[0].querySelector(".u-option-icon svg")).not.toBeNull();
		expect((options()[0].querySelector(".u-option-icon") as HTMLElement | null)?.style.color).toBe(asRgb(theme.discountPin));
		// the brand logo overlays the glyph when its png ships; until then
		// the img sits under a failing decode and the glyph stays
		expect(options()[0].querySelector("img")?.getAttribute("src")).toBe("/brand-icons/costco.png");
		// a failed brand decode (no icon shipped yet) hides the img and
		// leaves the kind glyph — the golden rule's fallback
		fireEvent.error(options()[0].querySelector("img") as HTMLImageElement);
		expect((options()[0].querySelector("img") as HTMLImageElement).style.display).toBe("none");
		expect(options()[0].querySelector(".u-option-icon svg")).not.toBeNull();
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
		const event = dispatch.mock.calls.at(-1)?.[0] as CustomEvent<{ lng: number; lat: number; name: string; kind: string; brand: string | null; street: string | null; near: string | null }>;
		expect(dispatch).toHaveBeenCalled();
		expect(event.type).toBe("urbanica:fly-to-place");
		// the whole place travels with the event: the map's pin card reads
		// the name and the address parts back from it
		expect(event.detail).toEqual({ lng: 144.799, lat: -37.7697, name: "Costco", kind: "discount_chain", brand: "Costco", street: "Esmond Street", near: "Docklands" });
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
		// a street row shows the street kind's glyph too (no brand, no dot)
		expect(options()[0].querySelector(".u-option-icon svg")).not.toBeNull();
		expect(options()[0].querySelector("img")).toBeNull();
		expect((options()[0].querySelector(".u-option-icon") as HTMLElement | null)?.style.color).toBe(asRgb(theme.streetLabel));
	});

	it("gives a suburb row a map-pin glyph in the same slot", () => {
		/* The golden rule's second half: "for others, show icons" — the
		   suburb rows are not blank either. */
		vi.stubGlobal("fetch", serveIndex(INDEX));
		renderBox();
		fireEvent.focus(input() as HTMLInputElement);
		const suburbRow = options()[0];
		expect(suburbRow.textContent).toContain("Carlton");
		expect(suburbRow.querySelector(".u-option-icon svg")).not.toBeNull();
		expect(suburbRow.querySelector("img")).toBeNull();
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
			v: 2,
			kinds: ["tram_stop"],
			near: ["Melbourne"],
			streets: ["Swanston Street"],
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

/* ---- the curated landmarks in search ---- */

const LANDMARKS_FILE = {
	v: 1,
	generated: "2026-12-30",
	source: "test fixture",
	landmarks: [
		{
			id: "melbourne-cricket-ground",
			name: "Melbourne Cricket Ground (MCG)",
			shortLabel: "MCG",
			aliases: ["the 'G"],
			category: "stadium",
			lat: -37.819909,
			lng: 144.983225,
			suburbId: "east-melbourne",
			suburbName: "East Melbourne",
			postcode: "3002",
			address: "Brunton Avenue, East Melbourne VIC 3002",
			scope: "metropolitan",
			priority: 95,
			minZoom: 0,
			image: "/landmarks/melbourne-cricket-ground.webp",
			paragraph: "A paragraph.",
			paragraphSource: "https://www.mcg.org.au/about",
			coordinateSource: "https://www.openstreetmap.org/way/210337258",
			sourceDate: "2026-12-30",
			status: "draft",
		},
	],
};

/** Serves the search index and the landmarks file; never resolves anything else. */
const serveIndexAndLandmarks = (index: unknown): ReturnType<typeof vi.fn> =>
	vi.fn(async (url: RequestInfo | URL) => {
		if (String(url) === "/data/search-index.json")
			return new Response(JSON.stringify(index), { status: 200, headers: { "Content-Type": "application/json" } });
		if (String(url) === "/data/landmarks.json")
			return new Response(JSON.stringify(LANDMARKS_FILE), { status: 200, headers: { "Content-Type": "application/json" } });
		return new Promise<Response>(() => {});
	});

describe("SearchBox (curated landmarks)", () => {
	it("finds the MCG by its short name, badges it Landmark, and picking it flies, opens the card and turns the layer on", async () => {
		vi.stubGlobal("fetch", serveIndexAndLandmarks(INDEX));
		/* the visitor had unticked Landmarks: the pick must still land on
		   a visible illustration */
		useOverlays.setState({ overlays: { ...defaultOverlays(), landmarks: false } });
		useSelection.setState({ selectedId: "carlton" });
		renderBox();
		const box = input() as HTMLInputElement;
		fireEvent.focus(box);
		fireEvent.change(box, { target: { value: "mcg" } });
		await waitFor(() => {
			expect(options().length).toBeGreaterThan(0);
			expect(options()[0].textContent).toContain("Melbourne Cricket Ground (MCG)");
		});
		expect(options()[0].textContent).toContain("Landmark");
		expect(options()[0].querySelector(".u-option-context")?.textContent).toBe("East Melbourne VIC 3002");
		expect(options()[0].querySelector("img")?.getAttribute("src")).toBe(
			"/landmarks/melbourne-cricket-ground.webp",
		);
		const dispatch = vi.spyOn(window, "dispatchEvent");
		fireEvent.click(options()[0]);
		const event = dispatch.mock.calls.at(-1)?.[0] as CustomEvent<{ id: string; lng: number; lat: number }>;
		expect(event.type).toBe("urbanica:fly-to-landmark");
		expect(event.detail).toEqual({ id: "melbourne-cricket-ground", lng: 144.983225, lat: -37.819909 });
		expect(useLandmarks.getState().openId).toBe("melbourne-cricket-ground");
		expect(useOverlays.getState().overlays.landmarks).toBe(true);
		expect(useSelection.getState().selectedId).toBeNull();
		dispatch.mockRestore();
	});
});
