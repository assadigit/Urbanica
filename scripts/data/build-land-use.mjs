/**
 * Build public/data/land-use.json — land-use character by suburb.
 *
 * Source: Vicmap Planning, Planning Scheme Zone Polygon (PLAN_ZONE),
 * Department of Transport and Planning, Victoria. CC BY 4.0, updated
 * weekly. Dataset page:
 * https://discover.data.vic.gov.au/dataset/vicmap-planning-planning-scheme-zone-polygon
 * The queryable ArcGIS FeatureServer mirror below is the same service
 * scripts/context/build-context.mjs uses for Activity Centre Zones;
 * the vicmap.land.vic.gov.au MapServer named on the dataset page does
 * not support query operations.
 *
 * Method: fetch every zone polygon in the 31 metropolitan LGAs plus
 * the Port of Melbourne planning scheme (lga_code 998 — the port land
 * inside Melbourne/Hobsons Bay localities is zoned under that scheme,
 * not a council scheme, so including it fills the port gap from the
 * same authoritative source; no OSM fill is needed) and Macedon
 * Ranges (lga_code 339 — Gisborne's published polygon is only the
 * 0.02% boundary-discrepancy part of that locality, and those parts
 * lie in Macedon Ranges, zoned RCZ3; fetching only the 31 councils
 * left Gisborne with no zone at all, reading "Mostly other" 100%).
 * Each zone code
 * is mapped to a character category (ZONE_CATEGORIES below; the
 * script fails on any unmapped code rather than dropping it).
 * Mixed-use and precinct zones (MUZ, PDZ, PRZ) are split 50/50
 * between residential and commercial (owner-approved default).
 * Zones are intersected with the published suburb polygons
 * (public/data/suburbs.geojson, simplified for display) at build
 * time with mapshaper's polygon union, in EPSG:7855 metres, and the
 * piece areas are summed per suburb and category. Land inside a
 * suburb with no zone polygon (roads, water, unzoned) counts as
 * "other", so shares sum to 100% of the suburb polygon.
 *
 * Planning zones are permitted use, not observed use — the UI says so.
 *
 * Run: node scripts/data/build-land-use.mjs [--use-cache]
 * The raw download is cached in node_modules/.cache/urbanica-land-use/
 * (outside the committed data, like the GTFS cache); a plain run
 * always re-downloads the latest weekly zones, --use-cache reuses
 * the cached download for iteration.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { esriToGeojson } from "./lib/arcgis.mjs";
import { CRS, planarAreaM2, projectToM } from "./lib/geo.mjs";
import { ROOT, fetchWithRetry, log, readJson, sleep } from "./lib/shared.mjs";

const SERVICE =
	"https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Planning/FeatureServer/3";
const DATASET_PAGE =
	"https://discover.data.vic.gov.au/dataset/vicmap-planning-planning-scheme-zone-polygon";
const CACHE_DIR = path.join(ROOT, "node_modules", ".cache", "urbanica-land-use");
const USE_CACHE = process.argv.includes("--use-cache");

/**
 * Planning schemes fetched beyond the 31 metropolitan councils:
 * 998 Port of Melbourne, 339 Macedon Ranges (Gisborne's published
 * boundary-discrepancy parts). The fetch scope must cover every
 * published suburb polygon part, not only the 31 councils.
 */
export const EXTRA_LGA_CODES = ["998", "339"];

/**
 * Zone-code base (schedule number stripped, e.g. GRZ1 -> GRZ) to
 * character category. Every code the service returns for the 31
 * LGAs + the extra schemes above must appear here; anything else
 * fails the build. "mixed" is split 50/50 residential/commercial.
 */
export const ZONE_CATEGORIES = {
	// Residential
	GRZ: "residential", // General Residential
	NRZ: "residential", // Neighbourhood Residential
	RGZ: "residential", // Residential Growth
	LDRZ: "residential", // Low Density Residential
	TZ: "residential", // Township
	HCTZ: "residential", // Housing Choice and Transport
	RLZ: "residential", // Rural Living
	R1Z: "residential", // legacy Residential 1 (now General Residential)
	// Commercial / city-like
	C1Z: "commercial", // Commercial 1
	C2Z: "commercial", // Commercial 2
	ACZ: "commercial", // Activity Centre
	CCZ: "commercial", // Capital City
	DZ: "commercial", // Docklands
	B1Z: "commercial", // legacy Business 1
	B2Z: "commercial", // legacy Business 2
	B3Z: "commercial", // legacy Business 3
	B4Z: "commercial", // legacy Business 4
	B5Z: "commercial", // legacy Business 5
	// Mixed-use / precinct: split evenly (owner-approved for MUZ)
	MUZ: "mixed", // Mixed Use
	PDZ: "mixed", // Priority Development
	PRZ: "mixed", // Precinct (Suburban Rail Loop precincts)
	CDZ: "mixed", // Comprehensive Development (schedules range from
	// residential estates — Sandhurst is 98.5% CDZ1 — to city precincts,
	// so it is split like MUZ rather than counted as commercial)
	// Green / open space
	PPRZ: "green", // Public Park and Recreation
	PCRZ: "green", // Public Conservation and Resource
	UFZ: "green", // Urban Floodway (waterway/floodway open space)
	// Industrial / port
	IN1Z: "industrial",
	IN2Z: "industrial",
	IN3Z: "industrial",
	PZ: "industrial", // Port Zone
	// Rural (kept separate from green: farming/green-wedge land)
	FZ: "rural", // Farming
	GWZ: "rural", // Green Wedge
	GWAZ: "rural", // Green Wedge A
	RCZ: "rural", // Rural Conservation
	RAZ: "rural", // Rural Activity
	// Other: public/special use, future urban, transport, Commonwealth
	PUZ: "other", // Public Use (schools, hospitals, utilities…)
	SUZ: "other", // Special Use (airports, racecourses…)
	UGZ: "other", // Urban Growth (future urban, not yet developed)
	TRZ: "other", // Transport (roads/rail corridors)
	CA: "other", // Commonwealth land not controlled by a planning scheme
};

export const CATEGORIES = ["residential", "commercial", "green", "industrial", "rural", "other"];

export const zoneCategory = (zoneCode) => ZONE_CATEGORIES[zoneCode.replace(/\d+$/, "")];

/** Largest-remainder rounding to tenths of a percent, summing to exactly 100.0. */
export function roundShares(raw) {
	const total = CATEGORIES.reduce((sum, cat) => sum + (raw[cat] ?? 0), 0);
	if (total <= 0) return null;
	const tenths = CATEGORIES.map((cat) => {
		const exact = ((raw[cat] ?? 0) / total) * 1000;
		return { cat, floor: Math.floor(exact), remainder: exact - Math.floor(exact) };
	});
	let left = 1000 - tenths.reduce((sum, entry) => sum + entry.floor, 0);
	for (const entry of [...tenths].sort((a, b) => b.remainder - a.remainder)) {
		if (left <= 0) break;
		entry.floor += 1;
		left -= 1;
	}
	return Object.fromEntries(tenths.map((entry) => [entry.cat, entry.floor / 10]));
}

/** Dominant label: >=50% Mostly X; 35-49% and >=15 points clear Largely X; else Mixed. */
export function labelForShares(shares) {
	const ranked = [...CATEGORIES].sort((a, b) => shares[b] - shares[a]);
	const [top, second] = ranked;
	let label = "Mixed";
	if (shares[top] >= 50) label = `Mostly ${top}`;
	else if (shares[top] >= 35 && shares[top] - shares[second] >= 15) label = `Largely ${top}`;
	return { label, dominant: top, dominantShare: shares[top], topTwo: [top, second] };
}

async function fetchZones(lgaCodes) {
	const where = `lga_code IN (${lgaCodes.map((code) => `'${code}'`).join(",")})`;
	const metaResponse = await fetchWithRetry(`${SERVICE}?f=json`, {
		headers: { "User-Agent": "UrbanicaResearch/1.0 (contact: urbanica@atomicmail.io)" },
	});
	const meta = await metaResponse.json();
	if (meta.error) throw new Error(`Vicmap Planning meta: ${JSON.stringify(meta.error)}`);
	const sourceLastEdit = meta.editingInfo?.dataLastEditDate
		? new Date(meta.editingInfo.dataLastEditDate).toISOString()
		: null;

	const countUrl = `${SERVICE}/query?${new URLSearchParams({ where, returnCountOnly: "true", f: "json" })}`;
	const count = (await (await fetchWithRetry(countUrl)).json()).count;
	log(`zones to fetch: ${count} (service data last edit ${sourceLastEdit})`);

	const features = [];
	for (let offset = 0; ; offset += 2000) {
		const params = new URLSearchParams({
			where,
			outFields: "OBJECTID,zone_code,lga_code",
			outSR: "4326",
			// Esri JSON, not GeoJSON: the service's GeoJSON conversion
			// turns holes into filled parts for polygons whose rings
			// share one orientation (e.g. Stonnington's TRZ2 road
			// network, 2.9 km2 of roads became 37 km2 covering
			// Armadale). esriToGeojson finds holes by containment.
			f: "json",
			orderByFields: "OBJECTID",
			resultOffset: String(offset),
			resultRecordCount: "2000",
			// ~1 m, matching the published suburb polygons' rounding
			geometryPrecision: "5",
		});
		const page = await (await fetchWithRetry(`${SERVICE}/query?${params}`)).json();
		if (page.error) throw new Error(`Vicmap Planning query: ${JSON.stringify(page.error)}`);
		features.push(...esriToGeojson(page.features));
		log(`fetched ${features.length}/${count} zone polygons`);
		if (page.features.length < 2000) break;
		await sleep(400);
	}
	if (features.length !== count) {
		throw new Error(`completeness proof failed: service count ${count}, received ${features.length}`);
	}
	const ids = new Set(features.map((feature) => feature.properties.OBJECTID));
	if (ids.size !== features.length) throw new Error("duplicate OBJECTIDs in zone download");
	return {
		collection: { type: "FeatureCollection", features },
		retrievedAt: new Date().toISOString(),
		sourceLastEdit,
		count,
	};
}

async function main() {
	const suburbs = readJson("public/data/suburbs.geojson");
	const lgas = readJson("public/data/lgas.geojson");
	// The 31 metropolitan councils plus the extra schemes above.
	const lgaCodes = [
		...lgas.features.map((feature) => feature.properties.lgaCode),
		...EXTRA_LGA_CODES,
	];

	mkdirSync(CACHE_DIR, { recursive: true });
	const cacheFile = path.join(CACHE_DIR, "zones.geojson");
	const cacheMetaFile = path.join(CACHE_DIR, "zones-meta.json");
	let download;
	if (USE_CACHE && existsSync(cacheFile) && existsSync(cacheMetaFile)) {
		download = {
			collection: JSON.parse(readFileSync(cacheFile, "utf8")),
			...JSON.parse(readFileSync(cacheMetaFile, "utf8")),
		};
		log(`using cached zone download from ${download.retrievedAt} (${download.count} polygons)`);
	} else {
		download = await fetchZones(lgaCodes);
		writeFileSync(cacheFile, JSON.stringify(download.collection));
		writeFileSync(
			cacheMetaFile,
			JSON.stringify({
				retrievedAt: download.retrievedAt,
				sourceLastEdit: download.sourceLastEdit,
				count: download.count,
			}),
		);
	}

	// Map every zone code; fail loudly on anything unmapped.
	const codeCounts = {};
	const unmapped = new Set();
	const zoneFeatures = [];
	for (const feature of download.collection.features) {
		const code = feature.properties.zone_code;
		codeCounts[code] = (codeCounts[code] ?? 0) + 1;
		const cat = zoneCategory(code);
		if (!cat) {
			unmapped.add(code);
			continue;
		}
		if (!feature.geometry) throw new Error(`zone ${code} has no geometry`);
		zoneFeatures.push({
			type: "Feature",
			properties: { cat },
			geometry: feature.geometry,
		});
	}
	if (unmapped.size) {
		throw new Error(
			`unmapped zone codes (add them to ZONE_CATEGORIES): ${[...unmapped].sort().join(", ")}`,
		);
	}
	log(
		`zone codes encountered: ${Object.keys(codeCounts).length} schedule codes, all mapped`,
	);

	const suburbFeatures = suburbs.features.map((feature) => ({
		type: "Feature",
		properties: { suburbId: feature.properties.suburbId },
		geometry: feature.geometry,
	}));

	// Intersect in metres: mapshaper union of zones + suburbs gives a
	// flat mosaic of pieces carrying both suburbId and cat; pieces of
	// a suburb with no zone are the unzoned remainder ("other").
	const workDir = path.join(CACHE_DIR, "work");
	mkdirSync(workDir, { recursive: true });
	writeFileSync(
		path.join(workDir, "zones.geojson"),
		JSON.stringify({ type: "FeatureCollection", features: zoneFeatures }),
	);
	writeFileSync(
		path.join(workDir, "suburbs.geojson"),
		JSON.stringify({ type: "FeatureCollection", features: suburbFeatures }),
	);
	const cli = path.join(ROOT, "node_modules", ".bin", "mapshaper");
	log("intersecting zones with suburbs (mapshaper union, EPSG:7855)…");
	execFileSync(
		process.execPath,
		[
			cli,
			"zones.geojson",
			"suburbs.geojson",
			"combine-files",
			"-proj",
			CRS.proj4,
			"target=zones,suburbs",
			"-union",
			"target=zones,suburbs",
			"fields=suburbId,cat",
			"-filter",
			"suburbId != null",
			"-each",
			'cat=cat||"other", area_m2=this.area',
			"-dissolve",
			"suburbId,cat",
			"sum-fields=area_m2",
			"-o",
			"pieces.csv",
			"format=csv",
		],
		{ cwd: workDir, stdio: "inherit", maxBuffer: 256 * 1024 * 1024 },
	);

	const areas = new Map(); // suburbId -> {cat: m2}
	for (const line of readFileSync(path.join(workDir, "pieces.csv"), "utf8").trim().split("\n").slice(1)) {
		const [area, suburbId, cat] = line.split(",");
		if (!areas.has(suburbId)) areas.set(suburbId, {});
		const entry = areas.get(suburbId);
		entry[cat] = (entry[cat] ?? 0) + Number.parseFloat(area);
	}

	// Cross-check piece totals against the suburb polygons' own area:
	// overlapping zone polygons would inflate the total.
	const projected = projectToM({ type: "FeatureCollection", features: suburbFeatures });
	const ratios = [];
	for (const feature of projected.features) {
		const pieces = areas.get(feature.properties.suburbId);
		if (!pieces) continue;
		const pieceTotal = Object.values(pieces).reduce((sum, value) => sum + value, 0);
		ratios.push({ suburbId: feature.properties.suburbId, ratio: pieceTotal / planarAreaM2(feature.geometry) });
	}
	ratios.sort((a, b) => b.ratio - a.ratio);
	log(
		`piece-area / suburb-area: max ${ratios[0].ratio.toFixed(4)} (${ratios[0].suburbId}), ` +
			`min ${ratios.at(-1).ratio.toFixed(4)} (${ratios.at(-1).suburbId})`,
	);

	const entries = {};
	const missing = [];
	for (const feature of suburbs.features) {
		const { suburbId } = feature.properties;
		const pieces = areas.get(suburbId);
		if (!pieces) {
			missing.push(suburbId);
			continue;
		}
		// Split mixed-use/precinct zones evenly, then round to tenths.
		const raw = Object.fromEntries(CATEGORIES.map((cat) => [cat, pieces[cat] ?? 0]));
		raw.residential += (pieces.mixed ?? 0) / 2;
		raw.commercial += (pieces.mixed ?? 0) / 2;
		const shares = roundShares(raw);
		if (!shares) {
			missing.push(suburbId);
			continue;
		}
		const { label, dominant, dominantShare, topTwo } = labelForShares(shares);
		const builtUpRaw = {
			residential: raw.residential,
			commercial: raw.commercial,
			green: 0,
			industrial: raw.industrial,
			rural: 0,
			other: 0,
		};
		// Built-up shares are meaningless when almost nothing is zoned
		// residential/commercial/industrial (a growth suburb that is
		// 99% Urban Growth Zone would read "100% residential").
		const builtUpTotal = builtUpRaw.residential + builtUpRaw.commercial + builtUpRaw.industrial;
		const suburbTotal = CATEGORIES.reduce((sum, cat) => sum + raw[cat], 0);
		const builtUp = builtUpTotal / suburbTotal >= 0.02 ? roundShares(builtUpRaw) : null;
		entries[suburbId] = {
			label,
			dominant,
			dominantShare,
			topTwo,
			shares,
			builtUpShares: builtUp
				? {
						residential: builtUp.residential,
						commercial: builtUp.commercial,
						industrial: builtUp.industrial,
					}
				: null,
		};
	}

	const sorted = Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)));
	const output = {
		measure: "land-use character",
		source: DATASET_PAGE,
		service: SERVICE,
		publisher: "Department of Transport and Planning, Victoria (Vicmap Planning)",
		licence: "CC BY 4.0",
		updateFrequency: "weekly",
		retrieved: download.retrievedAt,
		sourceLastEdit: download.sourceLastEdit,
		generated: new Date().toISOString(),
		method:
			"Area shares of planning-scheme zones (Vicmap Planning PLAN_ZONE, 31 metropolitan LGAs plus the Port of Melbourne scheme and Macedon Ranges, whose zones cover Gisborne's published boundary-discrepancy parts) intersected with the published suburb polygons in EPSG:7855. Mixed-use, precinct and comprehensive-development zones (MUZ, PDZ, PRZ, CDZ) split 50/50 residential/commercial. Unzoned land (roads, water) counts as other. Zones are permitted use, not observed use.",
		zoneCategories: ZONE_CATEGORIES,
		zoneCodesEncountered: Object.fromEntries(
			Object.entries(codeCounts).sort(([a], [b]) => a.localeCompare(b)),
		),
		coverage: { covered: Object.keys(sorted).length, total: suburbs.features.length },
		missing: missing.sort(),
		suburbs: sorted,
	};
	writeFileSync(path.join(ROOT, "public/data/land-use.json"), `${JSON.stringify(output, null, 2)}\n`);

	const labelCounts = {};
	for (const entry of Object.values(sorted)) {
		labelCounts[entry.label] = (labelCounts[entry.label] ?? 0) + 1;
	}
	log(
		`land-use.json: ${output.coverage.covered}/${output.coverage.total} suburbs, ` +
			`missing: ${missing.join(", ") || "none"}`,
	);
	log(`labels: ${JSON.stringify(labelCounts)}`);
	for (const id of [
		"melbourne",
		"docklands",
		"toorak",
		"dandenong",
		"parkville",
		"healesville",
		"pakenham",
		"cranbourne",
		"port-melbourne",
		"west-melbourne",
		"gisborne",
	]) {
		const entry = sorted[id];
		if (entry) log(`spot ${id}: ${entry.label} ${JSON.stringify(entry.shares)}`);
	}
}

// Only run when executed directly, so tests can import the mapping.
if (process.argv[1] === new URL(import.meta.url).pathname) {
	await main();
}
