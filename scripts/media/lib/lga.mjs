/**
 * Display normalisation of LGA names for the facts line (Agent F, scripts/media).
 *
 * The Wikipedia articles spell each LGA as they like ("City of Frankston",
 * "Frankston City", "Yarra Ranges Shire", "Monash"), which reads
 * inconsistently on the site. Every comma-separated part of a facts `lga`
 * string is matched case-insensitively against the LGAs of
 * public/data/lgas.geojson and public/data/regional-context-lgas.geojson —
 * their `name`, their `officialName` and the common form itself — and, when
 * exactly one matches, is written in the common form "<Type> of <Name>"
 * derived from the suffix of the official name (City, Shire, Borough). A
 * part that matches nothing, or more than one, stays exactly as the article
 * shows it — never a guess. The article's order and the commas are kept.
 *
 * Pure: the build hands in the LGA records; nothing is read here.
 */

/** The type suffix of a Victorian LGA's official name ("Frankston City", "Yarra Ranges Shire", "Queenscliffe Borough"). */
const TYPE_SUFFIX = / (Rural City|City|Shire|Borough)$/;

const keyOf = (text) => text.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Lookup for `normaliseLga` from LGA records ({ name, officialName }): every
 * known spelling (name, officialName and the common form itself, lower-cased
 * and whitespace-collapsed) → the common form, with the spellings that belong
 * to more than one LGA marked as ambiguous. Records without a type suffix
 * (unincorporated areas) have no common form and are not looked up.
 * Returns { lookup: Map, ambiguous: Set }.
 */
export function createLgaDisplay(records) {
	const owners = new Map();
	for (const { name, officialName } of records) {
		const type = TYPE_SUFFIX.exec(officialName ?? "")?.[1];
		if (!type) continue;
		const common = `${type} of ${officialName.replace(TYPE_SUFFIX, "").trim()}`;
		for (const spelling of new Set(
			[name, officialName, common].filter(Boolean).map(keyOf),
		)) {
			const forms = owners.get(spelling) ?? new Set();
			forms.add(common);
			owners.set(spelling, forms);
		}
	}
	const lookup = new Map();
	const ambiguous = new Set();
	for (const [spelling, forms] of owners) {
		if (forms.size === 1) lookup.set(spelling, [...forms][0]);
		else ambiguous.add(spelling);
	}
	return { lookup, ambiguous };
}

/**
 * The parts of an `lga` string ("City of X, Shire of Y") as the site shows
 * them: each part in the common form when it matches exactly one LGA, else
 * as written. Returns { text, matched, changed, unmatched }, where
 * `changed` counts the parts rewritten to the common form and
 * `unmatched` lists the spellings kept as shown, with the reason.
 */
export function normaliseLga(lga, display) {
	const parts =
		lga === undefined
			? []
			: String(lga)
					.split(",")
					.map((part) => part.trim())
					.filter(Boolean);
	const out = [];
	const unmatched = [];
	let matched = 0;
	let changed = 0;
	for (const part of parts) {
		const key = keyOf(part);
		const common = display.lookup.get(key);
		if (common === undefined) {
			unmatched.push({
				spelling: part,
				reason: display.ambiguous.has(key) ? "ambiguous" : "no such LGA",
			});
			out.push(part);
			continue;
		}
		matched++;
		if (common !== part) changed++;
		out.push(common);
	}
	return { text: out.join(", "), matched, changed, unmatched };
}
