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
		/* The six tile glyphs, the nine chrome glyphs, the search round's
		   kind set (one per data-contract kind, plus placeFallback and
		   suburb — src/features/searchIndex.ts kindIconName) and the
		   map-detail round's six overlay layer-control glyphs
		   (CONTRACTS-DETAIL §9; `bus` reuses `transport`) — every name is
		   read by a render call, none is spare. Cap raised 45 → 48 in the
		   round's release merge (46 keys at the merge); the intent of the
		   cap is a small bundle, not a literal (the same ruling that raised
		   it 16 → 20 in the map-detail round). Cap raised 48 → 59 in
		   REQUEST 2 (31 December 2026): the eleven Round 4 search kinds
		   (cheap eats … government service) each name a glyph, two of them
		   reusing glyphs already in the bundle. */
		expect(Object.keys(registry).length).toBeLessThanOrEqual(59);
	});
});
