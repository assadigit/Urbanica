// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rentData, type SuburbContent } from "../core/contracts";
import { __resetDataLoaderForTests } from "../core/loader";
import { useSelection } from "../core/store";
import { __resetRentForTests, rentView, RENT_STATUS } from "./rent";
import { PreviewPanel } from "./PreviewPanel";
import { EMPTY_SCOPE } from "./scope";
import { SuburbPreview } from "./SuburbPreview";
import type { SuburbMeta } from "./suburbs";

/* The rent file as Agent B writes it (PLAN section 4.1). */
const sample = {
	date: "2026-06-30",
	measure: "all-dwellings",
	source: "https://www.dffh.vic.gov.au/moving-annual-median-rent-suburb-and-town-june-quarter-2026",
	publisher: "Homes Victoria, Victorian Government",
	licence: "CC BY 4.0",
	generated: "2026-12-29T04:00:00.000Z",
	suburbs: {
		carlton: { median: 520, count: 611, index: 107.1 },
		fitzroy: { median: 480 },
	},
};

const metas: SuburbMeta[] = [
	{ suburbId: "melbourne", name: "Melbourne", inner: true },
	{ suburbId: "carlton", name: "Carlton", inner: true },
];

/* Hand-written affordability (Carlton's 2021 census figure) that the
   official figure must replace when the report lists the suburb. */
const carltonContent: SuburbContent = {
	suburbId: "carlton",
	guideLine: { status: "draft", value: "Cafés, gardens and the university", source: "https://example.com/carlton", date: "2026-12-27" },
	tiles: {
		lifestyle: { status: "placeholder" },
		affordability: { status: "draft", value: "Rent near $475 weekly", source: "https://example.com/rent", date: "2021-08-10" },
		areaType: { status: "placeholder" },
		transport: { status: "placeholder" },
		knownFor: { status: "placeholder" },
		essentials: { status: "placeholder" },
	},
};

const rentResponse = (file: unknown) =>
	vi.fn(async () => ({ ok: true, json: async () => file }));

const missingResponse = vi.fn(async () => ({ ok: false, json: async () => null }));

beforeEach(() => {
	__resetDataLoaderForTests();
	__resetRentForTests();
	useSelection.setState({ hoveredId: null, selectedId: null });
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	__resetDataLoaderForTests();
	__resetRentForTests();
	useSelection.setState({ hoveredId: null, selectedId: null });
});

describe("rentView — the official figure wins only where the report lists the suburb", () => {
	const file = rentData.parse(sample);

	it("shows the report's median with the year line and the draft chip", () => {
		const view = rentView(file, "carlton");
		expect(view).not.toBeNull();
		expect(view?.value).toBe("Median rent $520 weekly");
		expect(view?.yearLine).toBe("Year to June 2026");
		expect(view?.badge).toBe("Not yet checked");
		expect(view?.source).toBe(sample.source);
		expect(view?.host).toBe("www.dffh.vic.gov.au");
		expect(view?.dateLine).toBe("30 June 2026");
	});

	it("shows the rent index when the file carries one, and nothing when it does not", () => {
		/* The index is the area's rent as a ratio to metro Melbourne (= 100),
		   from the same report; it is rounded to a whole number on the tile. */
		expect(rentView(file, "carlton")?.indexLine).toBe("Rent index 107 (metro = 100)");
		expect(rentView(file, "fitzroy")?.indexLine).toBeUndefined();
	});

	it("carries the draft chip until RENT_STATUS is verified", () => {
		/* The owner flips RENT_STATUS after the spot-check (PLAN 7.3);
		   this test is the reminder to re-check the chip rendering then. */
		expect(RENT_STATUS).toBe("draft");
		expect(rentView(file, "carlton")?.badge).toBe("Not yet checked");
	});

	it("returns null for a suburb the report does not list", () => {
		/* Richmond: no entry — the tile stays with the hand-written or
		   placeholder content, exactly as before the rent file existed. */
		expect(rentView(file, "richmond")).toBeNull();
	});

	it("returns null when there is no rent file", () => {
		expect(rentView(null, "carlton")).toBeNull();
	});
});

describe("the affordability tile", () => {
	it("replaces the hand-written figure with the official one", async () => {
		vi.stubGlobal("fetch", rentResponse(sample));
		const { container } = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[1]} content={carltonContent} />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.textContent).toContain("Median rent $520 weekly");
		});
		/* The 2021 census figure gives way to the official one (PLAN 4.1). */
		expect(container.textContent).not.toContain("$475");
		expect(container.textContent).toContain("Year to June 2026");
		expect(container.textContent).toContain("Not yet checked");
		expect(container.textContent).toContain("Rent index 107 (metro = 100)");
	});

	it("keeps the hand-written figure when the file is missing", async () => {
		vi.stubGlobal("fetch", missingResponse);
		const { container } = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[1]} content={carltonContent} />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.textContent).toContain("Rent near $475 weekly");
		});
		expect(container.textContent).not.toContain("Median rent $520 weekly");
	});

	it("keeps the hand-written figure when the file is invalid", async () => {
		vi.stubGlobal("fetch", rentResponse({ date: "nope" }));
		const { container } = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[1]} content={carltonContent} />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.textContent).toContain("Rent near $475 weekly");
		});
	});

	it("loads the file only when a tile is first shown, and only once", async () => {
		const fetchMock = rentResponse(sample);
		vi.stubGlobal("fetch", fetchMock);

		/* Nothing selected: the intro shows no tile, so nothing is fetched. */
		const intro = render(
			<MemoryRouter>
				<PreviewPanel suburbs={metas} scope={EMPTY_SCOPE} />
			</MemoryRouter>,
		);
		expect(intro.container.textContent).toContain("A calm guide to metropolitan Melbourne.");
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(fetchMock).not.toHaveBeenCalled();

		/* First tile shown: one load. */
		const first = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[1]} content={carltonContent} />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(first.container.textContent).toContain("Median rent $520 weekly");
		});
		expect(fetchMock).toHaveBeenCalledTimes(1);

		/* Later tiles reuse the cached load — no second request. */
		const second = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[0]} content={carltonContent} />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(second.container.textContent).toContain("Melbourne");
		});
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
