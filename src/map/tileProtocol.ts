/**
 * The `urbanica-tiles` protocol (orchestrator/CONTRACTS-DETAIL.md §4):
 * `urbanica-tiles://{z}/{x}/{y}` fetches `/data/detail/{z}/{x}/{y}.pbf` and
 * returns an EMPTY tile — a zero-byte buffer — for anything that is not a
 * 2xx answer with a non-HTML content type. Two production cases end there:
 *
 *  - a tile that does not exist is answered by the SPA fallback with
 *    `200 text/html` (Cloudflare's `not_found_handling: "single-page-application"`,
 *    mirrored by scripts/e2e/serve.mjs) — not a tile, and feeding it to the
 *    vector-tile parser would log an error on every gap of the tile set;
 *  - a genuine non-2xx answer (an asset worker hiccup) is equally not a
 *    tile. A zero-byte buffer parses as a vector tile with no layers, so a
 *    missing tile never draws and never logs (spec §7.7).
 *
 * The handler is registered ONCE per page in src/map/mapLib.ts, before any
 * Map exists. MapLibre calls main-thread protocols from its worker through
 * an actor, so the fetch runs on the main thread where relative URLs would
 * resolve — but the URL is still made absolute against the current origin
 * (same rule as the old street tiles, src/map/data.ts) so nothing depends
 * on where the caller runs.
 *
 * This module is deliberately MapLibre-free at runtime (A1 PR 1, decisions
 * D2/D3): it sits in the entry bundle's static graph through the layer
 * modules that import the tiles template, and one value import of
 * `maplibre-gl` here used to drag the whole library into the entry chunk.
 * Only types are imported; the registrar (`addProtocol`) is passed in by
 * src/map/mapLib.ts inside the lazy MapCanvas chunk (see
 * src/map/entryGraph.test.ts, the regression gate).
 */
import type {
	AddProtocolAction,
	GetResourceResponse,
	AddProtocolResponseData,
	RequestParameters,
} from "maplibre-gl";
import { DATA } from "../core/contracts";

/** The custom scheme the `detail` source addresses its tiles with. */
export const URBANICA_TILES_PROTOCOL = "urbanica-tiles" as const;

/** `urbanica-tiles://{z}/{x}/{y}` — the template the detail source uses. */
export const URBANICA_TILES_TEMPLATE =
	`${URBANICA_TILES_PROTOCOL}://{z}/{x}/{y}` as const;

/** Matches the substituted template: three non-negative integers. */
const TILE_URL_PATTERN = /^urbanica-tiles:\/\/(\d+)\/(\d+)\/(\d+)$/;

/**
 * The site-root path a protocol URL maps to, or null when the URL is not a
 * `{z}/{x}/{y}` tile request. Exposed for the unit tests and for the
 * developer's own debugging; the handler is the only runtime caller.
 */
export const detailTilePath = (url: string): string | null => {
	const match = TILE_URL_PATTERN.exec(url);
	if (!match) return null;
	const [, z, x, y] = match;
	return `${DATA.detail}/${z}/${x}/${y}.pbf`;
};

/**
 * Absolute URL for a site-root path (MapLibre v6 fetches from its worker,
 * where a relative URL has nothing to resolve against — see
 * src/map/data.ts `streetTileTemplate`, the same rule for the same reason).
 */
const absoluteUrl = (path: string): string => {
	if (typeof window === "undefined") return path;
	// only the origin is prepended; the path is already site-root-absolute
	return `${new URL(window.location.href).origin}${path}`;
};

/** The answer for a tile that must not draw: a zero-byte vector tile. */
export const emptyTile = (): ArrayBuffer => new ArrayBuffer(0);

/** True when a response's content type is the SPA fallback's HTML. */
const isHtmlContentType = (response: Response): boolean =>
	(response.headers.get("content-type") ?? "")
		.toLowerCase()
		.includes("text/html");

/**
 * One tile load, isolated so the unit tests can drive it with a stubbed
 * fetch. Never rejects: every failure is the empty tile (see the header).
 */
export const loadDetailTile = async (
	params: RequestParameters,
	abortController?: AbortController,
): Promise<GetResourceResponse<AddProtocolResponseData>> => {
	const path = detailTilePath(params.url);
	if (path === null) return { data: emptyTile() };
	try {
		const response = await fetch(absoluteUrl(path), {
			signal: abortController?.signal,
		});
		if (!response.ok || isHtmlContentType(response)) {
			return { data: emptyTile() };
		}
		return { data: await response.arrayBuffer() };
	} catch {
		// an aborted or failed request is a missing tile, not a map error
		return { data: emptyTile() };
	}
};

/** Installed once per page (see mapLib.ts); exposed for tests to observe. */
let installed = false;

/**
 * Registers the protocol with MapLibre. Idempotent, and injectable so the
 * tests can observe the registration without touching the real module
 * registry. The registrar is required (no MapLibre default — see the file
 * header): it is passed `addProtocol` by src/map/mapLib.ts, which sits in
 * the lazy MapCanvas chunk, and the tests inject their own recorder. Called
 * at module scope of mapLib.ts, which every Map construction goes through
 * (the same pattern as setupMapLibreWorker).
 */
export const registerUrbanicaTilesProtocol = (
	register: (protocol: string, loadFn: AddProtocolAction) => void,
): void => {
	if (installed) return;
	register(URBANICA_TILES_PROTOCOL, loadDetailTile);
	installed = true;
};
