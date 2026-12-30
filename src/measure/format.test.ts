import { describe, expect, it } from "vitest";
import { haversine, sphericalArea } from "./geodesy";
import {
	formatArea,
	formatCircleLabel,
	formatDistance,
	groupThousands,
} from "./format";

const square: [number, number][] = [
	[144.96, -37.82],
	[144.97, -37.82],
	[144.97, -37.81],
	[144.96, -37.81],
];

describe("groupThousands", () => {
	it("rounds and groups with commas every three digits", () => {
		expect(groupThousands(8450)).toBe("8,450");
		expect(groupThousands(999)).toBe("999");
		expect(groupThousands(0)).toBe("0");
		expect(groupThousands(1000)).toBe("1,000");
		expect(groupThousands(1234567)).toBe("1,234,567");
	});

	it("rounds to the nearest integer first", () => {
		expect(groupThousands(999.4)).toBe("999");
		expect(groupThousands(999.6)).toBe("1,000");
		expect(groupThousands(8450.49)).toBe("8,450");
	});

	it("keeps a minus sign and treats NaN as 0", () => {
		expect(groupThousands(-1234)).toBe("-1,234");
		expect(groupThousands(Number.NaN)).toBe("0");
	});
});

describe("formatDistance (SPEC §4 table)", () => {
	it("under 1,000 m reads as whole metres: 850 m", () => {
		expect(formatDistance(850)).toBe("850 m");
		expect(formatDistance(1)).toBe("1 m");
	});

	it("1 km to under 10 km reads with 2 decimals: 1.24 km", () => {
		expect(formatDistance(1240)).toBe("1.24 km");
		expect(formatDistance(1000)).toBe("1.00 km");
		expect(formatDistance(9994)).toBe("9.99 km");
	});

	it("10 km and over reads with 1 decimal: 12.4 km", () => {
		expect(formatDistance(12400)).toBe("12.4 km");
		expect(formatDistance(10000)).toBe("10.0 km");
		expect(formatDistance(123456)).toBe("123.5 km");
	});

	it("promotes 999.7 m to 1.00 km", () => {
		expect(formatDistance(999.7)).toBe("1.00 km");
		expect(formatDistance(999.4)).toBe("999 m");
	});

	it("promotes 9.996 km to 10.0 km", () => {
		expect(formatDistance(9996)).toBe("10.0 km");
	});

	it("reads 0 m for zero, negative and NaN input", () => {
		expect(formatDistance(0)).toBe("0 m");
		expect(formatDistance(-50)).toBe("0 m");
		expect(formatDistance(Number.NaN)).toBe("0 m");
	});

	it("reads the SPEC §4 test value 1,240.6 m as 1.24 km", () => {
		expect(formatDistance(1240.6)).toBe("1.24 km");
		const measured = haversine([144.9671, -37.8183], [144.9631, -37.8076]);
		expect(formatDistance(measured)).toBe("1.24 km");
	});
});

describe("formatCircleLabel (SPEC §4 table: trim trailing zeros)", () => {
	it("reads 500 m and 1.5 km", () => {
		expect(formatCircleLabel(500)).toBe("500 m");
		expect(formatCircleLabel(1500)).toBe("1.5 km");
	});

	it("reads the spacing choices", () => {
		expect(formatCircleLabel(250)).toBe("250 m");
		expect(formatCircleLabel(1000)).toBe("1 km");
		expect(formatCircleLabel(2000)).toBe("2 km");
		expect(formatCircleLabel(5000)).toBe("5 km");
		expect(formatCircleLabel(10000)).toBe("10 km");
	});

	it("keeps up to two decimals when needed", () => {
		expect(formatCircleLabel(1250)).toBe("1.25 km");
		expect(formatCircleLabel(11250)).toBe("11.25 km");
		expect(formatCircleLabel(1234.567)).toBe("1.23 km");
	});

	it("promotes a value that rounds to 1 km", () => {
		expect(formatCircleLabel(999.9)).toBe("1 km");
		expect(formatCircleLabel(999.4)).toBe("999 m");
	});

	it("reads 0 m for zero, negative and NaN input", () => {
		expect(formatCircleLabel(0)).toBe("0 m");
		expect(formatCircleLabel(-250)).toBe("0 m");
		expect(formatCircleLabel(Number.NaN)).toBe("0 m");
	});
});

describe("formatArea (SPEC §4 table)", () => {
	it("under 10,000 m² reads as whole m²: 8,450 m²", () => {
		expect(formatArea(8450)).toBe("8,450 m²");
		expect(formatArea(9999)).toBe("9,999 m²");
	});

	it("1 ha to under 1 km² reads as hectares with 1 decimal: 97.7 ha", () => {
		expect(formatArea(977000)).toBe("97.7 ha");
		expect(formatArea(10000)).toBe("1.0 ha");
		expect(formatArea(999400)).toBe("99.9 ha");
	});

	it("1 km² and over reads with 2 decimals: 12.40 km²", () => {
		expect(formatArea(12400000)).toBe("12.40 km²");
		expect(formatArea(1000000)).toBe("1.00 km²");
	});

	it("promotes 9,999.7 m² to 1.0 ha", () => {
		expect(formatArea(9999.7)).toBe("1.0 ha");
		expect(formatArea(9999.4)).toBe("9,999 m²");
	});

	it("promotes 99.96 ha to 1.00 km²", () => {
		expect(formatArea(999600)).toBe("1.00 km²");
	});

	it("reads 0 m² for zero, negative and NaN input", () => {
		expect(formatArea(0)).toBe("0 m²");
		expect(formatArea(-1)).toBe("0 m²");
		expect(formatArea(Number.NaN)).toBe("0 m²");
	});

	it("reads the SPEC §4 test square 976,777 m² as 97.7 ha", () => {
		expect(formatArea(976777)).toBe("97.7 ha");
		expect(formatArea(sphericalArea(square))).toBe("97.7 ha");
	});
});
