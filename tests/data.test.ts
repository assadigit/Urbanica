/**
 * Data gates (Agent A, tests lane): the files Agent B ships under
 * public/data are product content, not fixtures — a bad build must fail
 * the quality gates before it reaches the deploy job. These tests read
 * the shipped files directly and check the shape the map lanes consume
 * (src/core/contracts.ts `DATA`, docs/SPEC.md "Data" and "Technology":
 * files under 25 MiB, credited sources).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import Pbf from "pbf";
import { VectorTile } from "@mapbox/vector-tile";
import { describe, expect, it } from "vitest";
import { DATA, rentData } from "../src/core/contracts";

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

describe("rent", () => {
	/**
	 * `public/data/rent.json` is Agent B's Fill-phase pipeline (docs/PLAN.md
	 * §4.1); until it ships, the affordability tile falls back to the
	 * hand-written content files, so the gate checks the file only when it
	 * exists. When it does: the §4.1 contract, every key a real suburb, and
	 * the 100 KB budget.
	 */
	it("matches the rentData contract when it exists", () => {
		if (!existsSync(file(DATA.rent))) {
			console.info("rent: public/data/rent.json not shipped yet — skipping the file gate");
			return;
		}
		expect(statSync(file(DATA.rent)).size).toBeLessThan(100 * 1024);
		const result = rentData.safeParse(read(DATA.rent));
		if (!result.success) console.error(result.error.issues);
		expect(result.success).toBe(true);
	});

	it("gives every rent index a plausible value (metro = 100)", () => {
		if (!existsSync(file(DATA.rent))) return;
		const rent = read(DATA.rent) as { suburbs: Record<string, { index?: number }> };
		for (const [id, entry] of Object.entries(rent.suburbs)) {
			if (entry.index === undefined) continue;
			/* Melbourne rows sit between roughly 70 and 160 of the metro mean;
			   anything outside that means a refresh mis-matched a row. */
			expect(entry.index, `${id} rent index`).toBeGreaterThan(40);
			expect(entry.index, `${id} rent index`).toBeLessThan(200);
		}
	});

	it("only lists suburbs the map knows", () => {
		if (!existsSync(file(DATA.rent))) return;
		const known = new Set(
			asCollection(read(DATA.suburbs)).map(
				(f) => (f.properties as Record<string, unknown>).suburbId as string,
			),
		);
		const rent = read(DATA.rent) as { suburbs: Record<string, unknown> };
		const unknown = Object.keys(rent.suburbs).filter((id) => !known.has(id));
		expect(unknown, "rent.json keys that are not suburbs in suburbs.geojson").toEqual([]);
	});
});

describe("street tiles (retired by the detail set — both states asserted, never skipped)", () => {
	/**
	 * Two acceptable states, both asserted in full; neither is a skip (the
	 * central-city-context pattern). The `read()` must stay inside the
	 * tests: a describe-scope read throws ENOENT during collection once
	 * the set retires, failing every other gate in this file.
	 *  - Shipped (until PR #73 retires the set): the CBD street tiles with
	 *    their metadata contract — every tile decodes with the streets
	 *    source layer and a class property.
	 *  - Retired (PR #73: `src/map` reads the published detail set since
	 *    B's #68, so the CBD street set is dead weight): the retirement
	 *    must be clean — the whole `public/data/streets/` tree is gone,
	 *    not half-deleted. Street-detail coverage belongs to the detail
	 *    gates of tests/e2e/detail.e2e.ts (CONTRACTS-DETAIL §1/§7).
	 */
	const streetsDir = file(`${DATA.streets}`);
	const shipped = existsSync(`${streetsDir}/metadata.json`);
	const metadata = () =>
		read(`${DATA.streets}/metadata.json`) as {
			layer: string;
			bounds: number[];
			minzoom: number;
			maxzoom: number;
			tiles: number;
		};

	it("metadata describes the tiles on disk (or the set is fully retired)", () => {
		if (!shipped) {
			expect(
				existsSync(streetsDir),
				"public/data/streets/ is retired with the detail set (PR #73) — no half-deleted tree may ship",
			).toBe(false);
			return;
		}
		const meta = metadata();
		expect(meta.layer).toBe("streets");
		expect(meta.bounds).toHaveLength(4);
		expect(meta.minzoom).toBeLessThanOrEqual(meta.maxzoom);
		let files = 0;
		for (let z = meta.minzoom; z <= meta.maxzoom; z++) {
			for (const x of readdirSync(file(`${DATA.streets}/${z}`)).filter((d) =>
				/^\d+$/.test(d),
			)) {
				files += readdirSync(file(`${DATA.streets}/${z}/${x}`)).filter((f) =>
					f.endsWith(".pbf"),
				).length;
			}
		}
		expect(files).toBe(meta.tiles);
	});

	it("every tile decodes with the streets source layer and class property", () => {
		if (!shipped) return; // the retirement is gated above
		const meta = metadata();
		for (let z = meta.minzoom; z <= meta.maxzoom; z++) {
			for (const x of readdirSync(file(`${DATA.streets}/${z}`)).filter((d) =>
				/^\d+$/.test(d),
			)) {
				for (const y of readdirSync(file(`${DATA.streets}/${z}/${x}`)).filter((f) =>
					f.endsWith(".pbf"),
				)) {
					const tile = new VectorTile(
						new Pbf(readFileSync(file(`${DATA.streets}/${z}/${x}/${y}`))),
					);
					const layer = tile.layers[meta.layer];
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
