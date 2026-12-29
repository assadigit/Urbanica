import { describe, expect, it } from "vitest";
import {
	COUNCIL_FADE_FLOOR,
	councilEmphasis,
	localityLabelsAllowed,
	zoomBand,
	ZOOM_BANDS,
} from "./zoomBands";

describe("zoom bands (CONTRACTS §5.3)", () => {
	it("starts from the contract thresholds", () => {
		expect(ZOOM_BANDS).toEqual({ transition: 9.5, locality: 10.5, detail: 13 });
	});

	it.each([
		[7, "overview"],
		[8.4, "overview"],
		[9.49, "overview"],
		[9.5, "transition"],
		[10, "transition"],
		[10.49, "transition"],
		[10.5, "locality"],
		[12.99, "locality"],
		[13, "detail"],
		[16, "detail"],
	])("classifies z%s as %s", (zoom, band) => {
		expect(zoomBand(zoom)).toBe(band);
	});

	it("never allows locality names in the overview band", () => {
		expect(localityLabelsAllowed("overview")).toBe(false);
		expect(localityLabelsAllowed("transition")).toBe(true);
		expect(localityLabelsAllowed("locality")).toBe(true);
	});

	it("fades council names linearly across the transition band, never below the contrast floor", () => {
		expect(councilEmphasis(8)).toBe(1);
		expect(councilEmphasis(9.5)).toBe(1);
		expect(councilEmphasis(10)).toBeCloseTo(0.875, 3);
		expect(councilEmphasis(10.5)).toBeCloseTo(0.75, 5);
		// the floor is the lowest emphasis the navy name keeps ≥ 4.5:1 on
		// every fill (see the comment on COUNCIL_FADE_FLOOR)
		expect(COUNCIL_FADE_FLOOR).toBeGreaterThanOrEqual(0.75);
		expect(COUNCIL_FADE_FLOOR).toBeLessThan(1);
	});
});
