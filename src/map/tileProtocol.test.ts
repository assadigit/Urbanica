/**
 * Protocol-handler gate (spec-map-detail.md §7 "Protocol handler": "An
 * HTML or 404 answer is not turned into an empty tile" fails the round).
 * Every case drives the real handler with a stubbed fetch — no MapLibre
 * instance is needed, the handler is pure (url in, buffer out).
 */
// vitest runs this file in node; @types/node is not installed (package.json
// is orchestrator-owned), so the module's shape is declared here
// @ts-expect-error — no type definitions for "node:fs" in this project
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RequestParameters } from "maplibre-gl";
import {
	URBANICA_TILES_TEMPLATE,
	detailTilePath,
	emptyTile,
	loadDetailTile,
	registerUrbanicaTilesProtocol,
} from "./tileProtocol";

/** The request MapLibre would make for one tile of the `detail` source. */
const tileRequest = (url: string): RequestParameters => ({ url });

/** A real fixture tile — the byte-identical answer the live site gives. */
const FIXTURE_TILE = new URL(
	"../../tests/fixtures/detail-tiles/detail/15/29577/20106.pbf",
	import.meta.url,
);

const originalFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = originalFetch;
	vi.restoreAllMocks();
});

describe("URL mapping", () => {
	it("maps urbanica-tiles://{z}/{x}/{y} onto the detail tile path", () => {
		expect(detailTilePath("urbanica-tiles://15/29577/20106")).toBe(
			"/data/detail/15/29577/20106.pbf",
		);
		expect(detailTilePath("urbanica-tiles://14/14789/10053")).toBe(
			"/data/detail/14/14789/10053.pbf",
		);
	});

	it("leaves every other URL alone (null, never a wrong path)", () => {
		expect(detailTilePath("urbanica-tiles://only/two")).toBeNull();
		expect(detailTilePath("urbanica-tiles://15/29577/20106.png")).toBeNull();
		expect(detailTilePath("https://example.com/data/detail/15/0/0.pbf")).toBeNull();
		expect(detailTilePath("urbanica-tiles://15/29577/20106?extra=1")).toBeNull();
	});

	it("the template the source uses is the pattern the handler parses", () => {
		// the substituted template must stay a URL the handler accepts
		expect(
			detailTilePath(URBANICA_TILES_TEMPLATE.replace("{z}/{x}/{y}", "15/29577/20106")),
		).toBe("/data/detail/15/29577/20106.pbf");
	});
});

describe("a real tile answer", () => {
	it("returns the fetched bytes untouched", async () => {
		const bytes = readFileSync(FIXTURE_TILE);
		globalThis.fetch = vi.fn(async () =>
			new Response(new Uint8Array(bytes), {
				status: 200,
				headers: { "content-type": "application/x-protobuf" },
			}),
		) as unknown as typeof fetch;
		const result = await loadDetailTile(
			tileRequest("urbanica-tiles://15/29577/20106"),
		);
		expect(result.data).toBeInstanceOf(ArrayBuffer);
		expect(new Uint8Array(result.data as ArrayBuffer)).toEqual(
			new Uint8Array(bytes),
		);
	});
});

describe("the empty-tile cases (contract §4)", () => {
	it.each([404, 500, 503])(
		"a %d answer becomes an empty tile, not an error",
		async (status) => {
			globalThis.fetch = vi.fn(async () => new Response("gone", { status })) as unknown as typeof fetch;
			const result = await loadDetailTile(
				tileRequest("urbanica-tiles://15/29581/20119"),
			);
			expect(result.data).toEqual(emptyTile());
			expect((result.data as ArrayBuffer).byteLength).toBe(0);
		},
	);

	it("a 200 text/html answer (the SPA fallback) becomes an empty tile", async () => {
		globalThis.fetch = vi.fn(
			async () =>
				new Response("<!doctype html><title>Urbanica</title>", {
					status: 200,
					headers: { "content-type": "text/html; charset=utf-8" },
				}),
		) as unknown as typeof fetch;
		const result = await loadDetailTile(
			tileRequest("urbanica-tiles://15/29599/20130"),
		);
		expect((result.data as ArrayBuffer).byteLength).toBe(0);
	});

	it("a fetch that rejects (aborted, offline) becomes an empty tile", async () => {
		globalThis.fetch = vi.fn(async () => {
			throw new TypeError("Failed to fetch");
		}) as unknown as typeof fetch;
		const result = await loadDetailTile(
			tileRequest("urbanica-tiles://15/29577/20106"),
		);
		expect((result.data as ArrayBuffer).byteLength).toBe(0);
	});

	it("a URL outside the {z}/{x}/{y} shape becomes an empty tile", async () => {
		const result = await loadDetailTile(tileRequest("urbanica-tiles://nope"));
		expect((result.data as ArrayBuffer).byteLength).toBe(0);
	});
});

describe("registration", () => {
	it("registers the protocol exactly once, however often it is called", () => {
		const registered: Array<[string, unknown]> = [];
		const register = (protocol: string, loadFn: unknown): void => {
			registered.push([protocol, loadFn]);
		};
		registerUrbanicaTilesProtocol(register);
		registerUrbanicaTilesProtocol(register);
		registerUrbanicaTilesProtocol(register);
		expect(registered).toHaveLength(1);
		expect(registered[0][0]).toBe("urbanica-tiles");
		expect(registered[0][1]).toBe(loadDetailTile);
	});
});
