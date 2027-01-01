// GTFS kernel (A5, refactor/a5-pipeline-kernel): the one CSV parser and the
// one calendar rule. The recon counted two CSV parsers
// (build-transit.mjs `readGtfsCsv` and walkability's `csvRows`/`splitCsvLine`,
// inventory §4) and the same active-services logic duplicated between the
// two GTFS readers. `readGtfsCsv` is the complete one — it also handles
// embedded newlines inside quoted fields, which `splitCsvLine` cannot see
// because it splits on line endings first — so it is the kernel copy, moved
// verbatim from build-transit.mjs; `activeServices` is moved verbatim from
// build-walkability.mjs. The builders keep their own copies (and their
// exports — walkability's and transit's test surfaces import from the
// entries) until their split PRs migrate them.
import { readFileSync } from "node:fs";

/** Reads a GTFS CSV into objects (handles the byte-order mark, quoted commas and embedded newlines). */
export function readGtfsCsv(file) {
	const text = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
	const rows = [];
	let row = [];
	let field = "";
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (quoted) {
			if (ch === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i++;
				} else quoted = false;
			} else field += ch;
		} else if (ch === '"') quoted = true;
		else if (ch === ",") {
			row.push(field);
			field = "";
		} else if (ch === "\n" || ch === "\r") {
			if (ch === "\r" && text[i + 1] === "\n") i++;
			row.push(field);
			field = "";
			rows.push(row);
			row = [];
		} else field += ch;
	}
	if (field !== "" || row.length) {
		row.push(field);
		rows.push(row);
	}
	const header = rows.shift();
	return rows
		.filter((r) => r.length === header.length && r.some((v) => v !== ""))
		.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

/** Service ids active on a YYYYMMDD date, from calendar + calendar_dates. */
export function activeServices(calendar, calendarDates, yyyymmdd) {
	const date = new Date(
		Date.UTC(
			Number(yyyymmdd.slice(0, 4)),
			Number(yyyymmdd.slice(4, 6)) - 1,
			Number(yyyymmdd.slice(6, 8)),
		),
	);
	const dayField = [
		"sunday",
		"monday",
		"tuesday",
		"wednesday",
		"thursday",
		"friday",
		"saturday",
	][date.getUTCDay()];
	const active = new Set();
	for (const row of calendar) {
		if (
			row[dayField] === "1" &&
			row.start_date <= yyyymmdd &&
			yyyymmdd <= row.end_date
		)
			active.add(row.service_id);
	}
	for (const row of calendarDates) {
		if (row.date !== yyyymmdd) continue;
		if (row.exception_type === "1") active.add(row.service_id);
		else if (row.exception_type === "2") active.delete(row.service_id);
	}
	return active;
}
