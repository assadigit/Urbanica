// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { en } from "../i18n/en";
import { Credits } from "./Credits";

/**
 * Credits wording is fixed by orchestrator/CONTRACTS-DETAIL.md §11: the
 * compact summary and the full list both name OpenStreetMap contributors
 * and the Department of Transport and Planning, with their licences.
 */

const paragraphs = (container: HTMLElement) => [...container.querySelectorAll(".u-credits p")].map((p) => p.textContent);

afterEach(cleanup);

describe("Credits (CONTRACTS-DETAIL §11)", () => {
	it("full list names every source and licence the contract requires", () => {
		const { container } = render(<Credits />);
		const text = container.textContent ?? "";
		for (const phrase of ["Department of Transport and Planning", "CC BY 4.0", "OpenStreetMap contributors", "ODbL"]) {
			expect(text, phrase).toContain(phrase);
		}
		/* the GTFS line is its own paragraph, after the OpenStreetMap line; the
		   curated-places line (Round 4) follows it, and the socio-economic
		   line (main) closes the list */
		const list = paragraphs(container);
		expect(list).toHaveLength(9);
		expect(list[4]).toBe(en["credits.osm"]);
		expect(list[5]).toBe(en["credits.gtfs"]);
		expect(list[5]).toContain("Train, tram and bus lines");
		expect(list[5]).toContain("Department of Transport and Planning, Victoria (CC BY 4.0)");
		expect(list[6]).toBe(en["credits.curated"]);
		expect(list[6]).toContain("each place records its source");
		expect(list[8]).toBe(en["credits.seifa"]);
		/* the OpenStreetMap line covers the map-detail layers of §2 */
		expect(list[4]).toContain("Map detail, public-transport stop locations and affordable shopping");
	});

	it("compact form is the contract's one-line summary, naming all three sources", () => {
		const { container } = render(<Credits compact />);
		const list = paragraphs(container);
		expect(list).toHaveLength(1);
		expect(list[0]).toBe(en["credits.summary"]);
		expect(list[0]).toBe(
			"Vicmap (CC BY 4.0) · © OpenStreetMap contributors (ODbL) · GTFS: Department of Transport and Planning (CC BY 4.0)",
		);
		expect(container.querySelector(".u-credit-line")?.textContent).toBe(en["credits.summary"]);
	});

	it("is collapsed behind an information disclosure until opened", () => {
		const { container, getByRole } = render(<Credits titled />);
		const toggle = getByRole("button", { name: "Data sources & credits" });
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(container.querySelector("[hidden]")).not.toBeNull();
		fireEvent.click(toggle);
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		expect(paragraphs(container)).toHaveLength(9);
	});
});
