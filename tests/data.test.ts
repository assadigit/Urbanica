/**
 * Data gates (Agent A, tests lane): the files Agent B ships under
 * public/data are product content, not fixtures — a bad build must fail
 * the quality gates before it reaches the deploy job. These tests read
 * the shipped files directly and check the shape the map lanes consume
 * (src/core/contracts.ts `DATA`, docs/SPEC.md "Data" and "Technology":
 * files under 25 MiB, credited sources).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import Pbf from "pbf";
import { VectorTile } from "@mapbox/vector-tile";
import { describe, expect, it } from "vitest";
import { DATA } from "../src/core/contracts";

/** DATA paths are site URLs; the shipped files live under public/. */
const file = (url: string) => `public${url}`;

const read = (url: string) => JSON.parse(readFileSync(file(url), "utf8"));

const asCollection = (value: unknown) => {
	expect(value).toMatchObject({ type: "FeatureCollection" });
	const features = (value as { features: unknown[] }).features;
	expect(Array.isArray(features)).toBe(true);
	return features as Record<string, unknown>[];
};

const MIB = 1024 * 1024;

describe("suburbs", () => {
	it("is a FeatureCollection whose features carry the SuburbProps contract", () => {
		const features = asCollection(read(DATA.suburbs));
		expect(features.length).toBeGreaterThan(300); // metro Melbourne
		for (const feature of features) {
			const properties = feature.properties as Record<string, unknown>;
			expect(typeof properties.suburbId).toBe("string");
			expect(typeof properties.name).toBe("string");
			expect(typeof properties.inner).toBe("boolean");
		}
	});

	it("contains the two full-page suburbs and no duplicated ids", () => {
		const features = asCollection(read(DATA.suburbs));
		const ids = features.map(
			(f) => (f.properties as Record<string, unknown>).suburbId,
		);
		expect(new Set(ids).size).toBe(ids.length);
		for (const required of ["melbourne", "carlton"]) {
			expect(ids).toContain(required);
		}
	});

	it("is within the wire size budget", () => {
		expect(statSync(file(DATA.suburbs)).size).toBeLessThan(25 * MIB);
	});
});

describe("water and parks", () => {
	it("are plain FeatureCollections of polygons", () => {
		for (const path of [DATA.water, DATA.parks]) {
			const features = asCollection(read(path));
			expect(features.length).toBeGreaterThan(0);
			for (const feature of features) {
				expect(["Polygon", "MultiPolygon"]).toContain(
					(feature.geometry as { type: string }).type,
				);
			}
			expect(statSync(file(path)).size).toBeLessThan(25 * MIB);
		}
	});
});

describe("street tiles", () => {
	const metadata = read(`${DATA.streets}/metadata.json`) as {
		layer: string;
		bounds: number[];
		minzoom: number;
		maxzoom: number;
		tiles: number;
	};

	it("metadata describes the tiles on disk", () => {
		expect(metadata.layer).toBe("streets");
		expect(metadata.bounds).toHaveLength(4);
		expect(metadata.minzoom).toBeLessThanOrEqual(metadata.maxzoom);
		let files = 0;
		for (let z = metadata.minzoom; z <= metadata.maxzoom; z++) {
			for (const x of readdirSync(file(`${DATA.streets}/${z}`)).filter((d) =>
				/^\d+$/.test(d),
			)) {
				files += readdirSync(file(`${DATA.streets}/${z}/${x}`)).filter((f) =>
					f.endsWith(".pbf"),
				).length;
			}
		}
		expect(files).toBe(metadata.tiles);
	});

	it("every tile decodes with the streets source layer and class property", () => {
		for (let z = metadata.minzoom; z <= metadata.maxzoom; z++) {
			for (const x of readdirSync(file(`${DATA.streets}/${z}`)).filter((d) =>
				/^\d+$/.test(d),
			)) {
				for (const y of readdirSync(file(`${DATA.streets}/${z}/${x}`)).filter((f) =>
					f.endsWith(".pbf"),
				)) {
					const tile = new VectorTile(
						new Pbf(readFileSync(file(`${DATA.streets}/${z}/${x}/${y}`))),
					);
					const layer = tile.layers[metadata.layer];
					expect(layer).toBeDefined();
					expect(layer.length).toBeGreaterThan(0);
					for (let i = 0; i < layer.length; i++) {
						expect(
							typeof layer.feature(i).properties.class,
						).toBe("string");
					}
				}
			}
		}
	});
});
