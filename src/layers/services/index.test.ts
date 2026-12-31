/**
 * Unit tests for the everyday-services layers (Round 4, the REQUEST-1
 * port — owner ruling, 31 December 2026): the class derivation from
 * services.json's kind field, the thresholds inside the filters, the two
 * layer ids in their order, and the collection builder.
 */
import { describe, expect, it } from "vitest";
import type { ServicesIndex } from "../../core/contracts";
import { theme } from "../../map/theme";
import {
	SERVICES_LOAD_ZOOM,
	SERVICES_ZOOMS,
	serviceClass,
	servicesDotLayer,
	servicesLabelLayer,
	servicesLayers,
	servicesSourceId,
	toServicesCollection,
} from "./index";

/** A place of the index's shape. */
const place = (overrides: Partial<ServicesIndex["places"][number]> = {}) => ({
	category: "medical centre",
	chain: null,
	name: "Fixture Clinic",
	kind: "medical_centre",
	lng: 144.95,
	lat: -37.81,
	suburb: "MELBOURNE",
	pinned: false,
	...overrides,
});

const index = (places: ServicesIndex["places"]): ServicesIndex => ({
	generated: "2026-12-31T15:09:23.676Z",
	categories: ["medical centre"],
	places,
});

describe("serviceClass (the REQUEST-1 port's five kinds)", () => {
	it("maps every index kind to its class", () => {
		expect(serviceClass(place({ kind: "medical_centre" }))).toBe("medicalCentre");
		expect(serviceClass(place({ kind: "bank" }))).toBe("bank");
		expect(serviceClass(place({ kind: "community_centre" }))).toBe("communityCentre");
		expect(serviceClass(place({ kind: "budget_gym" }))).toBe("budgetGym");
		expect(serviceClass(place({ kind: "aquatic_centre" }))).toBe("aquaticCentre");
	});

	it("every class draws at the fruit-veg thresholds (dot 15.0, label 15.6)", () => {
		for (const cls of Object.keys(SERVICES_ZOOMS) as (keyof typeof SERVICES_ZOOMS)[])
			expect(SERVICES_ZOOMS[cls]).toEqual({ dot: 15, label: 15.6 });
		expect(SERVICES_LOAD_ZOOM).toBe(15);
	});
});

describe("the collection", () => {
	it("carries the class per point, one point per place", () => {
		const collection = toServicesCollection(
			index([
				place(),
				place({ name: "Fixture Bank", kind: "bank", category: "bank" }),
				place({ name: "Fixture Pool", kind: "aquatic_centre", category: "aquatic centre" }),
			]),
		);
		expect(collection.features).toHaveLength(3);
		expect(collection.features[0].properties).toMatchObject({
			name: "Fixture Clinic",
			kind: "medical_centre",
			class: "medicalCentre",
		});
		expect(collection.features[1].properties).toMatchObject({ class: "bank" });
		expect(collection.features[2].properties).toMatchObject({ class: "aquaticCentre" });
	});
});

describe("the layers (contract §4/§7)", () => {
	it("the two ids in order, both on the services source", () => {
		expect(servicesLayers.map((l) => l.id)).toEqual([
			"detail-services-dot",
			"detail-services-label",
		]);
		for (const layer of servicesLayers)
			expect((layer as { source?: string }).source, layer.id).toBe(servicesSourceId);
	});

	it("the dot layer colours by class, from zoom 15.0 (a below-threshold absence is unit-checked here: queryRenderedFeatures does not filter by minzoom)", () => {
		if (servicesDotLayer.type !== "circle") throw new Error("not a circle");
		expect(servicesDotLayer.minzoom).toBe(15);
		const colour = JSON.stringify(servicesDotLayer.paint?.["circle-color"]);
		for (const token of [
			theme.detailServiceMedical,
			theme.detailServiceBank,
			theme.detailServiceCommunity,
			theme.detailServiceGym,
			theme.detailServiceAquatic,
		])
			expect(colour).toContain(token);
	});

	it("the label layer names every place from zoom 15.6", () => {
		if (servicesLabelLayer.type !== "symbol") throw new Error("not a symbol");
		expect(servicesLabelLayer.minzoom).toBe(15.6);
		expect(servicesLabelLayer.layout?.["text-field"]).toEqual(["get", "name"]);
		expect(servicesLabelLayer.paint?.["text-color"]).toBe(theme.detailServiceLabel);
	});
});
