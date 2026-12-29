/**
 * Polite Wikimedia client for the media lane (Agent F, scripts/media).
 *
 * Shared by build-facts.mjs and build-photos.mjs, which run as separate
 * processes at the same time. Rules (docs/13-data-sources.md "check each
 * credit"; Wikimedia's User-Agent policy):
 *   - every request carries a descriptive User-Agent with a contact address
 *   - at most 4 requests per second across ALL media processes. Each process
 *     keeps its own requests ≥ 250 ms apart and also reads a shared
 *     timestamp log, so two pipelines running together stay under
 *     3 requests per rolling second (the margin covers the race between
 *     two processes reading the log at the same instant).
 *   - 429 / 5xx / network errors retry with exponential back-off and honour
 *     Retry-After; a 404 is a definitive answer, not an error.
 *
 * Plain Node 24, no dependencies.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..", "..", "..");

/** Project root path of a lane file (e.g. "public/media/facts.json"). */
export const lanePath = (rel) => path.join(ROOT, rel);

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function log(...args) {
	console.log(`[${new Date().toISOString()}]`, ...args);
}

export function readJson(rel) {
	return JSON.parse(readFileSync(lanePath(rel), "utf8"));
}

/** Writes pretty JSON with a trailing newline (the repo's data files style). */
export function writeJson(rel, data) {
	const abs = lanePath(rel);
	writeFileSync(abs, `${JSON.stringify(data, null, "\t")}\n`);
	return abs;
}

/**
 * Contact address for the User-Agent. Override with URBANICA_MEDIA_CONTACT
 * (an email) or URBANICA_MEDIA_UA (the whole string) when the project's
 * contact details change.
 */
export const USER_AGENT =
	process.env.URBANICA_MEDIA_UA ??
	`UrbanicaMediaBot/1.0 (https://github.com/assadigit/Urbanica; ${process.env.URBANICA_MEDIA_CONTACT ?? "urbanica@atomicmail.io"})`;

const API_HOSTS = Object.freeze({
	enwiki: "https://en.wikipedia.org",
	commons: "https://commons.wikimedia.org",
	wikidata: "https://www.wikidata.org",
});

/* ---- shared rate log ---- */

const RATE_LOG = process.env.URBANICA_MEDIA_RATE_LOG ?? path.join("/tmp", "urbanica-media-rate.log");
const MIN_OWN_GAP_MS = 250;
const MAX_PER_SECOND_SHARED = 3;
let lastOwnRequest = 0;

function recentTimestamps(now) {
	if (!existsSync(RATE_LOG)) return [];
	let text = "";
	try {
		text = readFileSync(RATE_LOG, "utf8");
	} catch {
		return [];
	}
	const out = [];
	for (const line of text.split("\n")) {
		if (!line) continue;
		const t = Number.parseInt(line, 10);
		if (Number.isFinite(t) && now - t < 1000) out.push(t);
	}
	return out;
}

function appendTimestamp(t) {
	try {
		appendFileSync(RATE_LOG, `${t}\n`);
	} catch {
		// a read-only /tmp only costs the cross-process margin
	}
}

/** Await before the next request so every media process together stays polite. */
export async function throttle() {
	for (;;) {
		const now = Date.now();
		const recent = recentTimestamps(now);
		if (recent.length >= MAX_PER_SECOND_SHARED) {
			await sleep(recent[0] + 1000 - now + 25);
			continue;
		}
		const ownGap = now - lastOwnRequest;
		if (ownGap < MIN_OWN_GAP_MS) await sleep(MIN_OWN_GAP_MS - ownGap);
		const t = Date.now();
		appendTimestamp(t);
		lastOwnRequest = t;
		return;
	}
}

/* ---- fetching ---- */

const RETRYABLE = new Set([403, 408, 429, 500, 502, 503, 504]);

/**
 * One HTTP request with retries. Resolves the Response when the status is
 * 2xx or 404 (the caller decides what a missing page means); retries the
 * retryable statuses and network errors with back-off.
 */
export async function politeFetch(url, { tries = 5, headers = {}, signal } = {}) {
	let lastError;
	for (let attempt = 1; attempt <= tries; attempt++) {
		await throttle();
		let response;
		try {
			response = await fetch(url, {
				headers: { "User-Agent": USER_AGENT, Accept: "application/json, image/*;q=0.8, */*;q=0.5", ...headers },
				redirect: "follow",
				signal,
			});
		} catch (error) {
			lastError = error;
			log(`network error ${error.message} for ${url}; attempt ${attempt}/${tries}`);
			await sleep(1500 * 2 ** (attempt - 1));
			continue;
		}
		if (response.ok || response.status === 404) return response;
		lastError = new Error(`HTTP ${response.status} for ${url}`);
		if (!RETRYABLE.has(response.status)) throw lastError;
		const retryAfter = Number.parseInt(response.headers.get("retry-after") ?? "", 10);
		const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : Math.min(30_000, 1500 * 2 ** (attempt - 1));
		log(`${lastError.message}; retrying in ${Math.round(waitMs / 1000)} s (attempt ${attempt}/${tries})`);
		await sleep(waitMs);
	}
	throw lastError ?? new Error(`request failed: ${url}`);
}

async function apiGet(host, params) {
	const query = new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params });
	const url = `${API_HOSTS[host]}/w/api.php?${query}`;
	for (let attempt = 1; attempt <= 4; attempt++) {
		const response = await politeFetch(url);
		if (response.status === 404) return { missing: true };
		const body = await response.json();
		// maxlag: the servers are busy — the documented client reaction is to retry
		if (body.error?.code === "maxlag") {
			log("maxlag, waiting 5 s");
			await sleep(5000);
			continue;
		}
		return body;
	}
	throw new Error(`maxlag persisted for ${url}`);
}

/** Wikipedia article as raw wikitext + rendered HTML. `title` follows redirects. */
export async function parseArticle(title) {
	const body = await apiGet("enwiki", { action: "parse", page: title, prop: "wikitext|text", redirects: "1" });
	if (body.error) {
		return { missing: body.error.code === "missingtitle" || body.error.code === "missingrev", error: body.error, title };
	}
	const { parse } = body;
	return { title: parse.title, pageId: parse.pageid, wikitext: parse.wikitext, html: parse.text };
}

/**
 * Page image names for many article titles in one request (the API takes
 * up to 50). Resolves a Map of the requested title → the file name (without
 * "File:"), or null when the page is missing / redirect / has no image.
 * Redirects are followed by the API and reported through `redirects`.
 */
export async function pageImages(titles) {
	const body = await apiGet("enwiki", {
		action: "query",
		titles: titles.join("|"),
		prop: "pageimages",
		piprop: "name",
		pilimit: "50",
		redirects: "1",
	});
	if (body.error) throw new Error(`pageimages: ${JSON.stringify(body.error)}`);
	const query = body.query ?? {};
	// requested → normalized → redirect target
	const resolved = new Map(titles.map((t) => [t, t]));
	for (const { from, to } of query.normalized ?? []) {
		for (const [k, v] of resolved) if (v === from) resolved.set(k, to);
	}
	for (const { from, to } of query.redirects ?? []) {
		for (const [k, v] of resolved) if (v === from) resolved.set(k, to);
	}
	const byTitle = new Map((query.pages ?? []).map((p) => [p.title, p]));
	const out = new Map();
	for (const requested of titles) {
		const page = byTitle.get(resolved.get(requested));
		out.set(
			requested,
			page === undefined || page.missing === true ? null : typeof page.pageimage === "string" ? page.pageimage : null,
		);
	}
	return out;
}

/**
 * Commons image information for many files in one request (≤ 50 names,
 * without "File:"). `width` is the thumbnail width asked from the API.
 * Each entry: { title, url, descriptionurl, width, height, thumburl, size,
 * mime, extmetadata }. Missing files map to null.
 */
export async function imageInfo(fileNames, width = 1280) {
	const body = await apiGet("commons", {
		action: "query",
		titles: fileNames.map((f) => `File:${f}`).join("|"),
		prop: "imageinfo",
		iiprop: "url|size|mime|extmetadata",
		iiurlwidth: String(width),
	});
	if (body.error) throw new Error(`imageinfo: ${JSON.stringify(body.error)}`);
	// The API normalises underscoresd titles to spaces; match on the normalised name.
	const norm = (title) => title.replaceAll("_", " ");
	const byTitle = new Map((body.query?.pages ?? []).map((p) => [norm(p.title.replace(/^File:/, "")), p]));
	const out = new Map();
	for (const name of fileNames) {
		const page = byTitle.get(norm(name));
		const info = page?.imageinfo?.[0];
		if (!info) {
			out.set(name, null);
			continue;
		}
		const meta = {};
		for (const [key, value] of Object.entries(info.extmetadata ?? {})) meta[key] = typeof value?.value === "string" ? value.value : "";
		out.set(name, {
			title: page.title.replace(/^File:/, ""),
			url: info.url,
			descriptionurl: info.descriptionurl,
			width: info.width,
			height: info.height,
			thumburl: info.thumburl ?? null,
			size: info.size,
			mime: info.mime,
			extmetadata: meta,
		});
	}
	return out;
}

/**
 * Thumbnail widths Wikimedia actually renders (checked 2026-12-29: 320, 400,
 * 480, 640, 800, 1024, 1080 and 1440 return HTTP 400; 500, 960, 1280 and
 * 1920 are served). A request for another width is snapped to the nearest one.
 */
export const THUMB_WIDTHS = Object.freeze([500, 960, 1280, 1920]);

export const snapThumbWidth = (width) =>
	THUMB_WIDTHS.reduce((best, w) => (Math.abs(w - width) < Math.abs(best - width) ? w : best), THUMB_WIDTHS[0]);

/** The directory of a file's thumbnails: derived from the original URL ("thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/<name>"). */
function thumbDir(info) {
	const m = /^(https:\/\/[^/]+\/wikipedia\/commons)\/(\w\/\w\w\/[^/?]+)/.exec(info.url.split("?")[0]);
	if (m) return `https://thumb.wikimedia.org/wikipedia/commons/thumb/${m[2]}`;
	return null;
}

/**
 * The thumbnail URL for another width of the same file. `info.thumburl` is the
 * API's URL for the width that was asked for; when the original is narrower
 * than that width the API returns the original URL, so the thumbnail
 * directory is derived from the original URL instead. The width is snapped to
 * one Wikimedia renders.
 */
export function thumbAt(info, width) {
	const wanted = snapThumbWidth(width);
	const thumb = (info.thumburl ?? "").split("?")[0];
	const m = /^(.*)\/(\d+)px-([^/?]+)/.exec(thumb);
	const dir = m ? m[1] : thumbDir(info);
	const name = m?.[3] ?? info.url.split("?")[0].split("/").pop();
	if (!dir || !name) return info.url.split("?")[0];
	if (name.endsWith(".svg.png") || name.endsWith(".svg.jpg")) return `${dir}/${wanted}px-${name}`;
	if (name.endsWith(".svg")) return `${dir}/lossy-page1-${wanted}px-${name}.jpg`;
	return `${dir}/${wanted}px-${name}`;
}

/** Thumbnail URL without the API's tracking parameters. */
export const cleanUrl = (url) => url.split("?")[0];

/** File members of a Commons category (names without "File:"), for the manual photo choice. */
export async function categoryFiles(categoryName, { limit = 200 } = {}) {
	const body = await apiGet("commons", {
		action: "query",
		list: "categorymembers",
		cmtitle: categoryName,
		cmtype: "file",
		cmlimit: String(limit),
	});
	if (body.error) return { files: [], error: body.error };
	return { files: (body.query?.categorymembers ?? []).map((m) => m.title.replace(/^File:/, "")), error: null };
}

/**
 * Wikidata item ids (Q…) of many Wikipedia titles in one request (≤ 50;
 * callers batch):
 * a Map of the requested title → the id, or null when the page is missing
 * or has no item. Redirects are followed like pageImages does.
 */
export async function wikibaseItems(titles) {
	const body = await apiGet("enwiki", {
		action: "query",
		titles: titles.join("|"),
		prop: "pageprops",
		ppprop: "wikibase_item",
		redirects: "1",
	});
	if (body.error) throw new Error(`pageprops: ${JSON.stringify(body.error)}`);
	const query = body.query ?? {};
	const resolved = new Map(titles.map((t) => [t, t]));
	for (const { from, to } of [...(query.normalized ?? []), ...(query.redirects ?? [])]) {
		for (const [k, v] of resolved) if (v === from) resolved.set(k, to);
	}
	const byTitle = new Map((query.pages ?? []).map((p) => [p.title, p]));
	const out = new Map();
	for (const requested of titles) {
		const page = byTitle.get(resolved.get(requested));
		out.set(requested, page?.pageprops?.wikibase_item ?? null);
	}
	return out;
}

/**
 * The Commons category (P373) of many Wikidata items in one request
 * (≤ 50 ids): a Map of the id → the category name without "Category:", or
 * null when the item has none.
 */
export async function commonsCategories(itemIds) {
	const body = await apiGet("wikidata", {
		action: "wbgetentities",
		ids: itemIds.join("|"),
		props: "claims",
		languages: "en",
	});
	if (body.error) throw new Error(`wbgetentities: ${JSON.stringify(body.error)}`);
	const out = new Map();
	for (const id of itemIds) {
		const claims = body.entities?.[id]?.claims?.P373;
		const value = claims?.[0]?.mainsnak?.datavalue?.value;
		out.set(id, typeof value === "string" && value ? value : null);
	}
	return out;
}

/**
 * Commons full-text search over file pages (namespace File): the names
 * (without "File:") of the best `limit` matches of `term`. The search
 * backend answers "cirrussearch-too-busy-error" under load; the call
 * waits `busyWaitMs` (growing) and tries again up to `tries` times, and
 * resolves { files, error } — an error only when it stayed busy.
 */
export async function commonsSearch(
	term,
	{ limit = 50, tries = 8, busyWaitMs = 4_000 } = {},
) {
	const url = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
		action: "query",
		list: "search",
		srsearch: term,
		srnamespace: "6",
		srlimit: String(limit),
		format: "json",
		formatversion: "2",
		maxlag: "5",
	})}`;
	for (let attempt = 1; attempt <= tries; attempt++) {
		const body = await (await politeFetch(url)).json();
		if (body.error?.code === "cirrussearch-too-busy-error") {
			log(`commons search busy (${attempt}/${tries}): ${term}`);
			await sleep(busyWaitMs * attempt);
			continue;
		}
		if (body.error) return { files: [], error: body.error };
		return {
			files: (body.query?.search ?? []).map((m) => m.title.replace(/^File:/, "")),
			error: null,
		};
	}
	return { files: [], error: { code: "cirrussearch-too-busy-error" } };
}
export async function download(url, rel) {
	const response = await politeFetch(url, { headers: { Accept: "image/*,*/*;q=0.5" } });
	if (response.status === 404) return { ok: false, status: 404, rel };
	const buffer = Buffer.from(await response.arrayBuffer());
	const abs = lanePath(rel);
	writeFileSync(abs, buffer);
	return { ok: true, status: response.status, rel, bytes: buffer.length, mime: response.headers.get("content-type") };
}

/** Removes HTML tags and collapses whitespace (Commons extmetadata values carry HTML). */
export function stripHtml(value) {
	return value
		.replace(/<style[\s\S]*?<\/style>/gi, "")
		.replace(/<[^>]+>/g, "")
		.replace(/&amp;/g, "&")
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&nbsp;/g, " ")
		.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
		.replace(/\s+/g, " ")
		.trim();
}
