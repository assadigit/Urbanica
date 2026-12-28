// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SuburbContent } from "../core/contracts";
import { useSelection } from "../core/store";
import { BottomSheet } from "./BottomSheet";
import { placeholderContent } from "./content";
import { PreviewPanel } from "./PreviewPanel";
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
				<PreviewPanel suburbs={metas} />
			</MemoryRouter>,
		);
		expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
	});

	it("previews the hovered suburb and falls back to the selected one", async () => {
		useSelection.setState({ selectedId: "carlton", hoveredId: null });
		const { container } = render(
			<MemoryRouter>
				<PreviewPanel suburbs={metas} />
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
				<PreviewPanel suburbs={metas} />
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
});

describe("BottomSheet", () => {
	it("peeks the selected suburb and expands with the tiles and credits", async () => {
		useSelection.setState({ selectedId: "carlton" });
		let expanded = false;
		const { container } = render(
			<MemoryRouter>
				<BottomSheet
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

	it("shows the app tagline when nothing is selected", () => {
		const { container } = render(
			<MemoryRouter>
				<BottomSheet suburbs={metas} expanded={false} onToggle={() => {}} />
			</MemoryRouter>,
		);
		expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
		expect(container.textContent).toContain("Urbanica");
	});

	it("keeps the licence line visible while collapsed and drops it when expanded", () => {
		/* The map's attribution control sits behind the sheet on phones, so
		   the collapsed peek must credit the data sources on its own. */
		const collapsed = render(
			<MemoryRouter>
				<BottomSheet suburbs={metas} expanded={false} onToggle={() => {}} />
			</MemoryRouter>,
		);
		const credit = collapsed.container.querySelector(".u-sheet-credit");
		expect(credit?.textContent).toContain("Vicmap");
		expect(credit?.textContent).toContain("OpenStreetMap");

		const expanded = render(
			<MemoryRouter>
				<BottomSheet suburbs={metas} expanded onToggle={() => {}} />
			</MemoryRouter>,
		);
		/* Expanded: no duplicate line — the full credits block carries it. */
		expect(expanded.container.querySelector(".u-sheet-credit")).toBeNull();
		expect(expanded.container.querySelector(".u-sheet-body")?.textContent).toContain(
			"© The State of Victoria",
		);
	});
});
