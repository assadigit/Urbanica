// ArcGIS FeatureServer fetch with a completeness proof (Agent A, geographic build).
// Plain Node, no dependencies. Two output formats:
//   "geojson" — the server converts to GeoJSON (production path);
//   "json"    — Esri JSON (independent reference path), converted by esriToGeojson.
// Proof per query: the service's own count (returnCountOnly) must equal the
// number of features received, OBJECTIDs must be unique across pages, and the
// last page must not carry the transfer-limit flag (`exceededTransferLimit`,
// singular — the field name this service returns; the plural spelling is
// checked too in case a future release renames it).
import { log, sleep, fetchWithRetry } from "./shared.mjs";

const envelopeParam = (e) =>
	`&geometry=${encodeURIComponent(JSON.stringify({ xmin: e[0], ymin: e[1], xmax: e[2], ymax: e[3], spatialReference: { wkid: 4326 } }))}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects`;

const exceeded = (page) =>
	page.exceededTransferLimit ??
	page.exceededTransferLimits ??
	page.properties?.exceededTransferLimit ??
	page.properties?.exceededTransferLimits ??
	false;

/**
 * Fetch every feature matching `where` (optionally intersecting `envelope`).
 * Pages with resultOffset in OBJECTID order. Throws on any proof failure.
 */
export async function fetchLayerComplete({
	url,
	where = "1=1",
	outFields = "*",
	envelope = null,
	format = "geojson",
	maxPageSize = 2000,
	limit = 0,
	label = "layer",
}) {
	const base = `${url}?where=${encodeURIComponent(where)}&outFields=${encodeURIComponent(outFields)}&outSR=4326&f=${format}${envelope ? envelopeParam(envelope) : ""}`;
	const retrievedAt = new Date().toISOString();

	const countRes = await fetchWithRetry(`${base}&returnCountOnly=true`);
	const countJson = await countRes.json();
	if (countJson.error)
		throw new Error(
			`${label}: ArcGIS error on count: ${JSON.stringify(countJson.error)}`,
		);
	const expected = Number(countJson.count ?? countJson.properties?.count);
	if (!Number.isInteger(expected) || expected < 0)
		throw new Error(
			`${label}: unexpected count response ${JSON.stringify(countJson).slice(0, 200)}`,
		);

	const features = [];
	const pages = [];
	let offset = 0;
	for (;;) {
		const pageUrl = `${base}&resultOffset=${offset}&resultRecordCount=${maxPageSize}&orderByFields=OBJECTID`;
		const res = await fetchWithRetry(pageUrl);
		const page = await res.json();
		if (page.error)
			throw new Error(
				`${label}: ArcGIS error ${page.error.code}: ${JSON.stringify(page.error.details ?? page.error.message)}`,
			);
		const pageFeatures = page.features;
		if (!Array.isArray(pageFeatures))
			throw new Error(
				`${label}: unexpected response: ${JSON.stringify(page).slice(0, 300)}`,
			);
		features.push(...pageFeatures);
		const flag = exceeded(page);
		pages.push({
			offset,
			received: pageFeatures.length,
			exceededTransferLimit: flag === true,
		});
		log(
			`${label}: page offset ${offset} got ${pageFeatures.length} (total ${features.length}/${expected})${flag === true ? " [transfer limit flag set]" : ""}`,
		);
		if (pageFeatures.length < maxPageSize) {
			if (flag === true)
				throw new Error(
					`${label}: last page carries exceededTransferLimit=true with ${pageFeatures.length} < ${maxPageSize} features`,
				);
			break;
		}
		offset += maxPageSize;
		await sleep(400);
	}

	const received = features.length;
	const ids = features.map((f) =>
		format === "geojson" ? f.properties?.OBJECTID : f.attributes?.OBJECTID,
	);
	const uniqueObjectIds = new Set(ids).size;
	const pfis = features
		.map((f) => (format === "geojson" ? f.properties?.pfi : f.attributes?.pfi))
		.filter((v) => v != null);
	const uniquePfi = new Set(pfis).size;

	const proof = {
		format,
		where,
		envelope,
		maxRecordCountRequested: maxPageSize,
		countReportedByService: expected,
		received,
		uniqueObjectIds,
		uniquePfi,
		duplicateObjectIds: received - uniqueObjectIds,
		duplicatePfi: pfis.length - uniquePfi,
		pages: pages.length,
		pageLog: pages,
		complete:
			received === expected &&
			uniqueObjectIds === received &&
			pages.at(-1).exceededTransferLimit === false,
	};
	if (!proof.complete)
		throw new Error(
			`${label}: completeness proof failed ${JSON.stringify(proof)}`,
		);
	log(
		`${label}: ${received} features, ${pages.length} page(s), count matches, OBJECTIDs unique, pfi duplicates ${proof.duplicatePfi}`,
	);

	const limited = limit > 0 ? features.slice(0, limit) : features;
	return {
		features: limited,
		proof,
		retrievedAt,
		retrievedAtEnd: new Date().toISOString(),
		truncated: limited.length !== received,
	};
}

/** Layer metadata (`?f=json`) — name, fields, maxRecordCount, editingInfo. */
export async function fetchLayerMeta(url) {
	const metaUrl = url.replace(/\/query$/, "");
	const retrievedAt = new Date().toISOString();
	const res = await fetchWithRetry(`${metaUrl}?f=json`);
	const meta = await res.json();
	if (meta.error)
		throw new Error(`layer meta error ${JSON.stringify(meta.error)}`);
	return {
		retrievedAt,
		id: meta.id,
		name: meta.name,
		geometryType: meta.geometryType,
		spatialReference: meta.spatialReference,
		maxRecordCount: meta.maxRecordCount,
		supportsPagination:
			meta.advancedQueryCapabilities?.supportsPagination ?? null,
		supportsOrderBy: meta.advancedQueryCapabilities?.supportsOrderBy ?? null,
		sourceLastEditDate: meta.editingInfo?.lastEditDate
			? new Date(meta.editingInfo.lastEditDate).toISOString()
			: null,
		fields: (meta.fields ?? []).map((f) => ({ name: f.name, type: f.type })),
	};
}

/** Esri JSON features (rings) -> GeoJSON features. Holes are found by ring containment, not orientation. */
export function esriToGeojson(esriFeatures, idField = "OBJECTID") {
	const inRing = (pt, ring) => {
		let inside = false;
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			const [xi, yi] = ring[i],
				[xj, yj] = ring[j];
			if (
				yi > pt[1] !== yj > pt[1] &&
				pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi
			)
				inside = !inside;
		}
		return inside;
	};
	const ringArea = (ring) => {
		let a = 0;
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
			a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
		return Math.abs(a / 2);
	};
	return esriFeatures.map((f) => {
		const attributes = { ...(f.attributes ?? {}) };
		if (f.geometry == null || !Array.isArray(f.geometry.rings))
			return { type: "Feature", properties: attributes, geometry: null };
		const rings = f.geometry.rings.map((ring, index) => ({
			ring,
			index,
			area: ringArea(ring),
		}));
		rings.sort((a, b) => b.area - a.area);
		const depth = rings.map(() => 0);
		for (let i = 0; i < rings.length; i++)
			for (let j = 0; j < i; j++) {
				if (inRing(rings[i].ring[0], rings[j].ring)) depth[i]++;
			}
		const polygons = [];
		const outers = []; // every polygon opened so far, in order
		rings.forEach((r, i) => {
			if (depth[i] % 2 === 0) {
				const poly = [r.ring];
				polygons.push(poly);
				outers.push({ poly, ring: r.ring });
			} else {
				// a hole belongs to the smallest ring containing it: the most recently opened outer that contains it
				const owner = [...outers]
					.reverse()
					.find((o) => inRing(r.ring[0], o.ring));
				(owner ? owner.poly : polygons.at(-1)).push(r.ring);
			}
		});
		const geometry =
			polygons.length === 1
				? { type: "Polygon", coordinates: polygons[0] }
				: { type: "MultiPolygon", coordinates: polygons };
		return {
			type: "Feature",
			id: attributes[idField],
			properties: attributes,
			geometry,
		};
	});
}

/**
 * One ArcGIS paging loop (a5-pipeline-kernel) for the five fetchers the
 * recon counted (inventory §3: fetchLayerComplete, shared.arcgisGeojson,
 * walkability's arcgisFeatures, land-use's fetchZones, seifa's
 * fetchVictorianRows). The caller owns the query — `url` plus `params`
 * (object or URLSearchParams) carried through verbatim, so every caller
 * keeps today's exact request parameters; this loop owns only the three
 * paging parameters it appends: resultOffset, resultRecordCount and
 * orderByFields (`null` omits the last — shared.arcgisGeojson's no-ordering
 * semantics; a short page under a transfer-limit flag is then the server's
 * row order to answer for, exactly as today).
 *
 * The observed stop rules, chosen per call:
 *   "shortPage"             — a page shorter than maxPageSize ends the walk
 *                             (fetchLayerComplete, arcgisGeojson, fetchZones);
 *   "shortPageWithoutFlag"  — a short page WITHOUT exceededTransferLimit ends
 *                             it; a flagged short page continues (walkability's
 *                             arcgisFeatures);
 *   "noFlag"                — any page without exceededTransferLimit ends it,
 *                             even a full one (seifa's ABS service).
 * `advance` is "pageSize" (resultOffset += maxPageSize — four of the five)
 * or "received" (+= features received — arcgisFeatures). A zero-length page
 * always ends the walk: a server flag that never clears must not turn into
 * an infinite loop (arcgisFeatures' guard, generalised).
 *
 * Returns { features, pageLog } — pageLog is fetchLayerComplete's per-page
 * proof shape [{ offset, received, exceededTransferLimit }], so its migration
 * can keep its completeness proof verbatim. `fetchJson(url)` defaults to
 * fetchWithRetry + res.json(); a caller needing headers or a bare fetch
 * (seifa) passes its own. No existing fetcher calls this yet; they keep
 * their own loops until their split PRs migrate them.
 */
const QUERY_PAGE_STOP_RULES = {
	// one signature for all three rules (the loop calls them uniformly);
	// the parameters a rule does not use are named with the `_` prefix
	shortPage: (received, maxPageSize, _flag) => received < maxPageSize,
	shortPageWithoutFlag: (received, maxPageSize, flag) =>
		received < maxPageSize && !flag,
	noFlag: (_received, _maxPageSize, flag) => !flag,
};

export async function queryPages({
	url,
	params = {},
	maxPageSize = 2000,
	orderByFields = "OBJECTID",
	advance = "pageSize",
	stop = "shortPage",
	pageSleepMs = 400,
	fetchJson = null,
	onPage = null,
}) {
	const stopRule = QUERY_PAGE_STOP_RULES[stop];
	if (!stopRule)
		throw new Error(`queryPages: unknown stop rule ${JSON.stringify(stop)}`);
	if (advance !== "pageSize" && advance !== "received")
		throw new Error(
			`queryPages: unknown advance rule ${JSON.stringify(advance)}`,
		);
	const search =
		params instanceof URLSearchParams ? params : new URLSearchParams(params);
	const getJson = fetchJson ?? defaultFetchJson;
	const features = [];
	const pageLog = [];
	let offset = 0;
	for (;;) {
		search.set("resultOffset", String(offset));
		search.set("resultRecordCount", String(maxPageSize));
		if (orderByFields !== null) search.set("orderByFields", orderByFields);
		const page = await getJson(`${url}?${search}`);
		if (page.error)
			throw new Error(
				`ArcGIS error ${page.error.code}: ${JSON.stringify(page.error.details ?? page.error.message)}`,
			);
		const pageFeatures = page.features;
		if (!Array.isArray(pageFeatures))
			throw new Error(
				`Unexpected ArcGIS response: ${JSON.stringify(page).slice(0, 300)}`,
			);
		features.push(...pageFeatures);
		const flag = exceeded(page) === true;
		pageLog.push({
			offset,
			received: pageFeatures.length,
			exceededTransferLimit: flag,
		});
		onPage?.(pageLog.at(-1), features.length);
		if (pageFeatures.length === 0) break;
		if (stopRule(pageFeatures.length, maxPageSize, flag)) break;
		offset += advance === "received" ? pageFeatures.length : maxPageSize;
		await sleep(pageSleepMs);
	}
	return { features, pageLog };
}

async function defaultFetchJson(url) {
	const res = await fetchWithRetry(url);
	return res.json();
}
