import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	TILE_PROTOCOL,
	createTileHandler,
	emptyTile,
	looksLikeVectorTile,
	tilePath,
} from "./protocol";

/**
 * A minimal Mapbox Vector Tile in its canonical bytes, produced with the
 * encoder MapLibre itself uses (@maplibre/vt-pbf `fromVectorTileJs`): one
 * layer `stops` holding one point feature named "A". Decoded here with the
 * decoder MapLibre's worker uses (@mapbox/vector-tile), so "passes through
 * unchanged" means "the worker can parse what came back". (A layer without
 * features is dropped by the decoder, hence the one feature.)
 */
const TILE_BYTES = [
	26, 36, 120, 2, 10, 5, 115, 116, 111, 112, 115, 40, 128, 32, 18, 11, 8, 1, 18, 2,
	0, 0, 24, 1, 34, 1, 1, 26, 4, 110, 97, 109, 101, 34, 3, 10, 1, 65,
];
const bytesOf = (data: ArrayBuffer) => [...new Uint8Array(data)];
const layerNames = (data: ArrayBuffer) =>
	Object.keys(new VectorTile(new Pbf(data)).layers);

const tile = (type = "application/x-protobuf") =>
	new Response(new Uint8Array(TILE_BYTES), {
		status: 200,
		headers: { "content-type": type },
	});
const html = () =>
	new Response("<!doctype html><html><head><title>Urbanica</title></html>", {
		status: 200,
		headers: { "content-type": "text/html; charset=utf-8" },
	});
/** A misconfigured host: the SPA fallback's HTML labelled as a tile. */
const htmlAsTile = () =>
	new Response("<!doctype html><html></html>", {
		status: 200,
		headers: { "content-type": "application/x-protobuf" },
	});
const fetcherReturning =
	(respond: () => Response | Promise<Response>): typeof fetch =>
		(async () => respond()) as unknown as typeof fetch;
const controller = () => new AbortController();
const URL_ = "urbanica-tiles://detail/14/14788/10053.pbf";

describe("the protocol URL", () => {
	it("maps a detail tile URL onto its site-root path", () => {
		expect(tilePath(URL_)).toBe("/data/detail/14/14788/10053.pbf");
		expect(tilePath("urbanica-tiles://detail/15/29573/20105.pbf")).toBe(
			"/data/detail/15/29573/20105.pbf",
		);
	});

	it.each([
		["another scheme", "https://example.com/detail/14/1/2.pbf"],
		["another set", "urbanica-tiles://other/14/1/2.pbf"],
		["another extension", "urbanica-tiles://detail/14/1/2.png"],
		["a missing coordinate", "urbanica-tiles://detail/14/1.pbf"],
		["a path traversal", "urbanica-tiles://detail/14/../2.pbf"],
		["a query string", "urbanica-tiles://detail/14/1/2.pbf?v=1"],
	])("is not a tile of ours (%s)", (_name, url) => {
		expect(tilePath(url)).toBeNull();
	});
});

describe("the tile body test", () => {
	it("accepts a zero-length body (an empty tile is a tile)", () => {
		expect(looksLikeVectorTile(new ArrayBuffer(0))).toBe(true);
	});

	it("accepts a body that starts with the MVT layers key and refuses HTML", () => {
		expect(looksLikeVectorTile(new Uint8Array(TILE_BYTES).buffer)).toBe(true);
		const htmlBytes = new TextEncoder().encode("<!doctype html>");
		expect(looksLikeVectorTile(htmlBytes.buffer)).toBe(false);
		// whitespace first, as a pretty-printed fallback page would send
		const padded = new TextEncoder().encode("\n<!doctype html>");
		expect(looksLikeVectorTile(padded.buffer)).toBe(false);
	});
});

describe("the urbanica-tiles handler (CONTRACTS-DETAIL §9)", () => {
	it("fetches /data/detail/<z>/<x>/<y>.pbf with same-origin credentials", async () => {
		const fetcher = vi.fn(fetcherReturning(() => tile()));
		await createTileHandler(fetcher)({ url: URL_ }, controller());
		expect(fetcher).toHaveBeenCalledTimes(1);
		expect(fetcher.mock.calls[0]?.[0]).toBe("/data/detail/14/14788/10053.pbf");
		expect(fetcher.mock.calls[0]?.[1]).toMatchObject({
			credentials: "same-origin",
		});
	});

	it("passes a tile through unchanged, whatever its content type", async () => {
		for (const type of [
			"application/x-protobuf",
			"application/octet-stream",
			"application/vnd.mapbox-vector-tile",
			// a host that serves .pbf as text: the body decides
			"text/plain",
			// no type at all
			"",
		]) {
			const result = await createTileHandler(fetcherReturning(() => tile(type)))(
				{ url: URL_ },
				controller(),
			);
			expect(bytesOf(result.data), type).toEqual(TILE_BYTES);
			expect(layerNames(result.data), type).toEqual(["stops"]);
		}
	});

	it("turns the SPA fallback's HTML answer (200 text/html) into an empty tile", async () => {
		const result = await createTileHandler(fetcherReturning(html))(
			{ url: URL_ },
			controller(),
		);
		expect(result).toEqual(emptyTile());
		expect(result.data.byteLength).toBe(0);
		// an empty tile parses: no layers, no throw
		expect(layerNames(result.data)).toEqual([]);
	});

	it("turns a 404 into an empty tile, never a rejection", async () => {
		const result = await createTileHandler(
			fetcherReturning(() => new Response("not found", { status: 404 })),
		)({ url: URL_ }, controller());
		expect(result.data.byteLength).toBe(0);
	});

	it("turns any other non-200 answer into an empty tile", async () => {
		for (const status of [204, 301, 403, 500]) {
			const result = await createTileHandler(
				fetcherReturning(() => new Response(null, { status })),
			)({ url: URL_ }, controller());
			expect(result.data.byteLength, String(status)).toBe(0);
		}
	});

	it("drops a body that is not a tile even when the type claims one", async () => {
		const result = await createTileHandler(fetcherReturning(htmlAsTile))(
			{ url: URL_ },
			controller(),
		);
		expect(result.data.byteLength).toBe(0);
	});

	it("resolves an empty tile for a URL that is not one of ours, without fetching", async () => {
		const fetcher = vi.fn();
		const result = await createTileHandler(fetcher as unknown as typeof fetch)(
			{ url: "urbanica-tiles://detail/14/1/2.png" },
			controller(),
		);
		expect(result.data.byteLength).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
	});

	it("never rejects for a missing tile: a network failure resolves empty", async () => {
		const result = await createTileHandler(
			fetcherReturning(() => {
				throw new TypeError("Failed to fetch");
			}),
		)({ url: URL_ }, controller());
		expect(result.data.byteLength).toBe(0);
	});

	it("never rejects when the body cannot be read", async () => {
		const result = await createTileHandler(
			fetcherReturning(
				() =>
					new Response(
						new ReadableStream({
							start(stream) {
								stream.error(new Error("connection reset"));
							},
						}),
						{ status: 200 },
					),
			),
		)({ url: URL_ }, controller());
		expect(result.data.byteLength).toBe(0);
	});

	it("rejects only an aborted request", async () => {
		const abort = controller();
		const fetcher = (async (_url: unknown, init?: RequestInit) => {
			abort.abort();
			init?.signal?.throwIfAborted();
			throw new Error("unreachable");
		}) as unknown as typeof fetch;
		await expect(
			createTileHandler(fetcher)({ url: URL_ }, abort),
		).rejects.toThrow();
	});
});

describe("registration", () => {
	beforeEach(() => {
		vi.resetModules();
	});
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("registers the handler under the protocol name exactly once", async () => {
		const { registerTileProtocol: register, TILE_PROTOCOL: name } = await import(
			"./protocol"
		);
		const added: [string, unknown][] = [];
		const add = (protocol: string, handler: unknown) => {
			added.push([protocol, handler]);
		};
		register(add as never);
		register(add as never);
		register(add as never);
		expect(added.map(([protocol]) => protocol)).toEqual([name]);
		expect(name).toBe(TILE_PROTOCOL);
	});

	it("registers on maplibre-gl's own main-thread protocol table", async () => {
		const { registerTileProtocol: register } = await import("./protocol");
		const { config } = await import("maplibre-gl");
		// the table `addProtocol` writes (src/source/protocol_crud.ts) — the one
		// the MAIN thread's makeRequest consults (src/util/ajax.ts:263)
		const table = config.REGISTERED_PROTOCOLS as Record<
			string,
			((params: { url: string; type?: string }, abort: AbortController) => Promise<{ data: unknown }>) | undefined
		>;
		expect(table["urbanica-tiles"]).toBeUndefined();
		// the handler binds the browser's fetch when it is registered, so the
		// stand-in for the browser's fetch must exist first
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(tile() as unknown as Response);
		register();
		const handler = table["urbanica-tiles"];
		expect(typeof handler).toBe("function");
		// called the way the main thread calls it after the worker forwarded
		// the request: the worker's RequestParameters, type arrayBuffer
		const result = await handler?.(
			{ url: URL_, type: "arrayBuffer" },
			controller(),
		);
		expect(bytesOf(result?.data as ArrayBuffer)).toEqual(TILE_BYTES);
		expect(fetchSpy).toHaveBeenCalledWith(
			"/data/detail/14/14788/10053.pbf",
			expect.objectContaining({ credentials: "same-origin" }),
		);
		// and the same handler answers the SPA fallback with an empty tile
		fetchSpy.mockResolvedValue(html() as unknown as Response);
		const empty = await handler?.({ url: URL_, type: "arrayBuffer" }, controller());
		expect(empty?.data && (empty.data as ArrayBuffer).byteLength).toBe(0);
	});
});
