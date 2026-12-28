import { describe, expect, it } from "vitest";
import { fixtureStrategicCentres } from "../../map/fixtures";
import { centralCityFromCentres, toCentralCityShapes } from "./index";
import { fixtureCentralCity, fixtureCentralCityDerived } from "../../map/fixtures";

describe("central-city callout anchors", () => {
	it("uses the published outline as a polygon anchor with its own name and status", () => {
		const [shape] = toCentralCityShapes(fixtureCentralCity);
		expect(shape.kind).toBe("polygon");
		expect(shape.name).toBe("Fixture Central City Core");
		expect(shape.geometryStatus).toBe("official_source");
		expect(shape.box).not.toBeNull();
		expect(toCentralCityShapes(fixtureCentralCityDerived)[0].geometryStatus).toBe("indicative_derived");
	});

	it("falls back to the central_city centre as a point anchor when no outline exists", () => {
		const [shape] = centralCityFromCentres(fixtureStrategicCentres);
		expect(shape).toMatchObject({
			kind: "point",
			name: "Fixture Centre A",
			geometryStatus: "official_source",
			box: null,
		});
		expect(shape.anchor?.[0]).toBeCloseTo(144.945);
		expect(shape.anchor?.[1]).toBeCloseTo(-37.87);
		expect(centralCityFromCentres(null)).toEqual([]);
		// a file without a central_city place type yields no callout
		expect(
			centralCityFromCentres({
				type: "FeatureCollection",
				features: fixtureStrategicCentres.features.filter(
					(f) => f.properties.placeType !== "central_city",
				),
			}),
		).toEqual([]);
	});
});
