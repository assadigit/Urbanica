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
		/* The round's set (CONTRACTS-DETAIL §11): the transit-lines line, the
		   OpenStreetMap line, then the GTFS licence line as its own paragraph */
		const list = paragraphs(container);
		expect(list).toHaveLength(12);
		expect(list[4]).toBe(en["credits.transit"]);
		expect(list[5]).toBe(en["credits.osm"]);
		expect(list[6]).toBe(en["credits.gtfs"]);
		expect(list[6]).toContain("Train, tram and bus lines");
		expect(list[6]).toContain("Department of Transport and Planning, Victoria (CC BY 4.0)");
		/* the OpenStreetMap line covers the map-detail layers of §1 — the
		   coverage list matches the map's live attribution segment verbatim
		   (REQUEST C-6, closed in Session 4) */
		expect(list[5]).toContain("roads, railway lines, tram tracks, stops, rivers, small parks, landmarks and affordable shopping");
		/* main's SEIFA round appended the socio-economic profile paragraph (ABS, CC BY 4.0) */
		expect(list[8]).toBe(en["credits.seifa"]);
		expect(list[8]).toContain("Australian Bureau of Statistics");
		/* and the land-use character paragraph (Vicmap Planning, CC BY 4.0) */
		expect(list[9]).toBe(en["credits.landUse"]);
		expect(list[9]).toContain("Vicmap Planning");
		/* and the walkability paragraph (Urbanica's index, open data) */
		expect(list[10]).toBe(en["credits.walkability"]);
		expect(list[10]).toContain("Urbanica Walkability 2026");
		/* and the landmarks paragraph (positions from OpenStreetMap, ODbL) */
		expect(list[11]).toBe(en["credits.landmarks"]);
		expect(list[11]).toContain("OpenStreetMap contributors");
	});

	it("compact form is the contract's one-line summary, naming all three sources", () => {
		const { container } = render(<Credits compact />);
		const list = paragraphs(container);
		expect(list).toHaveLength(1);
		expect(list[0]).toBe(en["credits.summary"]);
		expect(list[0]).toBe(
			"Vicmap (CC BY 4.0) · Train, tram and bus lines: DTP GTFS (CC BY 4.0) · © OpenStreetMap contributors (ODbL)",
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
		/* SEIFA, land-use, walkability and landmarks paragraphs appended by their rounds make twelve */
		expect(paragraphs(container)).toHaveLength(12);
	});
});
