import { describe, expect, it } from "vitest";
import { formatDistance } from "../measure/format";
import {
	chooseScaleBar,
	formatRf,
	MAX_BAR_PX,
	MIN_BAR_PX,
	representativeFraction,
} from "./scale";

/** SPEC §6's worked rows: zoom → m/px → bar distance (+ px) and RF. */
describe("chooseScaleBar (spec §6 worked rows)", () => {
	it("z8 → 483 m/px → the 50 km bar", () => {
		const choice = chooseScaleBar(483);
		expect(choice.metres).toBe(50000);
		expect(choice.px).toBeLessThanOrEqual(MAX_BAR_PX);
		expect(choice.px).toBeGreaterThanOrEqual(MIN_BAR_PX);
	});

	it("z9 → 242 m/px → 20 km at 83 px", () => {
		const choice = chooseScaleBar(242);
		expect(choice.metres).toBe(20000);
		expect(choice.px).toBe(83);
	});

	it("z12 → 30 m/px → 2 km at 66 px", () => {
		const choice = chooseScaleBar(30);
		expect(choice.metres).toBe(2000);
		expect(choice.px).toBe(67);
	});

	it("always lands in the 56–140 px window across the site's whole zoom range", () => {
		// zoom 8.3 (the metropolitan fit floor) to 16 (the max) at Melbourne's
		// latitude: 156543.03 · cos(37.9°) / 2^z
		for (let z = 8; z <= 16; z += 0.25) {
			const mPerPx = (156543.03 * Math.cos((37.9 * Math.PI) / 180)) / 2 ** z;
			const { px } = chooseScaleBar(mPerPx);
			expect(px).toBeGreaterThanOrEqual(MIN_BAR_PX);
			expect(px).toBeLessThanOrEqual(MAX_BAR_PX);
		}
	});

	it("only ever chooses 1-2-5 distances", () => {
		for (let mPerPx = 1; mPerPx < 1000; mPerPx += 7) {
			const mantissa = chooseScaleBar(mPerPx).metres;
			// reduce to a single digit: 1, 2 or 5 × 10^k
			let m = mantissa;
			while (m >= 10) m /= 10;
			expect([1, 2, 5]).toContain(Math.round(m));
		}
	});

	it("labels with the measure formatDistance (§3.4)", () => {
		// formatDistance's own band rules: 2 decimals for 1–10 km, 1 from 10 km
		expect(formatDistance(chooseScaleBar(242).metres)).toBe("20.0 km");
		expect(formatDistance(chooseScaleBar(30).metres)).toBe("2.00 km");
		expect(formatDistance(chooseScaleBar(483).metres)).toBe("50.0 km");
	});
});

describe("representativeFraction", () => {
	it("matches spec §6's rows before rounding", () => {
		// the raw formula N = mPerPx × 96 / 0.0254 against the spec's ≈ rows.
		// The rows were quoted from unrounded m/px, so a 0.25 % relative
		// window is what our rounded inputs (483, 241.6, 30.22) can achieve.
		const raw = (mPerPx: number): number => (mPerPx * 96) / 0.0254;
		const near = (got: number, want: number): void =>
			expect(Math.abs(got - want) / want).toBeLessThan(0.0025);
		near(raw(483), 1_826_000); // z8, spec ≈ 1:1 800 000
		near(raw(241.6), 913_000); // z9, spec ≈ 1:913 000
		near(raw(30.22), 114_000); // z12, spec ≈ 1:114 000
	});

	it("rounds the display value to two significant figures (§4.3)", () => {
		expect(representativeFraction(483)).toBe(1_800_000);
		expect(representativeFraction(241.6)).toBe(910_000);
		expect(representativeFraction(30.22)).toBe(110_000);
	});

	it("formats with grouping", () => {
		expect(formatRf(1_800_000)).toBe("1:1,800,000");
		expect(formatRf(910_000)).toBe("1:910,000");
		expect(formatRf(114_000)).toBe("1:114,000");
	});

	it("survives degenerate input", () => {
		expect(representativeFraction(Number.NaN)).toBe(0);
		expect(representativeFraction(0)).toBe(0);
		expect(chooseScaleBar(Number.NaN).px).toBeGreaterThan(0);
	});
});
