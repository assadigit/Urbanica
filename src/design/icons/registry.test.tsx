// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TILES } from "../../core/contracts";
import { Icon } from "./Icon";
import { registry } from "./registry";

afterEach(cleanup);

describe("icon registry", () => {
	it("registers an outline Tabler component for every content tile", () => {
		for (const tile of TILES) {
			expect(Object.hasOwn(registry, tile)).toBe(true);
		}
	});

	it("renders every registered name as exactly one outline Tabler svg", () => {
		for (const name of Object.keys(registry) as (keyof typeof registry)[]) {
			const { container } = render(<Icon name={name} />);
			const svgs = container.querySelectorAll("svg.tabler-icon");
			expect(svgs).toHaveLength(1);
			expect(svgs[0]?.getAttribute("fill")).toBe("none");
			expect(svgs[0]?.childElementCount).toBeGreaterThan(0);
		}
	});

	it("is small: the interface ships only the icons it uses", () => {
		// Cap raised 16 → 20 for the map-detail round's overlay layer control
		// (CONTRACTS-DETAIL §9): Agent C's seven group icons take the registry
		// to 17, which is still a small bundle (measured +916 B gzip for ten
		// icons in the icon-system round; seven more glyph components stay in
		// the same order). The intent of the cap is a small bundle, not the
		// literal 16. Orchestrator ruling, Session 2 (2026-12-30).
		expect(Object.keys(registry).length).toBeLessThanOrEqual(20);
	});
});
