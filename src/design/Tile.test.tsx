// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TILES } from "../core/contracts";
import { tileLabels } from "../i18n";
import { Tile } from "./Tile";

afterEach(cleanup);

describe("Tile", () => {
	it("shows a decorative icon before the caption without changing the caption text", () => {
		const { container } = render(<Tile label="Transport" value="Trams on Lygon Street" icon="transport" />);
		const label = container.querySelector(".u-tile-label");
		expect(label).not.toBeNull();
		expect(label?.classList.contains("u-tile-label-icon")).toBe(true);
		const icons = label?.querySelectorAll("svg.u-icon[aria-hidden='true']");
		expect(icons).toHaveLength(1);
		expect(icons?.[0]?.classList.contains("u-icon-sm")).toBe(true);
		expect(label?.textContent).toBe("Transport");
	});

	it("renders without an icon when none is given", () => {
		const { container } = render(<Tile label="Transport" value="Trams" />);
		expect(container.querySelector("svg")).toBeNull();
		expect(container.querySelector(".u-tile-label-icon")).toBeNull();
		expect(container.querySelector(".u-tile-label")?.textContent).toBe("Transport");
	});

	it("gives every one of the six content tiles its icon and caption", () => {
		for (const tile of TILES) {
			const { container } = render(<Tile label={tileLabels[tile]} value="x" icon={tile} />);
			expect(container.querySelectorAll(".u-tile-label svg[aria-hidden='true']")).toHaveLength(1);
			expect(container.querySelector(".u-tile-label")?.textContent).toBe(tileLabels[tile]);
		}
	});
});
