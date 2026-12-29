/**
 * The `urbanica-tiles` tile protocol (orchestrator/CONTRACTS-DETAIL.md §9).
 *
 * The `detail` vector source asks for `urbanica-tiles://detail/{z}/{x}/{y}.pbf`.
 * MapLibre has no idea what that scheme means, so a handler registered with
 * `maplibregl.addProtocol` answers it: it fetches the self-hosted tile under
 * `/data/detail/<z>/<x>/<y>.pbf` and hands back its bytes. A tile that is
 * missing — or that the SPA fallback answers with 200 `text/html` — becomes an
 * EMPTY tile, never an error: the static host answers every unknown path with
 * the app's index.html, and a body of HTML fed to the vector-tile decoder
 * throws "Unable to parse the tile" from the worker, which the map reports as
 * an error event.
 *
 * How a tile request reaches a protocol registered on the MAIN thread —
 * verified in the installed maplibre-gl 6.23.1 source (the package ships
 * `src/`; line numbers are of that revision):
 *
 *  1. Tiles are fetched in the WORKER. `Worker` registers `loadTile`
 *     (src/source/worker.ts:175) and hands it to `VectorTileWorkerSource.
 *     loadTile`, which calls `getArrayBuffer(params.request, …)`
 *     (src/source/vector_tile_worker_source.ts:88) — `getArrayBuffer` is
 *     `makeRequest({…, type: 'arrayBuffer'})` (src/util/ajax.ts:292).
 *  2. `makeRequest` sees a `://` URL that is neither http(s) nor file and asks
 *     the protocol registry of ITS OWN module instance:
 *     `getProtocol(url)` → `config.REGISTERED_PROTOCOLS[scheme]`
 *     (src/util/ajax.ts:263, src/source/protocol_crud.ts:3). The worker is a
 *     separate bundle (maplibre-gl-worker.mjs — see src/map/worker.ts), so
 *     its `config` is a different object from the main thread's and the lookup
 *     misses unless something registered the protocol inside the worker.
 *  3. On a miss, the worker forwards the whole request to the main thread:
 *     `isWorker(self) && self.worker?.actor` → `actor.sendAsync({type:
 *     MessageType.getResource, data: requestParameters, targetMapId:
 *     GLOBAL_DISPATCHER_ID})` (src/util/ajax.ts:273-275), i.e. addressed to
 *     `'global-dispatcher'` rather than to a map.
 *  4. The main thread holds one `GlobalDispatcher` for the page whose actors
 *     are created with that very id — `createActors(workers,
 *     GLOBAL_DISPATCHER_ID, …)` (src/util/global_dispatcher.ts:109,
 *     src/util/actor.ts:274) — and whose `getResource` handler is the
 *     main-thread `makeRequest(params, abortController)`
 *     (src/util/global_dispatcher.ts:263-265). `Actor.receive` drops messages
 *     whose `targetMapId` is not its own (src/util/actor.ts:165), so the
 *     per-map actors ignore it and only the global dispatcher answers.
 *  5. That main-thread `makeRequest` runs step 2 again, now against the
 *     MAIN thread's `config.REGISTERED_PROTOCOLS` — the table
 *     `maplibregl.addProtocol(name, fn)` writes (src/source/protocol_crud.ts:
 *     52-54; exported from src/index.ts:442). It finds the handler, awaits
 *     `{ data }`, and the actor carries the ArrayBuffer back to the worker,
 *     where `loadVectorTile` parses it (an empty buffer parses to a tile with
 *     no layers — `new VectorTile(new Pbf(new ArrayBuffer(0)))`, checked with
 *     the installed @mapbox/vector-tile 3.0.0).
 *
 * So the handler only has to be registered on the main thread, before the map
 * is created (src/map/mapLib.ts calls `registerTileProtocol()` once). The
 * `AddProtocolAction` contract: `(params, abortController) => Promise<{data}>`;
 * a rejection is reserved for an aborted request.
 */
import { addProtocol } from "maplibre-gl";

export const TILE_PROTOCOL = "urbanica-tiles" as const;

/** The tile sets the protocol serves; each maps onto `public/data/<set>/`. */
export const TILE_SETS = ["detail"] as const;
export type TileSet = (typeof TILE_SETS)[number];

export type TileRequest = { url: string };
export type TileResponse = { data: ArrayBuffer };
export type TileHandler = (
	params: TileRequest,
	abortController: AbortController,
) => Promise<TileResponse>;

const TILE_URL = /^urbanica-tiles:\/\/(detail)\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.pbf$/;

/**
 * The site-root path a protocol URL stands for:
 * `urbanica-tiles://detail/14/14788/10053.pbf` → `/data/detail/14/14788/10053.pbf`.
 * Anything else (another set, another shape) is not a tile of ours → null.
 * The path is relative to the origin because the handler runs on the main
 * thread (see the module header), where `fetch` resolves it against the
 * document — dev server, workers.dev and any future host alike.
 */
export const tilePath = (url: string): string | null => {
	const match = TILE_URL.exec(url);
	if (!match) return null;
	const [, set, z, x, y] = match;
	return `/data/${set}/${z}/${x}/${y}.pbf`;
};

/** The answer for a tile that does not exist: no bytes, no layers, no error. */
export const emptyTile = (): TileResponse => ({ data: new ArrayBuffer(0) });

/**
 * A Mapbox Vector Tile is a protobuf whose only top-level field is `layers`
 * (field 3, length-delimited), so a non-empty tile's first byte is always the
 * key 0x1a. Every committed fixture tile starts with it (13 of 13, measured
 * with the installed decoder); an HTML body starts with `<` or whitespace.
 *
 * This one test carries the contract's §9.2 rule: "Content-Type is not a
 * vector-tile type AND the body does not decode as a tile → empty tile". A
 * body that decodes as a tile passes whatever its Content-Type (a host may
 * serve .pbf as text/plain), and a body that does not is dropped even when a
 * misconfigured host labels it `application/x-protobuf` — the worker's
 * decoder would throw "Unable to parse the tile" on it, which is the one
 * thing the handler exists to prevent. So the Content-Type is not consulted.
 */
export const looksLikeVectorTile = (data: ArrayBuffer): boolean => {
	if (data.byteLength === 0) return true;
	return new Uint8Array(data, 0, 1)[0] === 0x1a;
};

/** The abort signal is the only failure that may reject a tile request. */
const isAbort = (error: unknown, signal: AbortSignal): boolean =>
	signal.aborted ||
	(typeof error === "object" && error !== null && (error as { name?: unknown }).name === "AbortError");

/**
 * The handler of CONTRACTS-DETAIL §9: fetch the tile same-origin; an answer
 * that is not 200, or whose body does not decode as a tile (the SPA
 * fallback's 200 text/html among them), resolves to an empty tile. Never
 * rejects for a missing tile (only for an aborted request). `fetcher` is
 * injected for the tests; the browser always uses the global fetch.
 */
export function createTileHandler(
	fetcher: typeof fetch = fetch,
): TileHandler {
	return async (params, abortController) => {
		const path = tilePath(params.url);
		if (path === null) return emptyTile();
		try {
			const response = await fetcher(path, {
				credentials: "same-origin",
				signal: abortController.signal,
			});
			if (!response.ok) return emptyTile();
			const data = await response.arrayBuffer();
			if (!looksLikeVectorTile(data)) return emptyTile();
			return { data };
		} catch (error) {
			if (isAbort(error, abortController.signal)) throw error;
			return emptyTile();
		}
	};
}

let registered = false;

/**
 * Registers the handler with maplibre-gl's main-thread protocol table,
 * exactly once per page (CONTRACTS-DETAIL §9 "Registration"). `add` is
 * injected for the tests; it is `maplibregl.addProtocol` in the app.
 */
export function registerTileProtocol(
	add: typeof addProtocol = addProtocol,
): void {
	if (registered) return;
	add(TILE_PROTOCOL, createTileHandler());
	registered = true;
}
