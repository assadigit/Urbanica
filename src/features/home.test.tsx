// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useSelection } from "../core/store";
import Home from "./Home";

beforeEach(() => {
	useSelection.setState({ hoveredId: null, selectedId: null });
});

afterEach(() => {
	cleanup();
	useSelection.setState({ hoveredId: null, selectedId: null });
});

describe("Home", () => {
	it("renders the header, search, preview panel and bottom sheet", async () => {
		const { container } = render(
			<MemoryRouter>
				<Home />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.textContent).toContain("Urbanica");
		});
		expect(container.querySelector('[data-testid="search-box"]')).not.toBeNull();
		expect(container.querySelector('[data-testid="preview-panel"]')).not.toBeNull();
		expect(container.querySelector('[data-testid="bottom-sheet"]')).not.toBeNull();
		expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
	});

	it("clears the locked selection when Escape is pressed (SPEC: Escape clears)", async () => {
		useSelection.setState({ selectedId: "carlton" });
		const { container } = render(
			<MemoryRouter>
				<Home />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
		});
		fireEvent.keyDown(window, { key: "Escape" });
		expect(useSelection.getState().selectedId).toBeNull();
	});
});
