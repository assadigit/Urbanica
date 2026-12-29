/**
 * The urbanica-tiles protocol handler against the committed fixture
 * (CONTRACTS-DETAIL §4, §8; the gate list of spec-map-detail.md §7: "An HTML
 * or 404 answer is not turned into an empty tile" fails the round).
 */
// @ts-expect-error — no type definitions for "node:fs" in this project (theme.test.ts does the same)
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
	TILE_PROTOCOL,
	createTileHandler,
	emptyTile,
	looksLikeVectorTile,
	registerTileProtocol,
	tilePath,
} from "./tileProtocol";

const FIXTURE_TILE = "tests/fixtures/detail-tiles/detail/14/14788/10053.pbf";

const tileBytes = (): ArrayBuffer => {
	const buffer = readFileSync(FIXTURE_TILE);
	return buffer.buffer.slice(
		buffer.byteOffset,
		buffer.byteOffset + buffer.byteLength,
	) as ArrayBuffer;
};

describe("tilePath", () => {
	it("maps a protocol URL onto the site-root tile path", () => {
		expect(tilePath("urbanica-tiles://14/14788/10053")).toBe(
			"/data/detail/14/14788/10053.pbf",
		);
	});
	it("accepts the .pbf-suffixed form", () => {
		expect(tilePath("urbanica-tiles://15/29580/20120.pbf")).toBe(
			"/data/detail/15/29580/20120.pbf",
		);
	});
	it("rejects anything that is not a detail tile URL", () => {
		expect(tilePath("https://example.com/14/1/1.pbf")).toBeNull();
		expect(tilePath("urbanica-tiles://other/14/1/1")).toBeNull();
		expect(tilePath("urbanica-tiles://14/1")).toBeNull();
		expect(tilePath("")).toBeNull();
	});
});

describe("looksLikeVectorTile", () => {
	it("accepts an empty buffer and a real tile's first byte", () => {
		expect(looksLikeVectorTile(new ArrayBuffer(0))).toBe(true);
		expect(looksLikeVectorTile(tileBytes())).toBe(true);
	});
	it("rejects an HTML body and a JSON body", () => {
		const html = new TextEncoder().encode("<!doctype html>…");
		const json = new TextEncoder().encode('{"a":1}');
		expect(looksLikeVectorTile(html.buffer)).toBe(false);
		expect(looksLikeVectorTile(json.buffer)).toBe(false);
	});
});

describe("createTileHandler", () => {
	const respond = (
		body: ArrayBuffer | string,
		type: string,
		status = 200,
	): Response =>
		new Response(body as never, {
			status,
			headers: { "content-type": type },
		});

	it("returns the tile bytes for a good answer, whatever the type", async () => {
		const fetcher = vi.fn(async () =>
			respond(tileBytes(), "application/x-protobuf"),
		);
		const handler = createTileHandler(fetcher as unknown as typeof fetch);
		const answer = await handler(
			{ url: "urbanica-tiles://14/14788/10053" },
			new AbortController(),
		);
		expect(answer.data.byteLength).toBe(readFileSync(FIXTURE_TILE).length);
	});

	it("turns the SPA fallback's 200 text/html into an empty tile", async () => {
		const html = new TextEncoder().encode("<!doctype html><html>…");
		const fetcher = vi.fn(async () =>
			respond(html.buffer as ArrayBuffer, "text/html"),
		);
		const handler = createTileHandler(fetcher as unknown as typeof fetch);
		const answer = await handler(
			{ url: "urbanica-tiles://15/29581/20122" },
			new AbortController(),
		);
		expect(answer).toEqual(emptyTile());
	});

	it("turns a 404 into an empty tile", async () => {
		const fetcher = vi.fn(async () =>
			respond(new ArrayBuffer(0), "text/plain", 404),
		);
		const handler = createTileHandler(fetcher as unknown as typeof fetch);
		const answer = await handler(
			{ url: "urbanica-tiles://14/0/0" },
			new AbortController(),
		);
		expect(answer).toEqual(emptyTile());
	});

	it("turns a network failure into an empty tile, an abort into a rejection", async () => {
		const failed = vi.fn(async () => {
			throw new Error("offline");
		});
		const handler = createTileHandler(failed as unknown as typeof fetch);
		await expect(
			handler({ url: "urbanica-tiles://14/1/1" }, new AbortController()),
		).resolves.toEqual(emptyTile());

		// a real fetch rejects with an AbortError when its signal fires;
		// the handler must let that rejection through
		const fetcher = vi.fn(
			(_url: RequestInfo, init?: RequestInit) =>
				new Promise((_resolve, reject) => {
					init?.signal?.addEventListener("abort", () => {
						reject(new DOMException("Aborted", "AbortError"));
					});
				}),
		);
		const aborting = createTileHandler(fetcher as unknown as typeof fetch);
		const controller = new AbortController();
		const pending = aborting(
			{ url: "urbanica-tiles://14/1/1" },
			controller,
		);
		controller.abort();
		await expect(pending).rejects.toThrow();
	});
});

describe("registerTileProtocol", () => {
	it("registers the handler once per module instance", () => {
		const add = vi.fn();
		registerTileProtocol(add as never);
		registerTileProtocol(add as never);
		expect(add).toHaveBeenCalledTimes(1);
		expect(add).toHaveBeenCalledWith(
			TILE_PROTOCOL,
			expect.any(Function),
		);
	});
});
