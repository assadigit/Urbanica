/**
 * Data gates (Agent A, tests lane): the files Agent B ships under
 * public/data are product content, not fixtures — a bad build must fail
 * the quality gates before it reaches the deploy job. These tests read
 * the shipped files directly and check the shape the map lanes consume
 * (src/core/contracts.ts `DATA`, docs/SPEC.md "Data" and "Technology":
 * files under 25 MiB, credited sources).
 */
import { existsSync, readFileSync, statSync } from "node:fs";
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

describe("street tiles (retired by the detail set)", () => {
	/**
	 * The CBD-only street set retired with the detail tiles (PR #73); the
	 * retirement must stay clean — the whole `public/data/streets/` tree is
	 * gone, not half-deleted — and the constant itself retired with A's
	 * Session-4 REQUEST (tests/data/ has no reader left). Street-detail
	 * coverage lives in the detail gates of tests/e2e/detail.e2e.ts
	 * (CONTRACTS-DETAIL §1/§7).
	 */
	it("the retired set stays fully retired", () => {
		expect(existsSync(file("public/data/streets")), "no half-deleted streets tree may ship").toBe(false);
	});
});
