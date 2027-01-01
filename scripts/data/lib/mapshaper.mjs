// mapshaper wrapper kernel (A5, refactor/a5-pipeline-kernel).
//
// One wrapper around the mapshaper CLI (already a devDependency) instead of
// the three the recon counted: lib/geo.mjs's `mapshaperRun` (this
// implementation, moved verbatim — it already cleans its temp dir with
// try/finally and caps maxBuffer; the cleanup call itself is node:fs rmSync
// instead of geo.mjs's `execFileSync("rm", ["-rf", dir])` — same effect, one
// fewer process), lib/shared.mjs's `mapshaperJson` (leaks
// `/tmp/urbanica-mapshaper-<pid>` on every call; PR 1 fixes the leak in
// place, and the builder PRs then converge on this module), and the direct
// `execFileSync` call in build-land-use.mjs. No builder imports this yet;
// geo.mjs keeps its own copy until the geography split migrates it.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./fs.mjs";

const CLI = path.join(ROOT, "node_modules", ".bin", "mapshaper");

/**
 * Run mapshaper over named GeoJSON inputs (layers of ONE dataset) and return
 * the layer named `layer` (default: the first input) as a FeatureCollection.
 * Extra layers are referenceable in `args` by `<name>.geojson` (clip masks).
 */
export function mapshaperRun(
	inputs,
	args,
	{ layer = Object.keys(inputs)[0], outOpts = {} } = {},
) {
	// layer: the layer to return (default: the first input); null = the single remaining layer
	// after commands that rename or merge layers.
	const dir = path.join(
		"/tmp",
		`urbanica-mapshaper-${process.pid}-${Date.now() % 1e6}`,
	);
	mkdirSync(dir, { recursive: true });
	try {
		for (const [name, json] of Object.entries(inputs))
			writeFileSync(path.join(dir, `${name}.geojson`), JSON.stringify(json));
		const flags = [
			"format=geojson",
			...Object.entries(outOpts).map(([k, v]) => `${k}=${v}`),
		];
		const inputFiles = Object.keys(inputs).map((n) => `${n}.geojson`);
		// several inputs are layers of one dataset (mapshaper 0.8.x otherwise runs them as a batch)
		const combine = inputFiles.length > 1 ? ["combine-files"] : [];
		const out = path.join(dir, "output.geojson");
		const target = layer === null ? [] : [`target=${layer}`];
		execFileSync(
			process.execPath,
			[CLI, ...inputFiles, ...combine, ...args, "-o", out, ...target, ...flags],
			{
				cwd: dir,
				stdio: "pipe",
				maxBuffer: 64 * 1024 * 1024,
			},
		);
		return asFeatureCollection(JSON.parse(readFileSync(out, "utf8")));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

/** mapshaper writes a layer without attribute fields as a GeometryCollection; normalise to features with empty properties. */
export function asFeatureCollection(json) {
	if (json.type === "FeatureCollection") return json;
	if (json.type === "GeometryCollection") {
		return {
			type: "FeatureCollection",
			features: json.geometries.map((geometry) => ({
				type: "Feature",
				properties: {},
				geometry,
			})),
		};
	}
	throw new Error(`unexpected mapshaper output type ${json.type}`);
}
