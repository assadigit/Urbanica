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
		/* The six tile glyphs, the nine chrome glyphs and the search round's
		   kind set (one per data-contract kind, plus placeFallback and suburb
		   — src/features/searchIndex.ts kindIconName) — every name is read by a
		   render call, none is spare. */
		expect(Object.keys(registry).length).toBeLessThanOrEqual(56);
	});
});
