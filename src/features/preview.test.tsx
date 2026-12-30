// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SuburbContent } from "../core/contracts";
import { useSelection } from "../core/store";
import { BottomSheet } from "./BottomSheet";
import { placeholderContent } from "./content";
import { PreviewPanel } from "./PreviewPanel";
import { EMPTY_SCOPE } from "./scope";
import { SuburbPreview } from "./SuburbPreview";
import type { SuburbMeta } from "./suburbs";

const metas: SuburbMeta[] = [
	{ suburbId: "melbourne", name: "Melbourne", inner: true },
	{ suburbId: "carlton", name: "Carlton", inner: true },
	{ suburbId: "richmond", name: "Richmond", inner: true },
];

const draftContent: SuburbContent = {
	suburbId: "carlton",
	guideLine: { status: "draft", value: "Cafés, gardens and the university", source: "https://example.com/carlton", date: "2026-12-27" },
	tiles: {
		lifestyle: { status: "draft", value: "Café life", source: "https://example.com/lifestyle", date: "2026-12-27" },
		affordability: { status: "placeholder" },
		areaType: { status: "placeholder" },
		transport: { status: "verified", value: "Two tram lines", source: "https://example.com/transport", date: "2026-12-01" },
		knownFor: { status: "placeholder" },
		essentials: { status: "placeholder" },
	},
};

beforeEach(() => {
	useSelection.setState({ hoveredId: null, selectedId: null });
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	useSelection.setState({ hoveredId: null, selectedId: null });
});

describe("SuburbPreview", () => {
	it("shows Coming later for placeholder fields", () => {
		const { container } = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[1]} content={placeholderContent("carlton")} />
			</MemoryRouter>,
		);
		expect(container.textContent).toContain("Carlton");
		expect(container.textContent).toContain("Coming later");
	});

	it("adds the compact class only when asked", () => {
		const full = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[1]} content={draftContent} />
			</MemoryRouter>,
		);
		expect(full.container.querySelector(".u-preview")?.classList.contains("u-preview-compact")).toBe(false);

		const compact = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[1]} content={draftContent} compact />
			</MemoryRouter>,
		);
		expect(compact.container.querySelector(".u-preview")?.classList.contains("u-preview-compact")).toBe(true);
	});

	it("shows draft values with the Not yet checked chip", () => {
		const { container } = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[1]} content={draftContent} />
			</MemoryRouter>,
		);
		expect(container.textContent).toContain("Cafés, gardens and the university");
		expect(container.textContent).toContain("Not yet checked");
		expect(container.textContent).toContain("Café life");
		expect(container.textContent).toContain("Two tram lines");
	});

	it("links to the full guide only for the CBD and Carlton", () => {
		const full = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[0]} content={placeholderContent("melbourne")} />
			</MemoryRouter>,
		);
		expect(full.container.querySelector('a[href="/suburbs/melbourne"]')).not.toBeNull();

		const partial = render(
			<MemoryRouter>
				<SuburbPreview meta={metas[2]} content={placeholderContent("richmond")} />
			</MemoryRouter>,
		);
		expect(partial.container.querySelector('a[href^="/suburbs/"]')).toBeNull();
	});
});

describe("PreviewPanel", () => {
	it("shows the calm intro when nothing is hovered or selected", () => {
		const { container } = render(
			<MemoryRouter>
				<PreviewPanel suburbs={metas} scope={EMPTY_SCOPE} />
			</MemoryRouter>,
		);
		expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
	});

	it("previews the hovered suburb and falls back to the selected one", async () => {
		useSelection.setState({ selectedId: "carlton", hoveredId: null });
		const { container } = render(
			<MemoryRouter>
				<PreviewPanel suburbs={metas} scope={EMPTY_SCOPE} />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.textContent).toContain("Carlton");
		});
		useSelection.setState({ hoveredId: "richmond" });
		await waitFor(() => {
			expect(container.textContent).toContain("Richmond");
		});
		useSelection.setState({ hoveredId: null });
		await waitFor(() => {
			expect(container.textContent).toContain("Carlton");
		});
	});

	it("clears the locked selection from the panel close button", async () => {
		useSelection.setState({ selectedId: "carlton" });
		const { container } = render(
			<MemoryRouter>
				<PreviewPanel suburbs={metas} scope={EMPTY_SCOPE} />
			</MemoryRouter>,
		);
		const close = await waitFor(() => {
			const button = container.querySelector<HTMLButtonElement>('[aria-label="Clear the selected suburb"]');
			expect(button).not.toBeNull();
			return button as HTMLButtonElement;
		});
		fireEvent.click(close);
		expect(useSelection.getState().selectedId).toBeNull();
	});

	it("switches the whole panel to the compact variant on short desktop windows", async () => {
		/* The full preview needs ~870px of panel; a short window must not
		   force users to scroll the six tiles out of view. */
		const listeners = new Set<(event: { matches: boolean }) => void>();
		const mql = { matches: true, addEventListener: (_: string, fn: () => void) => listeners.add(fn), removeEventListener: (_: string, fn: () => void) => listeners.delete(fn) };
		vi.stubGlobal("matchMedia", () => mql);
		useSelection.setState({ selectedId: "carlton" });
		const { container } = render(
			<MemoryRouter>
				<PreviewPanel suburbs={metas} scope={EMPTY_SCOPE} />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.textContent).toContain("Carlton");
		});
		expect(container.querySelector(".u-panel")?.classList.contains("u-panel-compact")).toBe(true);
		expect(container.querySelector(".u-preview")?.classList.contains("u-preview-compact")).toBe(true);
		/* Compact credits: one licence line, not the two full paragraphs. */
		const line = container.querySelector(".u-credit-line");
		expect(line?.textContent).toContain("Vicmap");
		expect(line?.textContent).toContain("OpenStreetMap");
		expect(container.querySelectorAll(".u-credits p")).toHaveLength(1);
		mql.matches = false;
		for (const fn of listeners) fn({ matches: false });
		await waitFor(() => {
			expect(container.querySelector(".u-panel")?.classList.contains("u-panel-compact")).toBe(false);
		});
		/* full credits: water/parks, A's LGA line, D's two lines, DTP GTFS,
		   OSM, the derived CBD extent (map-detail round adds the GTFS line) */
		/* nine since main's SEIFA round appended its paragraph */
	expect(container.querySelectorAll(".u-credits p")).toHaveLength(9);
		expect(container.textContent).toContain("derived by dissolving the boundaries of the 31 metropolitan councils");
		expect(container.textContent).toContain("Plan for Victoria (Victorian Government, 2025)");
		expect(container.textContent).toContain("Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning (CC BY 4.0)");
		expect(container.textContent).toContain("Detail map (roads, railway lines, tram tracks, stops, rivers, small parks, landmarks and affordable shopping): © OpenStreetMap contributors");
		expect(container.textContent).toContain("CBD extent: derived by Urbanica from OpenStreetMap street centrelines");
		expect(container.textContent).toContain("an indicative extent, not a planning-scheme or gazetted boundary");
	});
});

describe("BottomSheet", () => {
	it("peeks the selected suburb and expands with the tiles and credits", async () => {
		useSelection.setState({ selectedId: "carlton" });
		let expanded = false;
		const { container } = render(
			<MemoryRouter>
				<BottomSheet
					scope={EMPTY_SCOPE}
					suburbs={metas}
					expanded={expanded}
					onToggle={(next) => {
						expanded = next;
					}}
				/>
			</MemoryRouter>,
		);
		const toggle = container.querySelector<HTMLButtonElement>('[aria-controls]');
		expect(toggle).not.toBeNull();
		expect(toggle?.textContent).toContain("Carlton");
		fireEvent.click(toggle as HTMLButtonElement);
		expect(expanded).toBe(true);
	});

	it("shows the suburb name and guide line once each when expanded", async () => {
		/* Round 2: the header used to repeat both under the preview title. */
		useSelection.setState({ selectedId: "carlton" });
		const { container } = render(
			<MemoryRouter>
				<BottomSheet scope={EMPTY_SCOPE} suburbs={metas} expanded onToggle={() => {}} />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.querySelector(".u-sheet-body")?.textContent).toContain("Italian restaurants and cafés");
		});
		const occurrences = (needle: string) =>
			(container.textContent ?? "").split(needle).length - 1;
		expect(occurrences("Carlton")).toBe(1);
		expect(occurrences("Italian restaurants and cafés")).toBe(1);
		/* The header leaves both to the preview body. */
		expect(container.querySelector<HTMLButtonElement>(".u-sheet-toggle")?.textContent).not.toContain("Carlton");
		expect(container.querySelector<HTMLButtonElement>(".u-sheet-toggle")?.textContent).not.toContain(
			"Italian restaurants",
		);
	});

	it("labels the toggle for the empty state, not suburb details", () => {
		const collapsed = render(
			<MemoryRouter>
				<BottomSheet scope={EMPTY_SCOPE} suburbs={metas} expanded={false} onToggle={() => {}} />
			</MemoryRouter>,
		);
		expect(collapsed.container.querySelector('[aria-controls]')?.getAttribute("aria-label")).toBe(
			"About this guide",
		);
		const expanded = render(
			<MemoryRouter>
				<BottomSheet scope={EMPTY_SCOPE} suburbs={metas} expanded onToggle={() => {}} />
			</MemoryRouter>,
		);
		expect(expanded.container.querySelector('[aria-controls]')?.getAttribute("aria-label")).toBe(
			"Hide this guide",
		);
	});

	it("labels the toggle for suburb details while a suburb shows", async () => {
		useSelection.setState({ selectedId: "carlton" });
		const collapsed = render(
			<MemoryRouter>
				<BottomSheet scope={EMPTY_SCOPE} suburbs={metas} expanded={false} onToggle={() => {}} />
			</MemoryRouter>,
		);
		expect(collapsed.container.querySelector('[aria-controls]')?.getAttribute("aria-label")).toBe(
			"Show suburb details",
		);
		const expanded = render(
			<MemoryRouter>
				<BottomSheet scope={EMPTY_SCOPE} suburbs={metas} expanded onToggle={() => {}} />
			</MemoryRouter>,
		);
		expect(expanded.container.querySelector('[aria-controls]')?.getAttribute("aria-label")).toBe(
			"Hide suburb details",
		);
	});

	it("names the coverage in the empty peek and shows the app tagline when nothing is selected", () => {
		/* The peek used to repeat the wordmark; the header already carries
		   it, so the one scope surface on a phone now names the coverage. */
		const { container } = render(
			<MemoryRouter>
				<BottomSheet scope={EMPTY_SCOPE} suburbs={metas} expanded={false} onToggle={() => {}} />
			</MemoryRouter>,
		);
		expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
		expect(container.querySelector(".u-sheet-title")?.textContent).toBe("Metropolitan Melbourne");
	});

	it("carries the scope card in its empty body and collapses after a council is chosen", async () => {
		/* CONTRACTS §6: the phone's legend lives in the sheet's empty state.
		   Choosing a council flies the map there, so the expanded sheet must
		   get out of the way and hand focus to its toggle (the pressed row
		   is inside the now-hidden body). */
		const seen: string[] = [];
		const listener = (event: Event) => seen.push((event as CustomEvent<{ lgaId: string }>).detail.lgaId);
		window.addEventListener("urbanica:fly-to-lga", listener);
		const onToggle = vi.fn();
		const scope = {
			...EMPTY_SCOPE,
			councils: [{ lgaId: "lga-343", name: "Melbourne", officialName: "Melbourne City" }],
			covered: false,
		};
		try {
			const { container, getByRole, getAllByRole } = render(
				<MemoryRouter>
					<BottomSheet scope={scope} suburbs={metas} expanded onToggle={onToggle} />
				</MemoryRouter>,
			);
			expect(container.querySelector('[data-testid="scope-card"]')).not.toBeNull();
			expect(container.textContent).toContain("Councils & centres");
			fireEvent.click(getByRole("button", { name: "Councils (1)" }));
			fireEvent.click(getAllByRole("button", { name: /^Show / })[0] as HTMLElement);
			expect(document.activeElement).toBe(container.querySelector(".u-sheet-toggle"));
		} finally {
			window.removeEventListener("urbanica:fly-to-lga", listener);
		}
		expect(seen).toEqual(["lga-343"]);
		expect(onToggle).toHaveBeenCalledWith(false);
	});

	it("keeps the licence line visible while collapsed and drops it when expanded", () => {
		/* The map's attribution control sits behind the sheet on phones, so
		   the collapsed peek must credit the data sources on its own. */
		const collapsed = render(
			<MemoryRouter>
				<BottomSheet scope={EMPTY_SCOPE} suburbs={metas} expanded={false} onToggle={() => {}} />
			</MemoryRouter>,
		);
		const credit = collapsed.container.querySelector(".u-sheet-credit");
		expect(credit?.textContent).toContain("Vicmap");
		expect(credit?.textContent).toContain("OpenStreetMap");

		const expanded = render(
			<MemoryRouter>
				<BottomSheet scope={EMPTY_SCOPE} suburbs={metas} expanded onToggle={() => {}} />
			</MemoryRouter>,
		);
		/* Expanded: no duplicate line — the full credits block carries it. */
		expect(expanded.container.querySelector(".u-sheet-credit")).toBeNull();
		expect(expanded.container.querySelector(".u-sheet-body")?.textContent).toContain(
			"© The State of Victoria",
		);
	});
});
