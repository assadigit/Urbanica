import { describe, expect, it } from "vitest";
import {
	FIXTURE_NOTE,
	fixtureCentralCity,
	fixtureCentralPrecincts,
	fixtureLgas,
	fixtureMetroBoundary,
	fixtureMetroBoundaryMulti,
	fixtureRegionalContext,
	fixtureStrategicCentres,
	traceGridOutline,
} from "./fixtures";

const noted = (c: { features: { properties?: Record<string, unknown> }[] }) => {
	for (const f of c.features) expect(f.properties?.note).toBe(FIXTURE_NOTE);
};

describe("synthetic fixtures (CONTRACTS §8)", () => {
	it("carry the fixture note on every feature", () => {
		for (const c of [fixtureLgas, fixtureMetroBoundary, fixtureRegionalContext, fixtureCentralCity, fixtureStrategicCentres, fixtureCentralPrecincts]) noted(c);
	});

	it("has 31 unique councils and a single derived perimeter of 31", () => {
		expect(fixtureLgas.features).toHaveLength(31);
		expect(new Set(fixtureLgas.features.map((f) => f.properties.lgaId)).size).toBe(31);
		expect(fixtureMetroBoundary.features).toHaveLength(1);
		expect(fixtureMetroBoundary.features[0].properties.lgaCount).toBe(31);
	});

	it("traces a closed outline that is not the bbox", () => {
		const ring = fixtureMetroBoundary.features[0].geometry.coordinates[0];
		expect(ring[0]).toEqual(ring.at(-1));
		// corners removed from the grid are absent from the ring
		expect(ring).not.toContainEqual([144.52, -38.26]);
		expect(traceGridOutline(new Set(["0,0"]), [0, 1], [0, 1])).toEqual([
			[0, 1], [1, 1], [1, 0], [0, 0], [0, 1],
		]);
		expect(fixtureMetroBoundaryMulti.features[0].geometry.type).toBe("MultiPolygon");
	});

	it("has existing and future centres and a named central city", () => {
		const statuses = fixtureStrategicCentres.features.map((f) => f.properties.status);
		expect(statuses.filter((s) => s === "future")).toHaveLength(2);
		expect(statuses.filter((s) => s === "existing")).toHaveLength(9);
		expect(fixtureCentralCity.features[0].properties.geometryStatus).toBe("official_source");
		expect(fixtureCentralPrecincts.features.map((f) => f.geometry.type)).toEqual(["Polygon", "Polygon", "Polygon", "Point"]);
	});
});
