/**
 * Wikipedia infobox parsing for the media lane (Agent F, scripts/media):
 * extracts the fields of the "Infobox Australian place" template from raw
 * wikitext, turns them into plain facts and reads the rendered "• Total"
 * population row from the article HTML. Pure functions, no network.
 *
 * Rules (docs/13-data-sources.md): a fact is returned only when the article
 * states it; anything else is undefined — never a placeholder, never 0.
 * An article without the place infobox (a list or disambiguation page) is
 * not matched at all.
 */

/** Normalised names of the place infoboxes ("Infobox Australian place", "Infobox AU place" and their sub-templates). */
const PLACE_INFOBOXES = ["infobox australian place", "infobox au place"];

/** HTML-like tags whose content is literal text for the brace scanner. */
const LITERAL_TAGS = new Set([
	"nowiki",
	"math",
	"pre",
	"syntaxhighlight",
	"source",
	"code",
	"kbd",
	"samp",
]);

/** Templates whose output is a reference mark or a maintenance tag: removed from values. */
const REFERENCE_TEMPLATES =
	/^(?:cite|citation|reflist|notelist|efn|notetag|sfn|harv|rp$|link note|failed verification|page needed|volume needed|issue needed|date needed|original inline|unreferenced|uncategorized|quote|quotation)/;

/** Census templates render a census year: the year comes from the first argument or the name ("Census 2016 AUS"). */
const CENSUS_TEMPLATES =
	/^(?:census|censusau|au census|aust census|abs census)/;

/** Templates that draw their output from somewhere else (Wikidata, a module, an expression): their value is unknown here. */
const OPAQUE_TEMPLATES = new Set([
	"au census",
	"wikidata",
	"min",
	"max",
	"plus",
	"random",
	"invoke",
	"property",
	"statements",
]);

/** Templates that only pass their arguments through; the number is how many leading arguments to drop (a language code, a colour…). */
const PASSTHROUGH_TEMPLATES = new Map([
	["nowrap", 0],
	["no wrapping", 0],
	["nobr", 0],
	["nobreak", 0],
	["lang", 1],
	["hlist", 0],
	["unbulleted list", 0],
	["ubl", 0],
	["plainlist", 0],
	["collapsible list", 0],
	["comma separated entries", 0],
	["cslist", 0],
	["br separated entries", 0],
	["bulleted list", 0],
	["unordered list", 0],
	["small", 0],
	["smaller", 0],
	["big", 0],
	["bigger", 0],
	["resize", 1],
	["sub", 0],
	["sup", 0],
	["strong", 0],
	["bold", 0],
	["em", 0],
	["italic", 0],
	["kbd", 0],
	["samp", 0],
	["code", 0],
	["var", 0],
	["serif", 0],
	["sans-serif", 0],
	["typewriter", 0],
	["text", 1],
	["span", 1],
	["inline", 0],
	["color", 1],
	["background color", 1],
	["font color", 1],
	["start date", 0],
	["start date and age", 0],
	["circa", 0],
]);

/** Templates with the `{{name:arg}}` colon form whose first argument follows the colon. */
const COLON_TEMPLATES = new Set([
	"formatnum",
	"urlencode",
	"ucfirst",
	"lcfirst",
	"lc",
	"uc",
	"int",
	"plural",
	"gender",
	"ns",
	"nses",
	"localurl",
	"localurle",
	"fullurl",
	"fullurle",
	"anchorencode",
	"defaultsort",
	"padleft",
	"padright",
]);

const OPEN_TAG =
	/^<([a-z][\w-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/i;
const CLOSE_TAG = /^<\/([a-z][\w-]*)\s*>/i;
const YEAR = /\b(1[89]\d{2}|20\d{2})\b/;
const INTEGER = /^\d{1,3}(?:,\d{3})+$|^\d+$/;
/** Placeholder values that carry no fact. */
const PLACEHOLDER = /^(?:n\s*\/\s*a|n\/a|none|unknown|nil|tba|-|—|–|\?+)$/i;
/** Units (as {{convert}} spells them and as plain text) that are square kilometres, and hectares. Anything else omits the area. */
const KM2_UNITS =
	/^(?:km²|km2|km\^2|sq\.?\s?km|sq\.?\s?kilomet(?:re|er)s?|square (?:kilo)?met(?:re|er)s?)$/i;
const HA_UNITS = /^(?:ha|hectares?)$/i;

/* ------------------------------------------------------------------ */
/* wikitext scanning                                                    */
/* ------------------------------------------------------------------ */

/**
 * Index just after the comment or tag starting at `i` ("<" at `i`). The
 * content of a literal tag (<nowiki>, <math>, …) is skipped whole: braces
 * and pipes inside it never count as markup.
 */
function skipTag(text, i) {
	if (text.startsWith("<!--", i)) {
		const end = text.indexOf("-->", i + 4);
		return end < 0 ? text.length : end + 3;
	}
	const head = text.slice(i, i + 500);
	const close = CLOSE_TAG.exec(head);
	if (close) return i + close[0].length;
	const open = OPEN_TAG.exec(head);
	if (!open) return i + 1;
	const after = i + open[0].length;
	if (open[3] === "/" || !LITERAL_TAGS.has(open[1].toLowerCase())) return after;
	const re = new RegExp(`</${open[1]}\\b[^>]*>`, "ig");
	const found = re.exec(text.slice(after));
	return found ? after + found.index + found[0].length : text.length;
}

/**
 * Scans markup from `start`, tracking `{{…}}` nesting and `[[…]]` links.
 * With depth 1 (a template's opening braces already read) it returns the
 * index just after the matching `}}`; with depth 0 and `stopAtPipe` it
 * returns the first separator pipe (outside links and nested templates)
 * or the end of the text.
 */
function scan(text, start, { depth = 1, stopAtPipe = false } = {}) {
	let link = 0;
	let i = start;
	while (i < text.length) {
		const c = text[i];
		if (c === "<") {
			i = skipTag(text, i);
			continue;
		}
		if (c === "|" && stopAtPipe && depth === 0 && link === 0)
			return { index: i, pipe: true };
		if (c === "{" && text[i + 1] === "{") {
			depth++;
			i += 2;
			continue;
		}
		if (c === "}" && text[i + 1] === "}") {
			depth--;
			i += 2;
			if (!stopAtPipe && depth <= 0) return { index: i };
			continue;
		}
		if (c === "[" && text[i + 1] === "[") {
			link++;
			i += 2;
			continue;
		}
		if (c === "]" && text[i + 1] === "]" && link > 0) {
			link--;
			i += 2;
			continue;
		}
		i++;
	}
	return { index: text.length, unterminated: true };
}

/** Template name as MediaWiki sees it: "Template:" prefix, underscores and whitespace normalised, lower case. */
export function normaliseTemplateName(name) {
	return name
		.replace(/^\s*(?:template:)?/i, "")
		.replace(/_/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase();
}

/** True for the "Infobox Australian place" family (incl. "Infobox AU place" and sub-templates). */
export function isPlaceInfoboxName(name) {
	const n = normaliseTemplateName(name);
	return PLACE_INFOBOXES.some((p) => n === p || n.startsWith(`${p}/`));
}

/** Splits a template body at the separator pipes: [name, field, field, …]. */
export function splitFields(body) {
	const pieces = [];
	let start = 0;
	for (;;) {
		const { index, pipe } = scan(body, start, { depth: 0, stopAtPipe: true });
		pieces.push(body.slice(start, index));
		if (!pipe) return pieces;
		start = index + 1;
	}
}

/**
 * Named fields of a template body as a Map (keys as written, trimmed; the
 * last value of a repeated key wins, as in MediaWiki). Positional fields
 * are ignored. The first `=` outside comments names the field.
 */
export function fieldsOf(pieces) {
	const fields = new Map();
	for (const piece of pieces.slice(1)) {
		let eq = -1;
		let i = 0;
		while (i < piece.length) {
			const c = piece[i];
			if (c === "<" && piece.startsWith("<!--", i)) {
				i = skipTag(piece, i);
				continue;
			}
			if (c === "=") {
				eq = i;
				break;
			}
			i++;
		}
		if (eq < 0) continue;
		const key = piece.slice(0, eq).replace(/\s+/g, " ").trim();
		if (key) fields.set(key, piece.slice(eq + 1).trim());
	}
	return fields;
}

/** The value of the first of `keys` whose content is not blank (the infobox's "if empty" alias rule). */
export function firstField(fields, ...keys) {
	for (const key of keys) {
		const raw = fields.get(key);
		if (raw !== undefined && oneLine(cleanValue(raw)) !== "") return raw;
	}
	return undefined;
}

/**
 * The first "Infobox Australian place" of an article: { name, fields, start, end }
 * or null when the article has none. Commented-out templates do not count.
 */
export function findInfobox(wikitext) {
	let i = 0;
	while (i < wikitext.length) {
		const c = wikitext[i];
		if (c === "<") {
			i = skipTag(wikitext, i);
			continue;
		}
		if (c === "{" && wikitext[i + 1] === "{") {
			const head = /^\{\{\s*([^{}|]*)/.exec(wikitext.slice(i, i + 100));
			if (head && isPlaceInfoboxName(head[1])) {
				const { index } = scan(wikitext, i + 2, { depth: 1 });
				const pieces = splitFields(wikitext.slice(i + 2, index - 2));
				return {
					name: normaliseTemplateName(head[1]),
					fields: fieldsOf(pieces),
					start: i,
					end: index,
				};
			}
			i += 2;
			continue;
		}
		i++;
	}
	return null;
}

/* ------------------------------------------------------------------ */
/* wikitext → plain text                                                */
/* ------------------------------------------------------------------ */

/** Decodes the entities that occur in wikitext values and infobox HTML. */
export function decodeEntities(text) {
	const named = {
		nbsp: " ",
		amp: "&",
		lt: "<",
		gt: ">",
		quot: '"',
		apos: "'",
		ndash: "–",
		mdash: "—",
		middot: "·",
		hellip: "…",
		ensp: " ",
		emsp: " ",
		thinsp: " ",
		times: "×",
	};
	return text
		.replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
			String.fromCodePoint(Number.parseInt(hex, 16)),
		)
		.replace(/&#(\d+);/g, (_, dec) =>
			String.fromCodePoint(Number.parseInt(dec, 10)),
		)
		.replace(/&([a-z]+);/gi, (m, name) => {
			const v = named[name.toLowerCase()];
			return v === undefined ? m : v;
		});
}

/** The template name of a `{{…}}` head, with the colon form's first argument: [name, firstArgument]. */
function headName(rawName) {
	const colon = /^([^:{}]+?)\s*:\s*([\s\S]*)$/.exec(rawName);
	const base = normaliseTemplateName(colon?.[1] ?? rawName);
	if (colon && (base.startsWith("#") || COLON_TEMPLATES.has(base)))
		return [base, colon[2].trim()];
	return [normaliseTemplateName(rawName), undefined];
}

/** Renders one template call `{{name|…}}` to plain text given its split pieces. Unknown output becomes "". */
function renderTemplate(pieces) {
	const [name, colonArg] = headName(pieces[0]);
	const args =
		colonArg === undefined ? pieces.slice(1) : [colonArg, ...pieces.slice(1)];
	const positional = args
		.filter((a) => !/^\s*[^={}|]+\s*=/.test(a))
		.map((a) => a.replace(/\s*\n\s*/g, " ").trim());
	const shown = positional.filter(Boolean);

	if (name.startsWith("#tag"))
		return /^ref/i.test(args[0] ?? "") ? "" : shown.slice(1).join(" ");
	if (
		name.startsWith("#") ||
		/^(?:wikidata|statements|invoke|main|hatnote|short description|distinguish|see also|for|sister|sidebar|infobox|geobox|taxobox)\b/.test(
			name,
		)
	)
		return "";
	if (REFERENCE_TEMPLATES.test(name)) return "";
	if (name === "formatnum") return (args[0] ?? "").replace(/[^\d.-]/g, "");
	if (name === "aus postcode widget" || name === "aus postcode")
		return shown[0] ?? "";
	if (name === "convert" || name === "cvt") return shown.slice(0, 2).join(" ");
	if (CENSUS_TEMPLATES.test(name))
		return shown.find((a) => /^\d{4}$/.test(a)) ?? YEAR.exec(name)?.[1] ?? "";
	if (["nbsp", "sp", "thinsp", "ensp", "emsp"].includes(name)) return " ";
	if (["ndash", "sndash", "en dash", "spaced en dash"].includes(name))
		return "–";
	if (["mdash", "em dash", "spaced em dash"].includes(name)) return "—";
	if (["middot", "dot", "·"].includes(name)) return "·";
	if (name === "br") return "\n";
	if (name === "circa") return shown[0] ? `c. ${shown[0]}` : "";
	if (name === "start date" || name === "start date and age")
		return shown[0] ?? "";
	const skip = PASSTHROUGH_TEMPLATES.get(name);
	if (skip !== undefined) return shown.slice(skip).join("\n");
	return "";
}

/** Replaces every `{{…}}` template in a wikitext fragment with its plain text, innermost content included; literal tags are left alone. */
export function renderTemplates(text) {
	let out = text;
	let i = 0;
	let renders = 0;
	while (i < out.length && renders < 2000) {
		const c = out[i];
		if (c === "<") {
			i = skipTag(out, i);
			continue;
		}
		if (c !== "{" || out[i + 1] !== "{") {
			i++;
			continue;
		}
		const { index, unterminated } = scan(out, i + 2, { depth: 1 });
		if (unterminated) {
			out = `${out.slice(0, i)}${out.slice(i + 2)}`;
			continue;
		}
		renders++;
		out = `${out.slice(0, i)}${renderTemplate(splitFields(out.slice(i + 2, index - 2)))}${out.slice(index)}`;
	}
	return out;
}

/** `[[Target|label]]` → label, `[[Target]]` → target, `[url label]` → label. */
function stripLinks(text) {
	return text
		.replace(/\[\[([^[\]|]*)(?:\|([^[\]]*))?\]\]/g, (_, target, label) =>
			label === undefined ? target : label,
		)
		.replace(/\[(?:https?:)?\/\/[^\s\]]+\s+([^\]]+)\]/g, "$1");
}

/** Collapses spaces and tabs; keeps line breaks (the `<br>` marker) as separators. */
function tidyWhitespace(text) {
	return text
		.replace(/[^\S\n]+/g, " ")
		.replace(/ *\n */g, "\n")
		.trim();
}

/**
 * A raw field value as plain text: comments, references and HTML tags gone,
 * links reduced to their labels, entities decoded, templates rendered to
 * what they show. Line breaks stand for `<br>`. Unknown output is dropped.
 */
export function cleanValue(raw) {
	if (!raw) return "";
	const text = raw
		.replace(/<!--[\s\S]*?(?:-->|$)/g, "")
		.replace(/<ref\b[^>]*?\/>/gi, "")
		.replace(/<ref\b[^>]*>[\s\S]*?<\/ref\s*>/gi, "")
		.replace(/<br\s*\/?>/gi, "\n");
	const stripped = stripLinks(renderTemplates(text))
		.replace(/<[^>]+>/g, " ")
		.replace(/'{2,}/g, "");
	return tidyWhitespace(decodeEntities(stripped));
}

/** The value on one line: `<br>` and line breaks become spaces. */
export function oneLine(text) {
	return text.replace(/\s*\n\s*/g, " ").trim();
}

function isPlaceholder(text) {
	return !text || PLACEHOLDER.test(text);
}

/* ------------------------------------------------------------------ */
/* field → fact                                                         */
/* ------------------------------------------------------------------ */

/** The LGAs the infobox lists (lga, lga2 … lga5) as shown, joined with commas; undefined when none. */
export function lgaOf(fields) {
	const names = [];
	for (const key of ["lga", "lga2", "lga3", "lga4", "lga5"]) {
		const text = cleanValue(fields.get(key))
			.replace(/\s*\n\s*/g, ", ")
			.replace(/\s*,\s*/g, ", ");
		if (!isPlaceholder(text) && !names.includes(text)) names.push(text);
	}
	return names.length ? names.join(", ") : undefined;
}

/**
 * Postcodes from a raw value. Once refs, templates and links are stripped,
 * every 4-digit token is a postcode and an explicit range ("3121–3124")
 * stays one entry; parenthetical notes ("(PO Box)", "(shared with …)") are
 * ignored. "3000, 3001, 3004 8001 (PO Box)" → four entries; no token omits the fact.
 */
export function postcodesOf(raw) {
	if (!raw) return undefined;
	const out = [];
	for (const m of cleanValue(raw).matchAll(/(?<!\d)(?:(\d{4})\s*[-–—]\s*(\d{4})|(\d{4}))(?!\d)/g)) out.push(m[2] === undefined ? m[3] : `${m[1]}–${m[2]}`);
	return out.length ? [...new Set(out)] : undefined;
}

/** True when a raw value contains a template whose output is drawn elsewhere (Wikidata, a module, an expression) and is unknown here. */
export function hasOpaqueTemplate(raw) {
	if (!raw) return false;
	for (const m of raw.matchAll(/\{\{\s*([^{}|]*)/g)) {
		const [name] = headName(m[1]);
		if (name.startsWith("#") || OPAQUE_TEMPLATES.has(name)) return true;
	}
	return false;
}

/** Population stated literally in the wikitext field: { value } or null (blank, a template that draws the number, a range, "approx.", words). */
export function wikitextPopulation(fields) {
	const raw = fields.get("pop");
	if (raw === undefined || hasOpaqueTemplate(raw)) return null;
	const text = oneLine(cleanValue(raw));
	return INTEGER.test(text) ? { value: Number(text.replace(/,/g, "")) } : null;
}

/** The census year a raw `pop_year` value states ("{{CensusAU|2021}}", "{{Census 2016 AUS}}", "2021 census"): kept as the article writes it. */
export function yearOf(raw) {
	if (!raw) return null;
	const match = YEAR.exec(oneLine(cleanValue(raw)));
	return match ? Number(match[1]) : null;
}

/** Area in km²: a plain number is km²; {{convert}} counts when its first unit is km2 (or ha, converted × 0.01); any other unit omits the fact. */
export function areaKm2Of(raw) {
	if (!raw) return undefined;
	const text = oneLine(cleanValue(raw));
	const m = /^(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(\S.*)?$/.exec(
		text,
	);
	if (!m) return undefined;
	const number = Number(m[1].replace(/,/g, ""));
	const unit = (m[2] ?? "").toLowerCase();
	const km2 =
		unit === "" || KM2_UNITS.test(unit)
			? number
			: HA_UNITS.test(unit)
				? Math.round(number * 100) / 10000
				: undefined;
	return Number.isFinite(km2) && km2 > 0 ? km2 : undefined;
}

/** Established as the infobox states it: "1851" or "1850s" (with a "c." qualifier when given), a full date reduced to its year; anything else omits the fact. */
export function establishedOf(fields) {
	const raw = firstField(fields, "est", "established");
	if (!raw) return undefined;
	const text = oneLine(cleanValue(raw));
	if (/^(?:c\.|circa)?\s*\d{4}s?$/i.test(text)) return text;
	const date =
		/^(?:\d{1,2}\s+)?[a-z]+\s+(\d{4})$/i.exec(text) ??
		/^(\d{4})[-/.]\d{1,2}[-/.]\d{1,2}$/.exec(text);
	return date ? date[1] : undefined;
}

/* ------------------------------------------------------------------ */
/* rendered HTML                                                        */
/* ------------------------------------------------------------------ */

/** The first `<table class="…infobox…">` of the rendered article, or null. Nested tables are followed. */
export function infoboxHtml(html) {
	for (const m of (html ?? "").matchAll(/<table\b([^>]*)>/gi)) {
		if (!/\binfobox\b/.test(m[1])) continue;
		const depth = /<table\b|<\/table\s*>/gi;
		depth.lastIndex = m.index + m[0].length;
		let open = 1;
		for (let t = depth.exec(html); t; t = depth.exec(html)) {
			open += t[0].startsWith("</") ? -1 : 1;
			if (open === 0) return html.slice(m.index, t.index + t[0].length);
		}
		return html.slice(m.index);
	}
	return null;
}

function elementText(html) {
	return decodeEntities(html.replace(/<[^>]+>/g, " "))
		.replace(/\s+/g, " ")
		.trim();
}

/** The value cell of the rendered "Population" header row (the "• Total" row), as HTML, or null. */
export function populationCellHtml(html) {
	const box = infoboxHtml(html);
	if (!box) return null;
	const cells = [];
	for (const m of box.matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi))
		cells.push({
			kind: m[1].toLowerCase(),
			text: elementText(m[2]),
			html: m[2],
		});
	const header = cells.findIndex(
		(c) => c.kind === "th" && /^population\b/i.test(c.text),
	);
	if (header < 0) return null;
	const next = cells[header + 1];
	if (next?.kind === "td") return next.html;
	if (next?.kind === "th" && /^•?\s*totals?\b/i.test(next.text))
		return cells[header + 2]?.kind === "td" ? cells[header + 2].html : null;
	return null;
}

/** The rendered "• Total" cell as text: footnote marks removed, hidden spans kept (the year often lives in one). */
export function populationCellText(cellHtml) {
	return decodeEntities(
		cellHtml
			.replace(
				/<sup\b[^>]*class="[^"]*\breference\b[^"]*"[^>]*>[\s\S]*?<\/sup\s*>/gi,
				"",
			)
			.replace(/<[^>]+>/g, " "),
	)
		.replace(/\s+/g, " ")
		.trim()
		.replace(/^•?\s*totals?\s*/i, "")
		.replace(/\s*\[\d+\]\s*$/, "")
		.trim();
}

/**
 * Population from the rendered "• Total" cell, e.g. "16,055 (SAL 2021)[2]"
 * → { value: 16055, year: 2021 }. The cell must show one integer with an
 * optional parenthetical; a range, "approx." or words give null, and a cell
 * without a year gives { value, year: null } (the population line needs a year).
 */
export function populationFromHtml(html) {
	const cell = populationCellHtml(html);
	if (!cell) return null;
	const text = populationCellText(cell);
	const m =
		/^(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?((?:\s*\((?!\s*(?:approx|est|c\.|~|circa))[^)]*\))*)\s*$/.exec(
			text,
		);
	if (!m || m[2]) return null;
	const value = Number(m[1].replace(/,/g, ""));
	const year = YEAR.exec(m[3])?.[1];
	return { value, year: year ? Number(year) : null };
}

/* ------------------------------------------------------------------ */
/* article → facts                                                      */
/* ------------------------------------------------------------------ */

/**
 * Facts of one article ({ wikitext, html }) from its place infobox:
 * `{ matched, facts: { lga?, postcodes?, population?, areaKm2?, established? },
 * how: { population: "wikitext" | "rendered-row" | null, year: "wikitext" | "rendered-row" | null }, notes }`.
 * Not matched when the article has no place infobox. The population value
 * comes from the wikitext when it is a plain integer, else from the
 * rendered "• Total" cell; the year from `pop_year`, else from that cell.
 */
export function factsFromArticle({ wikitext, html }) {
	const infobox = findInfobox(wikitext ?? "");
	if (!infobox) return { matched: false, facts: {}, how: {}, notes: [] };
	const { fields } = infobox;
	const notes = [];
	const rendered = populationFromHtml(html ?? "");
	const popRaw = fields.get("pop");
	const fromWikitext = wikitextPopulation(fields);
	const wikitextYear = yearOf(fields.get("pop_year"));

	const how = { population: null, year: null };
	let value;
	let year;
	if (fromWikitext) {
		value = fromWikitext.value;
		how.population = "wikitext";
		if (wikitextYear !== null) {
			year = wikitextYear;
			how.year = "wikitext";
		} else if (rendered?.year) {
			year = rendered.year;
			how.year = "rendered-row";
		}
	} else if (rendered) {
		value = rendered.value;
		how.population = "rendered-row";
		// the drawn number carries its own year; a wikitext pop_year does not belong to it
		if (rendered.year) {
			year = rendered.year;
			how.year = "rendered-row";
			if (wikitextYear !== null && wikitextYear !== rendered.year)
				notes.push(
					`pop_year ${wikitextYear} differs from the drawn year ${rendered.year}; kept ${rendered.year}`,
				);
		} else if (wikitextYear !== null) {
			year = wikitextYear;
			how.year = "wikitext";
		}
	}
	if (value === undefined) {
		notes.push(
			popRaw === undefined
				? "no pop field"
				: oneLine(cleanValue(popRaw)) === ""
					? "blank pop, no drawn figure"
					: hasOpaqueTemplate(popRaw)
						? "pop drawn by a template, no rendered figure"
						: "pop is not one integer",
		);
	} else if (year === undefined)
		notes.push("population without a year omitted");

	const postcodeRaw = firstField(fields, "postcode", "postal_code");
	const postcodes = postcodesOf(postcodeRaw);
	if (postcodeRaw !== undefined && postcodes === undefined)
		notes.push(
			`postcode field is not a list of postcodes: "${oneLine(cleanValue(postcodeRaw)).replace(/\n/g, "; ")}"`,
		);
	const areaRaw = firstField(fields, "area", "area_total_km2");
	const areaKm2 = areaKm2Of(areaRaw);
	if (areaRaw !== undefined && areaKm2 === undefined)
		notes.push(
			`area field is not in km² or ha: "${oneLine(cleanValue(areaRaw))}"`,
		);
	const estRaw = firstField(fields, "est", "established");
	const established = establishedOf(fields);
	if (estRaw !== undefined && established === undefined)
		notes.push(
			`est field is not a year or decade: "${oneLine(cleanValue(estRaw))}"`,
		);

	return {
		matched: true,
		facts: {
			lga: lgaOf(fields),
			postcodes,
			population:
				value !== undefined && year !== undefined ? { value, year } : undefined,
			areaKm2,
			established,
		},
		how,
		notes,
	};
}
