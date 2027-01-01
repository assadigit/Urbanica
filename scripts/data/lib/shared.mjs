// Shared helpers for the Urbanica data pipeline (Agent B).
// Plain Node, no dependencies: read/write JSON, sleep, run commands.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
export const CONFIG = readJson("config/city.json");

export function readJson(rel) {
	return JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));
}

export function writeJson(rel, data) {
	const abs = path.join(ROOT, rel);
	mkdirSync(path.dirname(abs), { recursive: true });
	writeFileSync(abs, `${JSON.stringify(data)}\n`);
	return abs;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function log(...args) {
	console.log(`[${new Date().toISOString()}]`, ...args);
}

/** Fetch with retries (needed: DEECA and OSM rate-limit bursts). */
export async function fetchWithRetry(
	url,
	{ tries = 4, waitMs = 8000, headers } = {},
) {
	let lastErr;
	for (let i = 0; i < tries; i++) {
		try {
			const res = await fetch(url, { headers, redirect: "follow" });
			if (res.ok) return res;
			lastErr = new Error(`HTTP ${res.status} for ${url}`);
			// 429/5xx: wait longer each time
			if (res.status !== 429 && res.status < 500) throw lastErr;
		} catch (e) {
			lastErr = e;
		}
		await sleep(waitMs * (i + 1));
	}
	throw lastErr;
}

/**
 * Query an ArcGIS FeatureServer layer into a plain GeoJSON FeatureCollection.
 * Pages with resultOffset until exhausted. Output in WGS84.
 */
export async function arcgisGeojson({
	url,
	where = "1=1",
	outFields = "*",
	envelope,
	maxPageSize = 2000,
}) {
	const features = [];
	let offset = 0;
	const params = new URLSearchParams({
		where,
		outFields,
		f: "geojson",
		outSR: "4326",
		resultRecordCount: String(maxPageSize),
	});
	if (envelope) {
		params.set(
			"geometry",
			JSON.stringify({
				xmin: envelope[0],
				ymin: envelope[1],
				xmax: envelope[2],
				ymax: envelope[3],
				spatialReference: { wkid: 4326 },
			}),
		);
		params.set("geometryType", "esriGeometryEnvelope");
		params.set("inSR", "4326");
		params.set("spatialRel", "esriSpatialRelIntersects");
	}
	for (;;) {
		params.set("resultOffset", String(offset));
		const res = await fetchWithRetry(`${url}?${params}`);
		const page = await res.json();
		if (page.error)
			throw new Error(
				`ArcGIS error ${page.error.code}: ${JSON.stringify(page.error.details)}`,
			);
		if (!Array.isArray(page.features))
			throw new Error(
				`Unexpected ArcGIS response: ${JSON.stringify(page).slice(0, 300)}`,
			);
		features.push(...page.features);
		log(
			`fetched ${features.length} features (page offset ${offset}, got ${page.features.length})`,
		);
		if (page.features.length < maxPageSize) break;
		offset += maxPageSize;
		await sleep(400);
	}
	return { type: "FeatureCollection", features };
}

/**
 * Run the mapshaper CLI over named inputs; return parsed GeoJSON.
 * The FIRST input is the layer commands transform; extra inputs are
 * referenceable in args by their `<name>.geojson` basename (cwd is the temp dir).
 * The temp dir is removed in a finally (a5-pipeline-kernel: it used to leak
 * one /tmp/urbanica-mapshaper-<pid> dir per call — recon inventory §4).
 */
export function mapshaperJson(inputs, args, outOpts = {}) {
	const dir = path.join("/tmp", `urbanica-mapshaper-${process.pid}`);
	mkdirSync(dir, { recursive: true });
	const cli = path.join(ROOT, "node_modules", ".bin", "mapshaper");
	const [[mainName, mainJson], ...masks] = Object.entries(inputs);
	const mainPath = path.join(dir, `${mainName}.geojson`);
	writeFileSync(mainPath, JSON.stringify(mainJson));
	for (const [name, json] of masks)
		writeFileSync(path.join(dir, `${name}.geojson`), JSON.stringify(json));
	const out = path.join(dir, "output.geojson");
	const outFlags = [
		"format=geojson",
		...Object.entries(outOpts).map(([k, v]) => `${k}=${v}`),
	];
	try {
		execFileSync(
			process.execPath,
			[cli, `${mainName}.geojson`, ...args, "-o", out, ...outFlags],
			{ cwd: dir, stdio: "pipe" },
		);
		return JSON.parse(readFileSync(out, "utf8"));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

/**
 * Parse an OSM main-API /map XML document into nodes and ways with their tags.
 * Correct on the subtlety that displaced a station in the first stations
 * build: a self-closing <node .../> followed by a paired <node ...>…</node>.
 * A naive "<node id=…[^>]*?>(…)…</node>" regex attaches the paired node's
 * tags to the self-closing node's id, silently relocating the feature to a
 * nearby node's coordinates. An opening tag is only a container when it does
 * NOT end in "/". Relations are not parsed (this pipeline keeps nodes and
 * ways only, like the stations build).
 */
export function parseOsmXml(xml) {
	const nodes = new Map(); // id -> [lon, lat]
	const nodeTags = new Map(); // id -> tags, only nodes that carry tags
	for (const m of xml.matchAll(/<node id="(\d+)"([^>]*)>/g)) {
		const attrs = m[2];
		const lat = / lat="([-\d.]+)"/.exec(attrs)?.[1];
		const lon = / lon="([-\d.]+)"/.exec(attrs)?.[1];
		if (lat && lon)
			nodes.set(m[1], [Number.parseFloat(lon), Number.parseFloat(lat)]);
		if (attrs.endsWith("/")) continue; // self-closing node: no tags
		const bodyEnd = xml.indexOf("</node>", m.index + m[0].length);
		if (bodyEnd < 0) continue;
		const tags = tagMap(xml.slice(m.index + m[0].length, bodyEnd));
		if (Object.keys(tags).length) nodeTags.set(m[1], tags);
	}
	const ways = []; // { id, nds: [nodeId], tags }
	for (const m of xml.matchAll(/<way id="(\d+)"([^>]*)>/g)) {
		if (m[2].endsWith("/")) continue;
		const bodyEnd = xml.indexOf("</way>", m.index + m[0].length);
		if (bodyEnd < 0) continue;
		const body = xml.slice(m.index + m[0].length, bodyEnd);
		const nds = [...body.matchAll(/<nd ref="(\d+)"\/>/g)].map((n) => n[1]);
		const tags = tagMap(body);
		ways.push({ id: m[1], nds, tags });
	}
	return { nodes, nodeTags, ways };
}

function tagMap(body) {
	const tags = {};
	for (const t of body.matchAll(/<tag k="([^"]+)" v="([^"]*)"/g))
		tags[t[1]] = decodeXmlEntities(t[2]);
	return tags;
}

/** Decode the XML predefined entities and numeric character references in a tag value. */
function decodeXmlEntities(value) {
	if (!value.includes("&")) return value;
	return value
		.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
			String.fromCodePoint(Number.parseInt(hex, 16)),
		)
		.replace(/&#(\d+);/g, (_, dec) =>
			String.fromCodePoint(Number.parseInt(dec, 10)),
		)
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&amp;/g, "&"); // last, so a doubly-escaped "&amp;lt;" stays "&lt;"
}

// ---- small geometry helpers (WGS84 lon/lat, degrees) ----

export function bboxOf(fc) {
	let xmin = Infinity,
		ymin = Infinity,
		xmax = -Infinity,
		ymax = -Infinity;
	const walk = (coords) => {
		for (let i = 0; i < coords.length; i++) {
			const c = coords[i];
			if (typeof c[0] === "number") {
				if (c[0] < xmin) xmin = c[0];
				if (c[0] > xmax) xmax = c[0];
				if (c[1] < ymin) ymin = c[1];
				if (c[1] > ymax) ymax = c[1];
			} else walk(c);
		}
	};
	for (const f of fc.features) if (f.geometry) walk(f.geometry.coordinates);
	return [xmin, ymin, xmax, ymax];
}

export function centroidOfPolygon(rings) {
	// simple planar centroid on the outer ring in lon/lat space; fine at city scale
	const r = rings[0];
	let a = 0,
		cx = 0,
		cy = 0;
	for (let i = 0; i < r.length - 1; i++) {
		const [x, y] = r[i],
			[x2, y2] = r[i + 1];
		const f = x * y2 - x2 * y;
		a += f;
		cx += (x + x2) * f;
		cy += (y + y2) * f;
	}
	if (a === 0) return r[0].slice();
	a *= 0.5;
	return [cx / (6 * a), cy / (6 * a)];
}

export function pointInPolygons(point, polygons) {
	// ray casting against a list of GeoJSON Polygon/MultiPolygon geometries
	const [x, y] = point;
	const inRing = (ring) => {
		let inside = false;
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			const xi = ring[i][0],
				yi = ring[i][1],
				xj = ring[j][0],
				yj = ring[j][1];
			if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
				inside = !inside;
		}
		return inside;
	};
	for (const g of polygons) {
		if (!g) continue;
		if (g.type === "Polygon") {
			if (inRing(g.coordinates[0])) return true;
		} else if (g.type === "MultiPolygon") {
			for (const p of g.coordinates) if (inRing(p[0])) return true;
		}
	}
	return false;
}

/** approximate area in m² of a GeoJSON polygon (Web-Mercator-ish local scale) */
export function areaM2(geometry) {
	const R = 6378137;
	const rad = Math.PI / 180;
	const ringArea = (ring) => {
		let a = 0;
		for (let i = 0; i < ring.length - 1; i++) {
			const [λ1, φ1] = ring[i],
				[λ2, φ2] = ring[i + 1];
			a += (λ2 - λ1) * rad * (2 + Math.sin(φ1 * rad) + Math.sin(φ2 * rad));
		}
		return Math.abs((a * R * R) / 2);
	};
	const outer =
		geometry.type === "Polygon"
			? [geometry.coordinates[0]]
			: geometry.coordinates.map((p) => p[0]);
	return outer.reduce((s, ring) => s + ringArea(ring), 0);
}
