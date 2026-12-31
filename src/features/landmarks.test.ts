import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { CURATED_LANDMARK_NAMES } from "../layers/detail";
import {
	__resetLandmarksForTests,
	iconHeightForZoom,
	landmarkMatchTier,
	landmarksFile,
	loadLandmarks,
	normaliseName,
	useLandmarks,
	visibleAtZoom,
	type Landmark,
} from "./landmarks";

// vitest runs this file in node; @types/node is not installed, so the
// module's shape is declared here (the data.test.ts pattern)
// @ts-expect-error — no type definitions for "node:fs" in this project
import { existsSync, readFileSync } from "node:fs";

/** The real curated file, exactly as the map loads it. */
const raw = JSON.parse(readFileSync("public/data/landmarks.json", "utf8")) as unknown;
const parsed = landmarksFile.parse(raw);
const metro = parsed.landmarks.filter((landmark) => landmark.scope === "metropolitan");
const regional = parsed.landmarks.filter((landmark) => landmark.scope === "regional");

describe("landmarks.json (the curated file)", () => {
	it("validates against the contract: 18 metropolitan + 2 regional", () => {
		expect(parsed.landmarks).toHaveLength(20);
		expect(metro).toHaveLength(18);
		expect(regional.map((landmark) => landmark.id).sort()).toEqual([
			"great-ocean-road-and-twelve-apostles",
			"yarra-valley",
		]);
	});

	it("tiers: none at the overview, 11 from zoom 12.5, 18 from 13.5", () => {
		const atZoom = (zoom: number) => metro.filter((landmark) => visibleAtZoom(landmark, zoom));
		/* owner correction 2026-12-31: the opening metropolitan view
		   (and the whole overview + transition bands) shows NO landmark */
		expect(atZoom(8.4)).toHaveLength(0);
		expect(atZoom(9.5)).toHaveLength(0);
		expect(atZoom(10.5)).toHaveLength(0);
		expect(atZoom(12.4)).toHaveLength(0);
		expect(atZoom(12.5)).toHaveLength(11);
		expect(atZoom(13.4)).toHaveLength(11);
		expect(atZoom(13.5)).toHaveLength(18);
		expect(atZoom(16)).toHaveLength(18);
		/* the regional records never show, at any zoom */
		for (const landmark of regional) expect(visibleAtZoom(landmark, 16)).toBe(false);
	});

	it("has unique ids, unique short labels and no alias shared by two landmarks", () => {
		expect(new Set(parsed.landmarks.map((landmark) => landmark.id)).size).toBe(20);
		expect(new Set(metro.map((landmark) => landmark.shortLabel)).size).toBe(18);
		const aliases = metro.flatMap((landmark) => landmark.aliases.map(normaliseName));
		expect(new Set(aliases).size).toBe(aliases.length);
	});

	it("every metropolitan suburbId is a real suburb on the map", () => {
		const suburbIds = new Set(
			(JSON.parse(readFileSync("public/data/suburbs.geojson", "utf8")) as {
				features: { properties: { suburbId: string } }[];
			}).features.map((feature) => feature.properties.suburbId),
		);
		for (const landmark of metro) {
			expect(landmark.suburbId, landmark.id).not.toBeNull();
			expect(suburbIds.has(landmark.suburbId as string), `${landmark.id} → ${landmark.suburbId}`).toBe(true);
			expect(landmark.suburbName, landmark.id).toBeTruthy();
			expect(landmark.postcode, landmark.id).toMatch(/^\d{4}$/);
			expect(landmark.paragraph, landmark.id).toBeTruthy();
			expect(landmark.paragraphSource, landmark.id).toMatch(/^https:\/\//);
		}
	});

	it("every illustration file ships beside the data", () => {
		for (const landmark of parsed.landmarks)
			expect(existsSync(`public${landmark.image}`), landmark.image).toBe(true);
	});

	it("the detail-tile exclusion list covers every metropolitan landmark", () => {
		/* src/layers/detail filters these OSM names out of the landmark
		   dot/label layers so street zoom never double-labels a curated
		   illustration; each landmark's base name must be in the list. */
		const excluded = new Set(CURATED_LANDMARK_NAMES.map(normaliseName));
		for (const landmark of metro) {
			const base = landmark.name.replace(/\s*\([^)]+\)\s*/, " ").trim();
			expect(excluded.has(normaliseName(base)), `${landmark.id} (${base})`).toBe(true);
		}
	});

	it("rejects a malformed file (fail-closed, never a fabricated landmark)", () => {
		expect(landmarksFile.safeParse({ v: 1, landmarks: [] }).success).toBe(false);
		const broken = structuredClone(raw) as { landmarks: Record<string, unknown>[] };
		broken.landmarks[0].paragraph = null; // a metropolitan landmark without its paragraph
		expect(landmarksFile.safeParse(broken).success).toBe(false);
		const duplicated = structuredClone(raw) as { landmarks: Record<string, unknown>[] };
		duplicated.landmarks[1].id = duplicated.landmarks[0].id;
		expect(landmarksFile.safeParse(duplicated).success).toBe(false);
	});
});

describe("landmark helpers", () => {
	const byId = (id: string): Landmark => {
		const landmark = metro.find((entry) => entry.id === id);
		if (!landmark) throw new Error(`no landmark ${id}`);
		return landmark;
	};

	it("matches the short names people type in the starts tier", () => {
		expect(landmarkMatchTier(byId("melbourne-cricket-ground"), "mcg")).toBe("starts");
		expect(landmarkMatchTier(byId("federation-square"), "fed square")).toBe("starts");
		expect(landmarkMatchTier(byId("queen-victoria-market"), "qvm")).toBe("starts");
		expect(landmarkMatchTier(byId("melbourne-skydeck"), "eureka")).toBe("starts");
		expect(landmarkMatchTier(byId("melbourne-skydeck"), "skydeck")).toBe("starts");
		expect(landmarkMatchTier(byId("ngv-international"), "ngv")).toBe("starts");
		expect(landmarkMatchTier(byId("melbourne-cricket-ground"), "cricket")).toBe("contains");
		expect(landmarkMatchTier(byId("melbourne-museum"), "carlton")).toBeNull();
	});

	it("illustrations grow from about 32 px at first appearance towards street zoom", () => {
		/* about 50% smaller than the first shipped size (owner, 2026-12-31) */
		expect(iconHeightForZoom(12.5)).toBe(32);
		expect(iconHeightForZoom(13.5)).toBeGreaterThan(iconHeightForZoom(12.5));
		expect(iconHeightForZoom(15.5)).toBe(40);
		expect(iconHeightForZoom(16)).toBe(41);
	});
});

describe("loadLandmarks", () => {
	beforeEach(() => {
		__resetDataLoaderForTests();
		__resetLandmarksForTests();
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		__resetLandmarksForTests();
	});

	it("loads the metropolitan landmarks once, priority order, regional dropped", async () => {
		const fetchMock = vi.fn(async () => new Response(JSON.stringify(raw), { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);
		const loaded = await loadLandmarks();
		expect(loaded).toHaveLength(18);
		expect(loaded[0].id).toBe("flinders-street-station");
		expect(loaded.every((landmark) => landmark.scope === "metropolitan")).toBe(true);
		expect(useLandmarks.getState().landmarks).toEqual(loaded);
		await loadLandmarks();
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("resolves to no landmarks when the file is missing or malformed", async () => {
		vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 404 })));
		expect(await loadLandmarks()).toEqual([]);
		expect(useLandmarks.getState().landmarks).toEqual([]);
		__resetDataLoaderForTests();
		__resetLandmarksForTests();
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(JSON.stringify({ v: 1, landmarks: "no" }), { status: 200 })),
		);
		expect(await loadLandmarks()).toEqual([]);
	});
});
