// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Methodology } from "./Methodology";

afterEach(cleanup);

describe("Methodology", () => {
	it("is a collapsed disclosure titled Data & methodology", () => {
		const { getByRole } = render(<Methodology generatedAt={null} localities={546} covered />);
		expect(getByRole("button", { name: "Data & methodology" }).getAttribute("aria-expanded")).toBe("false");
	});

	it("states the perimeter wording from the spec once the 31 LGAs are present", () => {
		const { container, getByRole } = render(<Methodology generatedAt={null} localities={null} covered />);
		fireEvent.click(getByRole("button", { name: "Data & methodology" }));
		expect(container.textContent).toContain(
			"Coverage perimeter derived from the official boundaries of the 31 metropolitan LGAs",
		);
		expect(container.textContent).toContain("Vicmap Admin LGA boundaries");
	});

	it("never counts the LGAs when the index is not the 31", () => {
		const { container, getByRole } = render(<Methodology generatedAt={null} localities={546} covered={false} />);
		fireEvent.click(getByRole("button", { name: "Data & methodology" }));
		expect(container.textContent).not.toContain("31 metropolitan LGAs");
		expect(container.textContent).toContain("official boundaries of the metropolitan LGAs");
	});

	it("says localities are bounded and that not every neighbourhood has one", () => {
		const { container, getByRole } = render(<Methodology generatedAt={null} localities={546} covered />);
		fireEvent.click(getByRole("button", { name: "Data & methodology" }));
		expect(container.textContent).toContain("546 bounded localities with an official boundary are shown");
		expect(container.textContent).toContain("not every neighbourhood has one");
		expect(container.textContent).toContain("not every neighbourhood has one");
		expect(container.textContent).toContain("official source geometry or an indicative derived extent");
		/* "locality" is the term here; "suburb" is not used in the methodology */
		expect(container.textContent).not.toMatch(/suburb/i);
	});

	it("states where the map-detail data comes from and how often it is rebuilt (map-detail round)", () => {
		const { container, getByRole } = render(<Methodology generatedAt={null} localities={546} covered />);
		fireEvent.click(getByRole("button", { name: "Data & methodology" }));
		expect(container.textContent).toContain("Urbanica's own map tiles, built from OpenStreetMap");
		expect(container.textContent).toContain("Department of Transport and Planning's GTFS Schedule (CC BY 4.0)");
		expect(container.textContent).toContain("about four times a year");
		/* still no "suburb" anywhere in the methodology */
		expect(container.textContent).not.toMatch(/suburb/i);
	});

	it("shows the build date only when metadata.json provided one", () => {
		const dated = render(<Methodology generatedAt="29 December 2026" localities={546} covered />);
		fireEvent.click(dated.getByRole("button", { name: "Data & methodology" }));
		expect(dated.container.textContent).toContain("Boundary data built on 29 December 2026.");
		cleanup();
		const undated = render(<Methodology generatedAt={null} localities={546} covered />);
		fireEvent.click(undated.getByRole("button", { name: "Data & methodology" }));
		expect(undated.container.textContent).not.toMatch(/Boundary data built/);
	});
});
