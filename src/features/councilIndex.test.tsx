// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCouncilSelection } from "../core/store";
import { CouncilIndex } from "./CouncilIndex";
import type { CouncilEntry } from "./scope";

const councils: CouncilEntry[] = [
	{ lgaId: "lga-1", name: "Banyule", officialName: "Banyule City" },
	{ lgaId: "lga-2", name: "Merri-bek", officialName: "Merri-bek City" },
	{ lgaId: "lga-3", name: "Yarra", officialName: "Yarra City" },
	{ lgaId: "lga-4", name: "Yarra Ranges", officialName: "Yarra Ranges Shire" },
];

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	useCouncilSelection.setState({ selectedLgaId: null });
});

describe("CouncilIndex", () => {
	it("renders nothing while the index is empty (no dead control)", () => {
		const { container } = render(<CouncilIndex councils={[]} />);
		expect(container.firstChild).toBeNull();
	});

	it("is a collapsed disclosure titled with the count", () => {
		const { getByRole } = render(<CouncilIndex councils={councils} />);
		const toggle = getByRole("button", { name: "Councils (4)" });
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(document.querySelector(".u-disclosure-body")?.hasAttribute("hidden")).toBe(true);
	});

	it("opens to a filter and every council as a button", () => {
		const { getByRole, getAllByRole } = render(<CouncilIndex councils={councils} />);
		fireEvent.click(getByRole("button", { name: "Councils (4)" }));
		expect(getByRole("searchbox", { name: "Filter councils" })).toBeTruthy();
		const items = getAllByRole("button", { name: /^Show / });
		expect(items.map((b) => b.getAttribute("data-lga-id"))).toEqual(["lga-1", "lga-2", "lga-3", "lga-4"]);
		/* display name and official name are both shown */
		expect(items[3]?.textContent).toContain("Yarra Ranges");
		expect(items[3]?.textContent).toContain("Yarra Ranges Shire");
	});

	it("narrows the list as the visitor types and says when nothing matches", () => {
		const { getByRole, getAllByRole, queryByRole, getByText } = render(<CouncilIndex councils={councils} />);
		fireEvent.click(getByRole("button", { name: "Councils (4)" }));
		const filter = getByRole("searchbox", { name: "Filter councils" });
		fireEvent.change(filter, { target: { value: "yarra" } });
		expect(getAllByRole("button", { name: /^Show / }).map((b) => b.getAttribute("data-lga-id"))).toEqual(["lga-3", "lga-4"]);
		fireEvent.change(filter, { target: { value: "geelong" } });
		expect(queryByRole("button", { name: /^Show / })).toBeNull();
		expect(getByText("No council matches “geelong”").getAttribute("role")).toBe("status");
	});

	it("selects the council in the shared store, marks the row, and reports the pick", () => {
		const onPick = vi.fn();
		const { getByRole, getAllByRole } = render(
			<CouncilIndex councils={councils} onPick={onPick} />,
		);
		fireEvent.click(getByRole("button", { name: "Councils (4)" }));
		const rows = getAllByRole("button", { name: /^Show / });
		fireEvent.click(rows[2] as HTMLElement);
		// the pick selects exactly one council — the map's blue highlight,
		// the focus camera and this row's state all derive from that value
		expect(useCouncilSelection.getState().selectedLgaId).toBe("lga-3");
		expect(rows[2]?.getAttribute("aria-current")).toBe("true");
		expect(onPick).toHaveBeenCalledWith("lga-3");
		// choosing another council transfers the selection to it
		fireEvent.click(rows[3] as HTMLElement);
		expect(useCouncilSelection.getState().selectedLgaId).toBe("lga-4");
		expect(rows[2]?.getAttribute("aria-current")).toBeNull();
		expect(rows[3]?.getAttribute("aria-current")).toBe("true");
	});
});
