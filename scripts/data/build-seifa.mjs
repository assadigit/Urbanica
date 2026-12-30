/**
 * Build public/data/seifa.json — ABS SEIFA 2021 IRSAD deciles by suburb.
 *
 * Source: the Australian Bureau of Statistics' official ArcGIS web service
 * for "ABS Socio-Economic Indexes for Areas (SEIFA) by 2021 SAL"
 * (Suburbs and Localities), published for the Digital Atlas of Australia.
 * The same figures are in the "Suburbs and Localities, Indexes, SEIFA
 * 2021.xlsx" data cube on the ABS SEIFA 2021 page; the web service is
 * used because it is queryable and stays up independently of the ABS
 * website. Licence CC BY 4.0.
 *
 * Join: Victorian SAL rows (sal_code_2021 starting "2") matched to
 * public/data/suburbs.geojson by normalised name. Two names occur twice
 * in Victoria and are resolved explicitly below by their council suffix.
 * A suburb with no SAL row (created after 2021) or no IRSAD score
 * (ABS suppresses scores for very small populations) is listed under
 * `missing` — never given an invented value.
 *
 * Run: node scripts/data/build-seifa.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SERVICE =
	"https://services-ap1.arcgis.com/ypkPEy1AmwPKGNNv/ArcGIS/rest/services/ABS_Socio_Economic_Indexes_for_Areas_SEIFA_by_2021_SAL/FeatureServer/0/query";
const SOURCE_PAGE =
	"https://www.abs.gov.au/statistics/people/people-and-communities/socio-economic-indexes-areas-seifa-australia/2021";

/** suburbId -> exact ABS SAL name, where the plain name is ambiguous in Victoria. */
const OVERRIDES = {
	"bellfield-greater-melbourne": "Bellfield (Banyule - Vic.)",
	"hillside-greater-melbourne": "Hillside (Melton - Vic.)",
};

const normalise = (name) =>
	name
		.toLowerCase()
		.normalize("NFKD")
		.replace(/\(.*?\)/g, "")
		.replace(/['’]/g, "")
		.replace(/[^a-z0-9]+/g, " ")
		.trim();

async function fetchVictorianRows() {
	const rows = [];
	for (let offset = 0; ; offset += 1000) {
		const url = new URL(SERVICE);
		url.search = new URLSearchParams({
			where: "sal_code_2021 LIKE '2%'",
			outFields: "sal_code_2021,sal_name_2021,urp,irsad_score,irsad_aus_decile",
			returnGeometry: "false",
			orderByFields: "sal_code_2021",
			resultOffset: String(offset),
			resultRecordCount: "1000",
			f: "json",
		}).toString();
		const response = await fetch(url, {
			headers: { "User-Agent": "UrbanicaResearch/1.0 (contact: urbanica@atomicmail.io)" },
		});
		if (!response.ok) throw new Error(`ABS SEIFA service: HTTP ${response.status}`);
		const body = await response.json();
		if (body.error) throw new Error(`ABS SEIFA service: ${JSON.stringify(body.error)}`);
		rows.push(...body.features.map((feature) => feature.attributes));
		if (!body.exceededTransferLimit) return rows;
	}
}

const rows = await fetchVictorianRows();
const byExactName = new Map(rows.map((row) => [row.sal_name_2021, row]));
const byNormalisedName = new Map();
for (const row of rows) {
	const key = normalise(row.sal_name_2021);
	byNormalisedName.set(key, [...(byNormalisedName.get(key) ?? []), row]);
}

const suburbs = JSON.parse(readFileSync(join(root, "public/data/suburbs.geojson"), "utf8"));
const entries = {};
const missing = [];
for (const feature of suburbs.features) {
	const { suburbId, name } = feature.properties;
	let row;
	if (OVERRIDES[suburbId]) {
		row = byExactName.get(OVERRIDES[suburbId]);
		if (!row) throw new Error(`Override SAL not found for ${suburbId}: ${OVERRIDES[suburbId]}`);
	} else {
		const matches = byNormalisedName.get(normalise(name)) ?? [];
		if (matches.length > 1) {
			throw new Error(
				`Ambiguous SAL name for ${suburbId} (${name}): ${matches.map((m) => m.sal_name_2021).join(", ")} — add an OVERRIDES entry`,
			);
		}
		row = matches[0];
	}
	if (!row || row.irsad_aus_decile === null || row.irsad_aus_decile === undefined) {
		missing.push(suburbId);
		continue;
	}
	const decile = row.irsad_aus_decile;
	if (!Number.isInteger(decile) || decile < 1 || decile > 10) {
		throw new Error(`Invalid IRSAD decile for ${suburbId}: ${decile}`);
	}
	entries[suburbId] = {
		decile,
		score: Math.round(row.irsad_score),
		salCode: row.sal_code_2021,
		salName: row.sal_name_2021,
	};
}

// Spot-check against the published ABS figure before writing anything.
if (entries.toorak?.decile !== 10) {
	throw new Error(`Spot-check failed: Toorak IRSAD decile should be 10, got ${entries.toorak?.decile}`);
}

const sorted = Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)));
const output = {
	measure: "IRSAD",
	year: 2021,
	geography: "Suburbs and Localities (SAL), 2021",
	source: SOURCE_PAGE,
	service: SERVICE.replace(/\/query$/, ""),
	publisher: "Australian Bureau of Statistics",
	licence: "CC BY 4.0",
	generated: new Date().toISOString(),
	coverage: { covered: Object.keys(sorted).length, total: suburbs.features.length },
	missing: missing.sort(),
	suburbs: sorted,
};
writeFileSync(join(root, "public/data/seifa.json"), `${JSON.stringify(output, null, 2)}\n`);
console.log(
	`seifa.json: ${output.coverage.covered}/${output.coverage.total} suburbs, missing: ${output.missing.join(", ") || "none"}`,
);
