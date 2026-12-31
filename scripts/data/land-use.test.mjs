// Land-use build tests: the fetch scope and the pure share/label
// rules of scripts/data/build-land-use.mjs. The data file itself is
// gated in src/features/landUse.test.tsx.
import { describe, expect, it } from "vitest";
import {
	EXTRA_LGA_CODES,
	labelForShares,
	roundShares,
	zoneCategory,
} from "./build-land-use.mjs";

describe("land-use fetch scope", () => {
	it("covers every published suburb polygon part, not only the 31 councils", () => {
		// 998: Port of Melbourne scheme (port land in Melbourne/Hobsons
		// Bay localities). 339: Macedon Ranges — Gisborne's published
		// polygon is only its 0.02% boundary-discrepancy part, lying in
		// Macedon Ranges zoned RCZ3; without 339 it fetched no zone at
		// all and read "Mostly other" 100%.
		expect(EXTRA_LGA_CODES).toContain("998");
		expect(EXTRA_LGA_CODES).toContain("339");
	});

	it("maps Gisborne's RCZ3 to rural", () => {
		expect(zoneCategory("RCZ3")).toBe("rural");
		expect(zoneCategory("GRZ1")).toBe("residential");
		expect(zoneCategory("MUZ")).toBe("mixed");
	});
});

describe("land-use shares and labels", () => {
	it("rounds shares to tenths summing to exactly 100", () => {
		const shares = roundShares({ residential: 1, commercial: 1, green: 1 });
		expect(Object.values(shares).reduce((sum, v) => sum + v, 0)).toBeCloseTo(100, 5);
		expect(roundShares({})).toBeNull();
	});

	it("labels a wholly rural suburb Mostly rural, never Mostly other", () => {
		const shares = roundShares({ rural: 10_682 });
		expect(shares.rural).toBe(100);
		expect(labelForShares(shares).label).toBe("Mostly rural");
	});
});
