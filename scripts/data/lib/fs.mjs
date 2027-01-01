// File-system kernel of the data pipeline (A5, refactor/a5-pipeline-kernel):
// the one place that turns bytes into files. Everything a builder publishes
// goes through here, so the whole pipeline inherits two properties —
//
//   1. Atomicity. A product file is never seen half-written: writers stage a
//      temp file next to the target and rename it into place (rename(2) on the
//      same filesystem is atomic), and a builder that replaces a whole
//      directory (detail tiles, transit, sprite) stages a sibling directory,
//      runs its budgets and required-place gates on the STAGED tree, and
//      swaps only after they pass. Today `build-detail-tiles.mjs` instead
//      deletes the live 12,446-tile set before the first tile is written, so
//      a later gate failure leaves the set empty (recon inventory §4).
//   2. Determinism of layout. `writeJsonAtomic` keeps each lane's exact
//      serialisation through its `indent` option — compact for the data
//      products (`JSON.stringify(data)` + newline, `lib/shared.mjs`
//      writeJson's bytes), tabs for the media products
//      (`scripts/media/lib/wiki.mjs` writeJson's bytes).
//
// No builder imports this yet (PR 1 lands the kernel with its tests; the
// builder PRs switch to it one at a time, each with its two-run byte-identical
// proof). `ROOT`/`readJson`/`readText` are repo-relative conveniences; the
// writers take absolute paths so media/context callers resolve their own.
import {
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..", "..", "..");

export function readJson(rel) {
	return JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));
}

export function readText(rel) {
	return readFileSync(path.join(ROOT, rel), "utf8");
}

/**
 * Write text to `target` atomically: `<target>.<pid>.tmp` in the same
 * directory, then rename over the target. A failure at any point (including
 * serialisation, which happens before the temp file exists) leaves the
 * previous bytes of `target` intact and no temp residue behind.
 */
export function writeTextAtomic(target, text) {
	mkdirSync(path.dirname(target), { recursive: true });
	const tmp = `${target}.${process.pid}.tmp`;
	try {
		writeFileSync(tmp, text);
		renameSync(tmp, target);
	} catch (error) {
		rmSync(tmp, { force: true });
		throw error;
	}
	return target;
}

/**
 * Write JSON atomically with a lane's exact serialisation:
 * `JSON.stringify(data, null, indent)` + trailing newline. Default `indent`
 * is `null` = the data lane's compact form (byte-identical to
 * `lib/shared.mjs` `writeJson`); the media lane passes `"\t"`
 * (`scripts/media/lib/wiki.mjs` `writeJson`'s form).
 */
export function writeJsonAtomic(target, data, { indent = null } = {}) {
	return writeTextAtomic(target, `${JSON.stringify(data, null, indent)}\n`);
}

/**
 * Replace the directory at `target` atomically: stage a sibling directory,
 * `build(stage)` the whole new content inside it, `validate(stage)` the
 * staged tree (budgets, required places — anything that must gate the swap),
 * then swap with two renames (target → `…-stage-<pid>.previous`,
 * stage → target) and delete the previous tree. On any failure the live
 * target is untouched and the stage is swept.
 *
 * Stale stages — leftovers of a crashed run, named `.<basename>-stage-<pid>`
 * (and their `.previous` twins) — are swept on entry, but only when their
 * pid is no longer alive, so a concurrent build's stage is never removed
 * under it (a sweep-by-pattern like build-geography's would be; there the
 * risk is accepted because geography stages files, not directories).
 */
export function replaceDirectoryAtomic({
	target,
	build,
	validate = null,
	stageName = null,
}) {
	const parent = path.dirname(target);
	const base = path.basename(target);
	const stage = path.resolve(
		parent,
		stageName ?? `.${base}-stage-${process.pid}`,
	);
	sweepStaleStages(parent, base);
	rmSync(stage, { recursive: true, force: true });
	mkdirSync(stage, { recursive: true });
	try {
		build(stage);
		validate?.(stage);
		const previous = `${stage}.previous`;
		rmSync(previous, { recursive: true, force: true });
		const hadTarget = existsSync(target);
		if (hadTarget) renameSync(target, previous);
		try {
			renameSync(stage, target);
		} catch (error) {
			if (hadTarget) renameSync(previous, target); // put the live set back
			throw error;
		}
		rmSync(previous, { recursive: true, force: true });
	} finally {
		rmSync(stage, { recursive: true, force: true }); // no-op after a successful swap
	}
	return target;
}

/** Remove dead stages of `base`: `.<base>-stage-<pid>` and `…-stage-<pid>.previous` whose pid is not alive. */
function sweepStaleStages(parent, base) {
	const pattern = new RegExp(
		`^\\.${escapeRegExp(base)}-stage-(\\d+)(\\.previous)?$`,
	);
	let entries;
	try {
		entries = readdirSync(parent);
	} catch {
		return; // parent does not exist yet: nothing to sweep
	}
	for (const entry of entries) {
		const match = pattern.exec(entry);
		if (!match) continue;
		const pid = Number.parseInt(match[1], 10);
		if (pid === process.pid || processAlive(pid)) continue;
		rmSync(path.join(parent, entry), { recursive: true, force: true });
	}
}

function processAlive(pid) {
	try {
		process.kill(pid, 0); // signal 0: existence check only
		return true;
	} catch (error) {
		return error.code === "EPERM"; // exists, owned by another user
	}
}

function escapeRegExp(text) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
