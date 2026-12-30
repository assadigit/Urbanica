import { describe, expect, it } from "vitest";
import { type MeasureStringKey, measureStrings, tm } from "./strings";

const expectedKeys: MeasureStringKey[] = [
	"measure.toolbar",
	"measure.distance",
	"measure.area",
	"measure.circles",
	"measure.clearAll",
	"measure.turnOff",
	"measure.done",
	"measure.undo",
	"measure.addCircle",
	"measure.removeCircle",
	"measure.spacing",
	"measure.spaceHint",
	"measure.helpDistance",
	"measure.helpArea",
	"measure.helpCircles",
	"measure.noPoints",
	"measure.onePoint",
	"measure.pointCount",
	"measure.total",
	"measure.areaResult",
	"measure.perimeter",
	"measure.selfCrossing",
	/* the bearing pill (the toolkit round's §4.1) */
	"measure.segment",
	"measure.bearing",
	"measure.circleCount",
	"measure.oneCircle",
	"measure.radii",
	"measure.noCentre",
	"measure.centredOn",
	"measure.announcePointAdded",
	"measure.announcePointMoved",
	"measure.announceFinished",
	"measure.announceCentrePlaced",
	"measure.announceCentreMoved",
	"measure.announceCircles",
	"measure.announceUndo",
	"measure.announceOff",
	"measure.announceCleared",
	"measure.distanceResult",
	"measure.areaAnnounce",
];

describe("measureStrings", () => {
	it("resolves every key to a non-empty string", () => {
		for (const key of Object.keys(measureStrings) as MeasureStringKey[]) {
			expect(measureStrings[key].trim().length).toBeGreaterThan(0);
			expect(tm(key)).toBe(measureStrings[key]);
		}
	});

	it("has exactly the keys other measure code depends on", () => {
		expect(Object.keys(measureStrings).sort()).toEqual(
			[...expectedKeys].sort(),
		);
	});

	it("uses the agreed texts", () => {
		expect(measureStrings["measure.toolbar"]).toBe("Measuring tools");
		expect(measureStrings["measure.onePoint"]).toBe("1 point");
		expect(measureStrings["measure.pointCount"]).toBe("{count} points");
		expect(measureStrings["measure.circleCount"]).toBe("{count} circles");
		expect(measureStrings["measure.selfCrossing"]).toBe("Shape crosses itself");
	});
});

describe("t", () => {
	it("returns the text as is when there are no values", () => {
		expect(tm("measure.done")).toBe("Done");
		expect(tm("measure.done", {})).toBe("Done");
	});

	it("fills placeholders", () => {
		expect(tm("measure.total", { distance: "1.24 km" })).toBe("Total 1.24 km");
		expect(tm("measure.centredOn", { name: "Carlton" })).toBe(
			"Centred on the middle of Carlton",
		);
		expect(tm("measure.pointCount", { count: 2 })).toBe("2 points");
		expect(tm("measure.circleCount", { count: 3 })).toBe("3 circles");
		expect(tm("measure.radii", { radii: "1 km, 2 km, 3 km" })).toBe(
			"Radii: 1 km, 2 km, 3 km",
		);
	});

	it("fills every placeholder and ignores unused values", () => {
		expect(
			tm("measure.areaAnnounce", {
				area: "97.7 ha",
				perimeter: "3.98 km",
				name: "Carlton",
			}),
		).toBe("Area 97.7 ha, perimeter 3.98 km");
	});

	it("composes announcements from a result string", () => {
		const result = tm("measure.distanceResult", { distance: "1.24 km" });
		expect(result).toBe("1.24 km");
		expect(tm("measure.announcePointAdded", { result })).toBe(
			"Point added. 1.24 km",
		);
		expect(tm("measure.announceFinished", { result })).toBe(
			"Finished. 1.24 km",
		);
		expect(tm("measure.announceCircles", { result })).toBe("1.24 km");
	});

	it("leaves unknown placeholders untouched", () => {
		expect(tm("measure.total")).toBe("Total {distance}");
		expect(tm("measure.total", { other: "x" })).toBe("Total {distance}");
		expect(tm("measure.pointCount", { name: "Carlton" })).toBe("{count} points");
	});

	it("only accepts known keys", () => {
		// @ts-expect-error there is no such key, so t() must refuse it
		expect(tm("measure.nonexistent")).toBeUndefined();
	});
});
