/**
 * The request log of the map-detail round (orchestrator/CONTRACTS-DETAIL
 * §6): every request the page makes, its response status and, for a
 * failed one, the browser's reason — the gates read it to prove the
 * opening view loads no detail data and a missing tile answers 404, not
 * silent HTML. Also the one helper that reads a shipped data file
 * through the site (the same bytes the app fetches).
 *
 * Split from tests/e2e/helpers.ts (the A6 helpers reorganisation, PR 1);
 * helpers.ts stays the barrel every spec imports, so no spec changes.
 */
import { expect, type Page, type Request } from "@playwright/test";
import type { Tile } from "./tiles";

export type RequestEntry = {
	url: string;
	path: string;
	type: string;
	method: string;
	status: number | null;
	failed: string | null;
};
export type TileRequest = RequestEntry & Tile;

const requestLogs = new WeakMap<Page, Map<Request, RequestEntry>>();

/**
 * Starts logging every request the page makes — the request, its response
 * status and, for a failed one, the browser's reason. Call it before the
 * page navigates. Installing twice is a no-op.
 */
export const trackRequests = (page: Page) => {
	if (requestLogs.has(page)) return requests(page);
	const entries = new Map<Request, RequestEntry>();
	requestLogs.set(page, entries);
	page.on("request", (request) => {
		entries.set(request, {
			url: request.url(),
			path: new URL(request.url()).pathname,
			type: request.resourceType(),
			method: request.method(),
			status: null,
			failed: null,
		});
	});
	page.on("response", (response) => {
		const entry = entries.get(response.request());
		if (entry) entry.status = response.status();
	});
	page.on("requestfailed", (request) => {
		const entry = entries.get(request);
		if (entry) entry.failed = request.failure()?.errorText ?? "failed";
	});
	return requests(page);
};

/** Every logged request so far, in order. */
export const requests = (page: Page): RequestEntry[] => {
	const entries = requestLogs.get(page);
	if (!entries)
		throw new Error(
			"no request log for this page — call trackRequests(page) before it navigates",
		);
	return [...entries.values()];
};

/** Reads a shipped data file through the site (the same bytes the app fetches). */
export const fetchData = async <T>(page: Page, url: string): Promise<T> => {
	const response = await page.request.get(url);
	expect(response.status(), `${url} is served`).toBe(200);
	return (await response.json()) as T;
};

const DETAIL_TILE = /^\/data\/detail\/(\d+)\/(\d+)\/(\d+)\.pbf$/;

/** The detail tiles the page requested (`/data/detail/<z>/<x>/<y>.pbf`), with the answer each got. */
export const tileRequests = (page: Page): TileRequest[] =>
	requests(page).flatMap((entry) => {
		const match = DETAIL_TILE.exec(entry.path);
		return match
			? [
					{
						...entry,
						z: Number(match[1]),
						x: Number(match[2]),
						y: Number(match[3]),
					},
				]
			: [];
	});

/** The transit line files the page requested (`/data/transit/…`). */
export const transitRequests = (page: Page) =>
	requests(page).filter((entry) => entry.path.startsWith("/data/transit/"));

/** The transit line file requests of one mode. */
export const transitRequestsFor = (
	page: Page,
	mode: "train" | "tram" | "bus",
) =>
	transitRequests(page).filter(
		(entry) => entry.path === `/data/transit/${mode}-lines.geojson`,
	);
