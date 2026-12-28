// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import {
	__resetScopeDataForTests,
	EMPTY_SCOPE,
	afterOpening,
	filterCouncils,
	flyToCentre,
	flyToLga,
	formatUtcDate,
	loadBuildMetadata,
	loadCentralCityContext,
	loadCouncilIndex,
	loadKeyCentres,
	loadScopeData,
	METRO_LGA_COUNT,
	SCOPE_LOAD_GRACE_MS,
	useScopeData,
} from "./scope";

/* The canonical council list lives once, in config/city.json
   (CONTRACTS §2); this fixture derives from it instead of keeping a copy.
   The geometry below is a placeholder — the loaders never read it. */
const cityText = (
	import.meta.glob("/config/city.json", { eager: true, query: "?raw", import: "default" }) as Record<
		string,
		string
	>
)["/config/city.json"];
const sourceNames: string[] = JSON.parse(cityText).metro.lgaNames;

/** CONTRACTS §3.2 display-name rule: each whitespace-separated word capitalised. */
const displayName = (source: string): string =>
	source
		.split(" ")
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
		.join(" ");

const placeholderGeometry = { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };

const councilFixture = (count = METRO_LGA_COUNT) => {
	/* Past the canonical 31 the fixture pads with synthetic councils, so a
	   32-feature file can be modelled without inventing a real name. */
	const names = sourceNames.slice(0, count).map(displayName);
	while (names.length < count) names.push(`Synthetic Council ${names.length + 1}`);
	return {
		type: "FeatureCollection",
		features: names.map((name, index) => ({
			type: "Feature",
			properties: {
				lgaId: `lga-${300 + index}`,
				lgaCode: String(300 + index),
				name,
				officialName: `${name} ${index % 2 ? "City" : "Shire"}`,
				sourceName: name.toUpperCase(),
				absCode: `LGA${300 + index}`,
				pfi: `pfi-${index}`,
				ufi: null,
			},
			geometry: placeholderGeometry,
		})),
	};
};

const centreFixture = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: {
				centreId: "centre-a",
				name: "Centre A",
				placeType: "metropolitan_activity_centre",
				status: "existing",
				source: "SYNTHETIC FIXTURE — not geographic data",
				sourceUrl: "https://example.com/plan",
				retrievedOn: "2026-12-29",
				coordinateMethod: "synthetic",
			},
			geometry: { type: "Point", coordinates: [0, 0] },
		},
		{
			type: "Feature",
			properties: {
				centreId: "centre-b",
				name: "Centre B",
				placeType: "metropolitan_activity_centre",
				status: "future",
				source: "SYNTHETIC FIXTURE — not geographic data",
				sourceUrl: "https://example.com/plan",
				retrievedOn: "2026-12-29",
				coordinateMethod: "synthetic",
			},
			geometry: { type: "Point", coordinates: [1, 1] },
		},
		{
			/* An unknown status must be dropped, not guessed. */
			type: "Feature",
			properties: { centreId: "centre-c", name: "Centre C", status: "maybe" },
			geometry: { type: "Point", coordinates: [2, 2] },
		},
	],
};

const centralCityFixture = (geometryStatus: string) => ({
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: {
				contextId: "hoddle-grid",
				name: "Hoddle Grid (CBD core)",
				sourceName: "SYNTHETIC FIXTURE",
				publisher: "synthetic",
				sourceUrl: "https://example.com/scheme",
				retrievedOn: "2026-12-29",
				geometryStatus,
			},
			geometry: placeholderGeometry,
		},
	],
});

/** A fetch stub serving the given bodies per URL; anything else 404s. */
function stubFetch(bodies: Record<string, unknown>) {
	const fetchMock = vi.fn(async (input: string | URL | Request) => {
		const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
		const body = bodies[url];
		if (body === undefined) return new Response("not found", { status: 404 });
		return new Response(JSON.stringify(body), { headers: { "content-type": "application/geo+json" } });
	});
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

beforeEach(() => {
	__resetScopeDataForTests();
	__resetDataLoaderForTests();
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe("loadCouncilIndex", () => {
	it("builds { lgaId, name, officialName } entries sorted by display name", async () => {
		stubFetch({ "/data/lgas.geojson": councilFixture() });
		const list = await loadCouncilIndex();
		expect(list).toHaveLength(METRO_LGA_COUNT);
		expect(list[0]).toEqual({ lgaId: expect.stringMatching(/^lga-\d+$/), name: "Banyule", officialName: "Banyule Shire" });
		expect(list.map((c) => c.name)).toEqual([...list.map((c) => c.name)].sort((a, b) => a.localeCompare(b)));
		/* the §3.2 rule: hyphenated parts are not capitalised */
		expect(list.find((c) => c.officialName.startsWith("Merri-bek"))?.name).toBe("Merri-bek");
		/* only the three fields the list needs come back */
		expect(Object.keys(list[0]).sort()).toEqual(["lgaId", "name", "officialName"]);
	});

	it("resolves to an empty list when the file is absent", async () => {
		const fetchMock = stubFetch({});
		expect(await loadCouncilIndex()).toEqual([]);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(fetchMock.mock.calls[0]?.[0]).toBe("/data/lgas.geojson");
	});

	it("resolves to an empty list for a malformed file (the SPA fallback's HTML, a missing features array, bad properties)", async () => {
		stubFetch({ "/data/lgas.geojson": { type: "FeatureCollection" } });
		expect(await loadCouncilIndex()).toEqual([]);
		__resetScopeDataForTests();
		__resetDataLoaderForTests();
		stubFetch({
			"/data/lgas.geojson": {
				features: [{ properties: { name: "No id" } }, { properties: { lgaId: "lga-1" } }, null, { noProperties: true }],
			},
		});
		expect(await loadCouncilIndex()).toEqual([]);
	});

	it("falls back to the display name when the official name is missing", async () => {
		__resetScopeDataForTests();
		__resetDataLoaderForTests();
		stubFetch({
			"/data/lgas.geojson": {
				features: [{ properties: { lgaId: "lga-1", name: "Banyule", officialName: 42 } }],
			},
		});
		expect(await loadCouncilIndex()).toEqual([{ lgaId: "lga-1", name: "Banyule", officialName: "Banyule" }]);
	});

	it("shares one fetch between concurrent callers and caches the parse", async () => {
		const fetchMock = stubFetch({ "/data/lgas.geojson": councilFixture() });
		const [first, second] = await Promise.all([loadCouncilIndex(), loadCouncilIndex()]);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(second).toBe(first);
		await loadCouncilIndex();
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});

describe("filterCouncils", () => {
	const list = [
		{ lgaId: "lga-1", name: "Yarra", officialName: "Yarra City" },
		{ lgaId: "lga-2", name: "Yarra Ranges", officialName: "Yarra Ranges Shire" },
		{ lgaId: "lga-3", name: "Melbourne", officialName: "Melbourne City" },
		{ lgaId: "lga-4", name: "Merri-bek", officialName: "Merri-bek City" },
	];

	it("returns the whole list for an empty query", () => {
		expect(filterCouncils(list, "")).toBe(list);
		expect(filterCouncils(list, "  ")).toBe(list);
	});

	it("matches case-insensitively by display name and ranks starts-with first", () => {
		expect(filterCouncils(list, "YARRA").map((c) => c.lgaId)).toEqual(["lga-1", "lga-2"]);
	});

	it("matches the official name too", () => {
		expect(filterCouncils(list, "shire").map((c) => c.lgaId)).toEqual(["lga-2"]);
	});

	it("matches hyphenated names as typed", () => {
		expect(filterCouncils(list, "merri-bek").map((c) => c.lgaId)).toEqual(["lga-4"]);
	});

	it("returns nothing when nothing matches", () => {
		expect(filterCouncils(list, "geelong")).toEqual([]);
	});
});

describe("loadKeyCentres", () => {
	it("keeps existing and future centres and drops an unknown status, sorted by name", async () => {
		stubFetch({ "/data/strategic-centres.geojson": centreFixture });
		const list = await loadKeyCentres();
		expect(list).toEqual([
			{ centreId: "centre-a", name: "Centre A", status: "existing", placeType: "metropolitan_activity_centre" },
			{ centreId: "centre-b", name: "Centre B", status: "future", placeType: "metropolitan_activity_centre" },
		]);
	});

	it("resolves to an empty list when the file is absent or malformed", async () => {
		stubFetch({});
		expect(await loadKeyCentres()).toEqual([]);
		__resetScopeDataForTests();
		__resetDataLoaderForTests();
		stubFetch({ "/data/strategic-centres.geojson": { features: "nope" } });
		expect(await loadKeyCentres()).toEqual([]);
	});
});

describe("loadCentralCityContext", () => {
	it("keeps an entry whose geometryStatus is a contract value", async () => {
		stubFetch({ "/data/central-city-context.geojson": centralCityFixture("official_source") });
		expect(await loadCentralCityContext()).toEqual([{ name: "Hoddle Grid (CBD core)", geometryStatus: "official_source" }]);
		__resetScopeDataForTests();
		__resetDataLoaderForTests();
		stubFetch({ "/data/central-city-context.geojson": centralCityFixture("indicative_derived") });
		expect(await loadCentralCityContext()).toEqual([{ name: "Hoddle Grid (CBD core)", geometryStatus: "indicative_derived" }]);
	});

	it("drops an entry whose geometryStatus is unknown (never guess official or indicative)", async () => {
		stubFetch({ "/data/central-city-context.geojson": centralCityFixture("approximate") });
		expect(await loadCentralCityContext()).toEqual([]);
	});

	it("resolves to an empty list when the file is absent", async () => {
		stubFetch({});
		expect(await loadCentralCityContext()).toEqual([]);
	});
});

describe("loadBuildMetadata", () => {
	it("formats metadata.json generatedAt as a UTC date and reads the published locality count", async () => {
		stubFetch({ "/data/metadata.json": { boundaryDefinitionId: "metro-31-lga-v1", generatedAt: "2026-12-28T20:42:14.244Z", lgaCount: 31, counts: { localitiesPublished: 546 } } });
		expect(await loadBuildMetadata()).toEqual({ generatedAt: "28 December 2026", localities: 546 });
	});

	it("resolves nulls when the file is absent, undated or without the count", async () => {
		stubFetch({});
		expect(await loadBuildMetadata()).toEqual({ generatedAt: null, localities: null });
		__resetDataLoaderForTests();
		stubFetch({ "/data/metadata.json": { lgaCount: 31, counts: { localitiesPublished: "many" } } });
		expect(await loadBuildMetadata()).toEqual({ generatedAt: null, localities: null });
		__resetDataLoaderForTests();
		stubFetch({ "/data/metadata.json": { generatedAt: "yesterday", counts: { localitiesPublished: -1 } } });
		expect(await loadBuildMetadata()).toEqual({ generatedAt: null, localities: null });
	});
});

describe("formatUtcDate", () => {
	it("formats an ISO timestamp in UTC and rejects anything else", () => {
		expect(formatUtcDate("2026-12-29T22:30:00.000Z")).toBe("29 December 2026");
		expect(formatUtcDate("2026-01-01T00:00:00Z")).toBe("1 January 2026");
		expect(formatUtcDate(20261229)).toBeNull();
		expect(formatUtcDate("not a date")).toBeNull();
	});
});

describe("loadScopeData", () => {
	it("reports covered only for exactly 31 councils and loads each file once", async () => {
		const fetchMock = stubFetch({
			"/data/lgas.geojson": councilFixture(),
			"/data/strategic-centres.geojson": centreFixture,
			"/data/central-city-context.geojson": centralCityFixture("official_source"),
			"/data/metadata.json": { generatedAt: "2026-12-29T22:30:00.000Z", counts: { localitiesPublished: 546 } },
		});
		const scope = await loadScopeData();
		expect(scope.covered).toBe(true);
		expect(scope.councils).toHaveLength(31);
		expect(scope.centres).toHaveLength(2);
		expect(scope.centralCity).toHaveLength(1);
		expect(scope.generatedAt).toBe("29 December 2026");
		expect(scope.localities).toBe(546);
		expect(scope.centres.map((c) => c.placeType)).toEqual(["metropolitan_activity_centre", "metropolitan_activity_centre"]);
		expect(fetchMock).toHaveBeenCalledTimes(4);
		const again = await loadScopeData();
		expect(again).toBe(scope);
		expect(fetchMock).toHaveBeenCalledTimes(4);
	});

	it("is the empty scope, and not covered, when every file is absent", async () => {
		const fetchMock = stubFetch({});
		const scope = await loadScopeData();
		expect(scope).toEqual(EMPTY_SCOPE);
		expect(scope.covered).toBe(false);
		/* one request per file, no retries */
		expect(fetchMock).toHaveBeenCalledTimes(4);
	});

	it("is not covered for 30 or 32 councils", async () => {
		for (const count of [30, 32]) {
			__resetScopeDataForTests();
			__resetDataLoaderForTests();
			vi.unstubAllGlobals();
			const fetchMock = stubFetch({ "/data/lgas.geojson": councilFixture(count) });
			const scope = await loadScopeData();
			expect(scope.councils).toHaveLength(count);
			expect(scope.covered).toBe(false);
			expect(fetchMock).toHaveBeenCalledTimes(4);
		}
	});
});

describe("fly-to events (CONTRACTS §6)", () => {
	it("dispatches urbanica:fly-to-lga on window with detail.lgaId", () => {
		const seen: unknown[] = [];
		const listener = (event: Event) => seen.push((event as CustomEvent).detail);
		window.addEventListener("urbanica:fly-to-lga", listener);
		try {
			flyToLga("lga-343");
		} finally {
			window.removeEventListener("urbanica:fly-to-lga", listener);
		}
		expect(seen).toEqual([{ lgaId: "lga-343" }]);
	});

	it("dispatches urbanica:fly-to-centre on window with detail.centreId", () => {
		const seen: unknown[] = [];
		const listener = (event: Event) => seen.push((event as CustomEvent).detail);
		window.addEventListener("urbanica:fly-to-centre", listener);
		try {
			flyToCentre("centre-a");
		} finally {
			window.removeEventListener("urbanica:fly-to-centre", listener);
		}
		expect(seen).toEqual([{ centreId: "centre-a" }]);
	});
});

describe("afterOpening (deferred scope load)", () => {
	it("waits for the grace period after load before starting", () => {
		vi.useFakeTimers();
		const start = vi.fn();
		const cancel = afterOpening(start);
		expect(start).not.toHaveBeenCalled();
		vi.advanceTimersByTime(SCOPE_LOAD_GRACE_MS - 1);
		expect(start).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(start).toHaveBeenCalledTimes(1);
		cancel();
	});

	it("can be cancelled before it fires (the component unmounted)", () => {
		vi.useFakeTimers();
		const start = vi.fn();
		afterOpening(start)();
		vi.advanceTimersByTime(SCOPE_LOAD_GRACE_MS * 2);
		expect(start).not.toHaveBeenCalled();
	});
});

describe("useScopeData", () => {
	it("is the empty scope at mount and fills once the deferred load lands", async () => {
		vi.useFakeTimers();
		const fetchMock = stubFetch({ "/data/lgas.geojson": councilFixture() });
		const { result } = renderHook(() => useScopeData());
		expect(result.current).toBe(EMPTY_SCOPE);
		/* nothing is requested before the grace period: the opening's
		   critical path (the map bundle) owns the pipe until then */
		expect(fetchMock).not.toHaveBeenCalled();
		await act(async () => {
			await vi.advanceTimersByTimeAsync(SCOPE_LOAD_GRACE_MS);
		});
		expect(result.current.covered).toBe(true);
		expect(result.current.councils).toHaveLength(31);
	});
});
