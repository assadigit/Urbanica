/**
 * Builds public/media/facts.json — Google-Maps-style quick facts for every
 * Melbourne suburb (Agent F, media lane): lga, postcodes, population, area
 * and established from the English Wikipedia article's "Infobox Australian
 * place", plus the straight-line distance and compass direction from the CBD
 * computed from the Vicmap polygons. The output contract is `factsFile` in
 * src/media/schema.ts, which gates the file before it is written.
 *
 * Usage: node scripts/media/build-facts.mjs [--tier 1|2|3|all] [--limit N] [--refresh]
 *   --tier     tiers (re)built in this run (default all); the other tiers stay
 *              in the output as they are.
 *   --refresh  fetch again, ignoring the /tmp cache.
 *
 * Every article is requested through the shared polite client (one request at
 * a time) and cached under /tmp/urbanica-media-cache/<suburbId>.json, so a
 * re-run only fetches what is missing. A suburb whose article cannot be
 * matched gets no entry at all; the report lists it with the reason.
 */
import {
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { distanceAndDirection } from "./lib/distance.mjs";
import { factsFromArticle } from "./lib/infobox.mjs";
import { createLgaDisplay, normaliseLga } from "./lib/lga.mjs";
import {
	lanePath,
	log,
	parseArticle,
	readJson,
	writeJson,
} from "./lib/wiki.mjs";
import { factsFile } from "../../src/media/schema.ts";

const SUBURBS = "public/data/suburbs.geojson";
/** The LGAs whose names normalise the lga fact's display form (read only). */
const LGAS = [
	"public/data/lgas.geojson",
	"public/data/regional-context-lgas.geojson",
];
const TIERS = "scripts/media/tiers.json";
const TITLES = "scripts/media/titles.json";
const OUTPUT = "public/media/facts.json";
const REPORT_JSON = "scripts/media/reports/facts-build.json";
const REPORT_MD = "scripts/media/reports/facts-build.md";
/** Article cache, one file per suburbId; never committed. */
const CACHE_DIR =
	process.env.URBANICA_MEDIA_CACHE ?? "/tmp/urbanica-media-cache";
const STATUS = "draft";
const PROGRESS_EVERY = 25;
const CHECKPOINT_EVERY = 100;

export const FILE_SOURCE =
	"English Wikipedia article infoboxes (Wikimedia Foundation; article text CC BY-SA 4.0, population figures drawn from Wikidata are CC0); distances and directions computed from Vicmap Admin locality boundaries (© The State of Victoria, Department of Energy, Environment and Climate Action 2026, CC BY 4.0)";

/* ------------------------------------------------------------------ */
/* title resolution (pure)                                              */
/* ------------------------------------------------------------------ */

/** "Bellfield (greater Melbourne)" → "Bellfield": a parenthetical suffix of our names is not part of the article title. */
export function stripParenthetical(name) {
	return name.replace(/\s*\([^()]*\)\s*$/g, "").trim();
}

/** The Wikipedia capitalisation of a Mc/Mac name: "Mccrae" → "McCrae", "Mcmahons Creek" → "McMahons Creek", "Macleod" → "MacLeod"; null when the name has no such prefix. */
export function mcVariant(name) {
	const m = /^(Mc|Mac)([a-z])/.exec(name);
	return m ? `${m[1]}${m[2].toUpperCase()}${name.slice(m[0].length)}` : null;
}

/** The candidate article titles for a suburb, in order: the titles.json entry when there is one, else "<Name>, Victoria" and its Mc/Mac variant. */
export function candidateTitles(name, explicit) {
	if (explicit) return [explicit];
	const core = stripParenthetical(name);
	const out = [`${core}, Victoria`];
	const variant = mcVariant(core);
	if (variant && variant !== core) out.push(`${variant}, Victoria`);
	return out;
}

/** The comparable core of a title or a suburb name: lower case, without a ", Victoria" suffix, parentheticals or punctuation. */
export function coreName(text) {
	return text
		.replace(/\s*\([^()]*\)/g, "")
		.replace(/,\s*victoria(?:\s*\([^()]*\))?$/i, "")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();
}

/** Titles that are obviously a list, index or disambiguation page. */
export function listLike(title) {
	return (
		/^(?:list of|index of|outline of|glossary of)\b/i.test(title) ||
		/disambiguation\b|\(may refer to\)$/i.test(title)
	);
}

/**
 * Whether `resolved` is this suburb's article. The title must carry the
 * suburb's name (ignoring "(greater Melbourne)"-style suffixes and case, so
 * "McCrae, Victoria" matches "Mccrae") or be the titles.json entry; a
 * redirect to a list, a disambiguation or another place is not accepted.
 * Returns null when accepted, else the reason.
 */
export function titleProblem(name, resolved, explicit) {
	if (listLike(resolved))
		return `resolves to a list/disambiguation page (${resolved})`;
	if (explicit !== undefined && coreName(explicit) === coreName(resolved))
		return null;
	if (coreName(name) === coreName(resolved)) return null;
	return `redirects to another page (${resolved})`;
}

/** The article page URL for a resolved title. */
export function articleUrl(title) {
	return `https://en.wikipedia.org/wiki/${title.replace(/ /g, "_")}`;
}

/* ------------------------------------------------------------------ */
/* facts entry (pure)                                                   */
/* ------------------------------------------------------------------ */

/** One suburb's facts.json entry in the contract's key order; absent facts are left out. */
export function factsEntry(facts, { geometry, cbdGeometry, title, checked }) {
	const entry = {};
	if (facts.lga !== undefined) entry.lga = facts.lga;
	if (facts.postcodes !== undefined) entry.postcodes = facts.postcodes;
	if (facts.population !== undefined) entry.population = facts.population;
	if (facts.areaKm2 !== undefined) entry.areaKm2 = facts.areaKm2;
	if (facts.established !== undefined) entry.established = facts.established;
	const distance = distanceAndDirection(cbdGeometry, geometry);
	if (!distance)
		throw new Error(`no centroid for the suburb polygon (${title})`);
	entry.distanceKm = distance.distanceKm;
	if (distance.direction !== undefined) entry.direction = distance.direction;
	entry.source = articleUrl(title);
	entry.checked = checked;
	entry.status = STATUS;
	return entry;
}

/** Tier of a feature: 1 = inner (the `inner` flag), 2 = the tiers.json list, 3 = the rest. */
export function tierOf({ suburbId, inner }, tier2) {
	if (inner) return 1;
	return tier2.includes(suburbId) ? 2 : 3;
}

/* ------------------------------------------------------------------ */
/* cache                                                                */
/* ------------------------------------------------------------------ */

const cacheFile = (suburbId) => path.join(CACHE_DIR, `${suburbId}.json`);

export function readCache(suburbId) {
	try {
		const data = JSON.parse(readFileSync(cacheFile(suburbId), "utf8"));
		return data && typeof data === "object" && data.attempts ? data : null;
	} catch {
		return null;
	}
}

function writeCache(cache) {
	mkdirSync(CACHE_DIR, { recursive: true });
	const target = cacheFile(cache.suburbId);
	writeFileSync(`${target}.${process.pid}.tmp`, JSON.stringify(cache));
	renameSync(`${target}.${process.pid}.tmp`, target);
}

/** One article from the cache or, when not cached (or `refresh`), from Wikipedia through the shared client. */
export async function cachedArticle(
	cache,
	requestedTitle,
	{ refresh = false } = {},
) {
	const hit = cache.attempts[requestedTitle];
	if (!refresh && hit) return { ...hit, fromCache: true };
	const result = await parseArticle(requestedTitle);
	const stored = { fetchedAt: new Date().toISOString(), result };
	cache.attempts[requestedTitle] = stored;
	writeCache(cache);
	return { ...stored, fromCache: false };
}

/* ------------------------------------------------------------------ */
/* the build                                                            */
/* ------------------------------------------------------------------ */

function parseArgs(argv) {
	const flags = { tier: "all", limit: null, refresh: false };
	for (let i = 0; i < argv.length; i++) {
		const [flag, inline] = argv[i].split("=");
		let consumed = 1;
		let value = inline;
		if (inline === undefined && (flag === "--tier" || flag === "--limit")) {
			value = argv[i + 1];
			if (value === undefined || value.startsWith("--"))
				throw new Error(`${flag} needs a value`);
			consumed = 2;
		}
		if (flag === "--tier") {
			if (!["1", "2", "3", "all"].includes(value))
				throw new Error(`--tier expects 1, 2, 3 or all, got "${value}"`);
			flags.tier = value;
		} else if (flag === "--limit") {
			if (!/^\d+$/.test(value) || Number(value) < 1)
				throw new Error(`--limit expects a positive integer, got "${value}"`);
			flags.limit = Number(value);
		} else if (flag === "--refresh") flags.refresh = true;
		else
			throw new Error(
				`unknown argument "${argv[i]}" (usage: build-facts.mjs [--tier 1|2|3|all] [--limit N] [--refresh])`,
			);
		i += consumed - 1;
	}
	return flags;
}

function previousSuburbs() {
	const file = lanePath(OUTPUT);
	if (!existsSync(file)) return {};
	try {
		return factsFile.parse(JSON.parse(readFileSync(file, "utf8"))).suburbs;
	} catch (error) {
		log(
			`existing ${OUTPUT} is unreadable or invalid; starting from an empty output (${error.message})`,
		);
		return {};
	}
}

/**
 * Finds the suburb's article and extracts its facts. Returns
 * { entry, resolved, via, how, notes, fromCache } or
 * { problem: { suburbId, name, tier, tried, reason } } when no candidate is
 * this suburb's article with a place infobox. `requests` counts every tried
 * title as fetched or cached.
 */
async function buildSuburb(
	feature,
	{ cbdGeometry, titles, tier2, refresh, requests, lgaDisplay, lgaStats },
) {
	const { suburbId, name, geometry } = feature;
	const explicit = titles[suburbId];
	const core = stripParenthetical(name);
	const cache = readCache(suburbId) ?? { suburbId, name, attempts: {} };
	const tried = [];
	let problem = `no article for "${core}, Victoria"`;
	for (const requested of candidateTitles(name, explicit)) {
		const { result, fetchedAt, fromCache } = await cachedArticle(
			cache,
			requested,
			{ refresh },
		);
		requests[fromCache ? "cached" : "fetched"]++;
		if (!result || result.missing || typeof result.wikitext !== "string") {
			tried.push({
				title: requested,
				outcome: result?.missing
					? "missing"
					: `error ${JSON.stringify(result?.error ?? "empty response").slice(0, 80)}`,
			});
			continue;
		}
		tried.push({ title: requested, outcome: result.title });
		const rejected = titleProblem(core, result.title, explicit);
		if (rejected) {
			problem = rejected;
			continue;
		}
		const facts = factsFromArticle(result);
		if (!facts.matched) {
			problem = `article has no Infobox Australian place (${result.title})`;
			continue;
		}
		// the article's LGA spellings → the common "<Type> of <Name>" form
		if (facts.facts.lga !== undefined) {
			const lga = normaliseLga(facts.facts.lga, lgaDisplay);
			facts.facts.lga = lga.text;
			lgaStats.parts += lga.matched + lga.unmatched.length;
			lgaStats.matched += lga.matched;
			lgaStats.changed += lga.changed;
			for (const { spelling, reason } of lga.unmatched) {
				const seen = lgaStats.unmatched.get(spelling) ?? {
					spelling,
					reason,
					count: 0,
				};
				lgaStats.unmatched.set(spelling, { ...seen, count: seen.count + 1 });
			}
		}
		return {
			entry: factsEntry(facts.facts, {
				geometry,
				cbdGeometry,
				title: result.title,
				checked: fetchedAt.slice(0, 10),
			}),
			resolved: result.title,
			via: explicit
				? "titles.json"
				: requested === `${core}, Victoria`
					? "name"
					: "case variant",
			fetchedAt,
			how: facts.how,
			notes: facts.notes,
			fromCache,
		};
	}
	return {
		problem: {
			suburbId,
			name,
			tier: tierOf(feature, tier2),
			tried,
			reason: problem,
		},
	};
}

export async function main(argv = process.argv.slice(2)) {
	const flags = parseArgs(argv);
	const startedAt = Date.now();
	const geojson = readJson(SUBURBS);
	const tier2 = readJson(TIERS).tier2;
	const lgaRecords = LGAS.flatMap((file) =>
		readJson(file).features.map((f) => f.properties),
	);
	const lgaDisplay = createLgaDisplay(lgaRecords);
	const lgaStats = { parts: 0, matched: 0, changed: 0, unmatched: new Map() };
	const titles = Object.fromEntries(
		Object.entries(readJson(TITLES)).filter(([key]) => !key.startsWith("_")),
	);
	const features = geojson.features.map((f, index) => ({
		...f.properties,
		geometry: f.geometry,
		index,
		tier: tierOf(f.properties, tier2),
	}));
	const cbd = features.find((f) => f.suburbId === "melbourne");
	if (!cbd) throw new Error("no melbourne feature in suburbs.geojson");

	// tier 1 first, then 2 and 3; geojson order within a tier
	const selected = features
		.filter((f) => flags.tier === "all" || f.tier === Number(flags.tier))
		.sort((a, b) => a.tier - b.tier || a.index - b.index);
	const queue = flags.limit ? selected.slice(0, flags.limit) : selected;
	const known = new Set(features.map((f) => f.suburbId));
	const rebuilt = new Set(queue.map((f) => f.suburbId));
	// the other tiers stay as they are; this run's tiers are rebuilt from scratch
	const suburbs = Object.fromEntries(
		Object.entries(previousSuburbs()).filter(
			([id]) => known.has(id) && !rebuilt.has(id),
		),
	);
	const inTier = (tier) => queue.filter((f) => f.tier === tier).length;
	log(
		`${features.length} suburbs, tier ${flags.tier}: building ${queue.length} (tier 1: ${inTier(1)}, tier 2: ${inTier(2)}, tier 3: ${inTier(3)}); ${Object.keys(suburbs).length} entries kept from the existing file${flags.refresh ? "; cache ignored" : ""}`,
	);

	const output = () => ({
		generated: new Date().toISOString(),
		source: FILE_SOURCE,
		// geojson order
		suburbs: Object.fromEntries(
			features
				.filter((f) => suburbs[f.suburbId])
				.map((f) => [f.suburbId, suburbs[f.suburbId]]),
		),
	});

	const unmatched = [];
	const resolvedVia = { "titles.json": [], name: [], "case variant": [] };
	// entries whose article is a titles.json page rather than "<Name>, Victoria"
	const viaTitles = [];
	const factKeys = ["lga", "postcodes", "population", "areaKm2", "established"];
	const population = {
		"from wikitext": 0,
		"from rendered row": 0,
		"year from rendered row": 0,
		statedZero: [],
		notes: {},
	};
	const requests = { fetched: 0, cached: 0 };
	// when the articles this file rests on were read (from the cache timestamps)
	const read = { first: undefined, last: undefined };
	const noteRead = (at) => {
		read.first = read.first === undefined || at < read.first ? at : read.first;
		read.last = read.last === undefined || at > read.last ? at : read.last;
	};
	let done = 0;
	for (const feature of queue) {
		const built = await buildSuburb(feature, {
			cbdGeometry: cbd.geometry,
			titles,
			tier2,
			refresh: flags.refresh,
			requests,
			lgaDisplay,
			lgaStats,
		});
		if (built.problem) {
			unmatched.push(built.problem);
			log(
				`unmatched ${feature.suburbId} (${feature.name}, tier ${built.problem.tier}): ${built.problem.reason}`,
			);
		} else {
			suburbs[feature.suburbId] = built.entry;
			resolvedVia[built.via].push(feature.suburbId);
			noteRead(built.fetchedAt);
			if (built.via === "titles.json")
				viaTitles.push({
					suburbId: feature.suburbId,
					name: feature.name,
					resolved: built.resolved,
					facts: factKeys.filter((key) => built.entry[key] !== undefined),
					missing: factKeys.filter((key) => built.entry[key] === undefined),
				});
			if (built.entry.population) {
				population[
					built.how.population === "wikitext"
						? "from wikitext"
						: "from rendered row"
				]++;
				if (built.entry.population.value === 0)
					population.statedZero.push(feature.suburbId);
				if (built.how.year === "rendered-row")
					population["year from rendered row"]++;
			}
			for (const note of built.notes)
				population.notes[note] = (population.notes[note] ?? 0) + 1;
		}
		done++;
		if (done % PROGRESS_EVERY === 0 || done === queue.length) {
			const rate = (
				(requests.fetched + requests.cached) /
				((Date.now() - startedAt) / 1000)
			).toFixed(1);
			log(
				`${done}/${queue.length} suburbs: ${Object.keys(suburbs).length} entries, ${unmatched.length} unmatched, ${requests.fetched} fetched / ${requests.cached} cached (${rate} per second)`,
			);
		}
		if (done % CHECKPOINT_EVERY === 0 && done < queue.length)
			writeJson(OUTPUT, output());
	}

	// gate: the file must parse with the contract before it is written
	const file = output();
	const parsed = factsFile.safeParse(file);
	if (!parsed.success)
		throw new Error(
			`output does not match factsFile: ${JSON.stringify(parsed.error.issues.slice(0, 5))}`,
		);
	mkdirSync(path.dirname(lanePath(OUTPUT)), { recursive: true });
	writeJson(OUTPUT, file);

	const entries = Object.entries(file.suburbs);
	const withFact = (key) =>
		entries.filter(([, entry]) => entry[key] !== undefined).length;
	const report = {
		generated: file.generated,
		tool: "scripts/media/build-facts.mjs",
		flags,
		durationSeconds: Math.round((Date.now() - startedAt) / 100) / 10,
		requests: {
			...requests,
			note: "one parse request per tried title that is not in the /tmp cache; a cached re-run shows 0",
		},
		articlesRead:
			read.first === undefined ? null : { first: read.first, last: read.last },
		suburbs: {
			total: features.length,
			processed: queue.length,
			matched: queue.length - unmatched.length,
			unmatched: unmatched.length,
			inOutput: entries.length,
		},
		byTier: Object.fromEntries(
			[1, 2, 3].map((tier) => {
				const ids = new Set(
					features.filter((f) => f.tier === tier).map((f) => f.suburbId),
				);
				return [
					`tier${tier}`,
					{
						total: ids.size,
						rebuilt: inTier(tier),
						inOutput: entries.filter(([id]) => ids.has(id)).length,
					},
				];
			}),
		),
		facts: {
			note: "counts over the whole output file (all tiers)",
			lga: withFact("lga"),
			postcodes: withFact("postcodes"),
			population: withFact("population"),
			areaKm2: withFact("areaKm2"),
			established: withFact("established"),
			direction: withFact("direction"),
		},
		population: {
			note: "this run only",
			"from wikitext": population["from wikitext"],
			"from rendered row": population["from rendered row"],
			"stated zero": population.statedZero,
			"year from rendered row": population["year from rendered row"],
			notes: population.notes,
			method:
				"value: the wikitext pop field when it is one integer, else the figure the rendered '• Total' cell shows (drawn by the template from Wikidata); year: pop_year, else the year in that cell; no year → no population",
		},
		resolvedVia: { note: "this run only", ...resolvedVia },
		titlesJson: Object.keys(titles),
		lgaDisplay: {
			note: 'this run only; each lga part matched case-insensitively against name/officialName of the LGAs, a unique match written as "<Type> of <Name>", anything else kept as the article shows it',
			lgas: lgaRecords.length,
			parts: lgaStats.parts,
			matched: lgaStats.matched,
			changed: lgaStats.changed,
			unmatched: [...lgaStats.unmatched.values()].sort(
				(a, b) => b.count - a.count || a.spelling.localeCompare(b.spelling),
			),
		},
		partial: {
			note: 'suburbs with no entry, and entries whose facts come from a page that is not the suburb\'s own "<Name>, Victoria" article',
			unmatched,
			viaTitlesJson: viaTitles,
		},
		unmatched,
		source: FILE_SOURCE,
	};
	writeReport(report);
	log(
		`done in ${report.durationSeconds} s: ${entries.length} entries in ${OUTPUT} (${report.facts.population} population, ${report.facts.lga} lga, ${report.facts.postcodes} postcodes, ${report.facts.areaKm2} area, ${report.facts.established} established); ${unmatched.length} unmatched this run; ${requests.fetched} requests, ${requests.cached} cached`,
	);
	return report;
}

function writeReport(report) {
	mkdirSync(path.dirname(lanePath(REPORT_JSON)), { recursive: true });
	writeJson(REPORT_JSON, report);
	const byReason = new Map();
	for (const u of report.unmatched)
		byReason.set(u.reason, [...(byReason.get(u.reason) ?? []), u]);
	const t = report.byTier;
	const p = report.population;
	const none = "—";
	const lines = [
		"# facts.json build report",
		"",
		`Generated ${report.generated} by \`node scripts/media/build-facts.mjs --tier ${report.flags.tier}${report.flags.limit ? ` --limit ${report.flags.limit}` : ""}${report.flags.refresh ? " --refresh" : ""}\` in ${report.durationSeconds} s.`,
		"",
		"## Suburbs",
		"",
		`- ${report.suburbs.total} suburbs in public/data/suburbs.geojson; this run processed ${report.suburbs.processed} and matched ${report.suburbs.matched}.`,
		`- public/media/facts.json holds ${report.suburbs.inOutput} entries: tier 1 ${t.tier1.inOutput}/${t.tier1.total}, tier 2 ${t.tier2.inOutput}/${t.tier2.total}, tier 3 ${t.tier3.inOutput}/${t.tier3.total}.`,
		`- ${report.requests.fetched} Wikipedia requests this run, ${report.requests.cached} tried titles served from the /tmp cache; the articles were read ${report.articlesRead ? `${report.articlesRead.first.slice(0, 10)} ${report.articlesRead.first.slice(11, 19)}–${report.articlesRead.last.slice(11, 19)} UTC` : "—"}.`,
		"",
		"## Facts in the output (all tiers)",
		"",
		"| Fact | Entries |",
		"|---|---|",
		`| lga | ${report.facts.lga} |`,
		`| postcodes | ${report.facts.postcodes} |`,
		`| population | ${report.facts.population} |`,
		`| areaKm2 | ${report.facts.areaKm2} |`,
		`| established | ${report.facts.established} |`,
		`| direction | ${report.facts.direction} |`,
		"",
		"## LGA display forms (this run)",
		"",
		`Every part of the lga fact is matched case-insensitively against the names and official names of the ${report.lgaDisplay.lgas} LGAs of public/data/lgas.geojson and public/data/regional-context-lgas.geojson; a unique match is written as "<Type> of <Name>" and anything else stays as the article shows it. ${report.lgaDisplay.matched} of ${report.lgaDisplay.parts} parts matched (${report.lgaDisplay.changed} rewritten); kept as shown: ${report.lgaDisplay.unmatched.map((u) => `${u.spelling} (${u.count}, ${u.reason})`).join(", ") || "none"}.`,
		"",
		"## Population (this run)",
		"",
		`${p["from wikitext"]} populations are written literally in the wikitext; ${p["from rendered row"]} are taken from the rendered "• Total" cell the template draws from Wikidata; ${p["year from rendered row"]} years come from that cell.`,
		"",
		`Method: ${p.method}.`,
		"",
		...Object.entries(p.notes).map(([note, n]) => `- ${n} × ${note}`),
		"",
		`Articles stating a population of 0, kept as stated: ${p["stated zero"].join(", ") || none}.`,
		"",
		"## Title resolution (this run)",
		"",
		`- titles.json entries: ${report.titlesJson.join(", ") || none}.`,
		`- resolved through titles.json: ${report.resolvedVia["titles.json"].join(", ") || none}.`,
		`- resolved through the Mc/Mac case variant: ${report.resolvedVia["case variant"].join(", ") || none}.`,
		`- resolved as "<Name>, Victoria": ${report.resolvedVia.name.length}.`,
		"",
		"## Suburbs with no or partial facts (this run)",
		"",
		"No entry — no place article with the infobox:",
		report.unmatched.length === 0 ? "- None." : "",
		...[...byReason.entries()].map(
			([reason, list]) =>
				`- **${reason}** (${list.length}): ${list.map((u) => `${u.name} [${u.suburbId}]`).join(", ")}`,
		),
		"",
		'An entry whose facts come from a page that is not the suburb\'s own "<Name>, Victoria" article (a titles.json page), with the article facts it carries and lacks:',
		report.partial.viaTitlesJson.length === 0 ? "- None." : "",
		...report.partial.viaTitlesJson.map(
			(t) =>
				`- **${t.name}** [${t.suburbId}] ← ${t.resolved}: has ${t.facts.join(", ") || "no article facts"}; missing ${t.missing.join(", ") || "nothing"}.`,
		),
		"",
		"Every tried title and its outcome is in facts-build.json.",
		"",
	];
	writeFileSync(
		lanePath(REPORT_MD),
		lines.length ? `${lines.join("\n")}\n` : "\n",
	);
}

const isMain =
	process.argv[1] !== undefined &&
	path.resolve(process.argv[1]) === import.meta.filename;
if (isMain) {
	main()
		.then(() => {})
		.catch((error) => {
			log(`build failed: ${error.stack ?? error.message}`);
			process.exitCode = 1;
		});
}
