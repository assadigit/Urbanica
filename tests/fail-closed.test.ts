/**
 * Fail-closed release gate (spec.md §6.5, CONTRACTS §3.7): when a critical
 * geographic gate fails, the data build must exit non-zero and leave the
 * previous public/data/* files byte-identical.
 *
 * The builder is exercised through its public interface only — a temp
 * copy of scripts/, config/ and public/data/ is driven with a poisoned
 * SOURCE: a local stub of the Vicmap Admin FeatureServer that answers
 * the LGA layer with 30 canonical LGAs plus MITCHELL (YARRA RANGES
 * withheld). "Exactly the 31 expected LGAs and nothing else" is a
 * critical gate, so the build must refuse to publish. The real files
 * under public/data/ are never touched: every path the builder can
 * resolve is inside the temp copy (its own git repo, so a buildCommit
 * lookup works) and the network is never used.
 *
 * The builder path follows Agent A's progress file
 * (docs/progress/A-GEOGRAPHY.md: scripts/data/build-geography.mjs).
 */
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	cpSync,
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { ROOT, readJsonFile } from "./lib/geo";

const BUILDER = "scripts/data/build-geography.mjs";
const BUILD_TIMEOUT_MS = 180_000;

/** sha256 of every file under a directory, keyed by the path relative to that directory. */
const fingerprint = (directory: string): Record<string, string> => {
	const out: Record<string, string> = {};
	const walk = (relative: string): void => {
		for (const entry of readdirSync(path.join(directory, relative), {
			withFileTypes: true,
		})) {
			const rel = path.join(relative, entry.name);
			if (entry.isDirectory()) walk(rel);
			else
				out[rel] = createHash("sha256")
					.update(readFileSync(path.join(directory, rel)))
					.digest("hex");
		}
	};
	walk("");
	return out;
};

let stub: Server;
let stubUrl = "";
let work = "";

beforeAll(async () => {
	const fixture = readJsonFile<{ features: unknown[] }>(
		"tests/fixtures/poisoned-lgas.geojson",
	);
	const poisoned = JSON.stringify(fixture);

	// The stub Vicmap Admin service: LGA layer 9 answers with the poisoned
	// set, the locality layer 11 with an empty but complete response, and
	// every other path with the service metadata the builders read.
	stub = createServer((request, response) => {
		const url = new URL(request.url ?? "/", "http://stub");
		const send = (body: unknown) => {
			response.writeHead(200, { "content-type": "application/json" });
			response.end(JSON.stringify(body));
		};
		const countOnly = url.searchParams.get("returnCountOnly") === "true";
		if (url.pathname === "/LGA/query") {
			send(
				countOnly ? { count: fixture.features.length } : JSON.parse(poisoned),
			);
			return;
		}
		if (url.pathname === "/LOC/query") {
			send(
				countOnly
					? { count: 0 }
					: {
							type: "FeatureCollection",
							features: [],
							exceededTransferLimit: false,
							properties: { exceededTransferLimit: false },
						},
			);
			return;
		}
		if (url.pathname === "/LGA" || url.pathname === "/LOC") {
			send({
				name:
					url.pathname === "/LGA"
						? "Local Government Area Boundaries (aligned to Property)"
						: "Locality Boundaries (aligned to Property)",
				layerId: url.pathname === "/LGA" ? 9 : 11,
				maxRecordCount: 2000,
				editingInfo: { lastEditDate: "2026-12-18T22:50:54Z" },
				advancedQueryCapabilities: { supportsPagination: true },
			});
			return;
		}
		response.writeHead(404, { "content-type": "application/json" });
		response.end(JSON.stringify({ error: "stub has no such layer" }));
	});
	await new Promise<void>((resolve) => stub.listen(0, "127.0.0.1", resolve));
	const address = stub.address();
	if (!address || typeof address === "string")
		throw new Error("stub server has no port");
	stubUrl = `http://127.0.0.1:${address.port}`;

	// The temp copy: everything the builder may resolve, nothing else.
	work = mkdtempSync(path.join(tmpdir(), "urbanica-failclosed-"));
	for (const dir of ["scripts", "config", "public"])
		cpSync(path.join(ROOT, dir), path.join(work, dir), { recursive: true });
	cpSync(path.join(ROOT, "package.json"), path.join(work, "package.json"));
	symlinkSync(
		realpathSync(path.join(ROOT, "node_modules")),
		path.join(work, "node_modules"),
		"dir",
	);

	// Poison the copy's config: every Vicmap Admin source URL points at
	// the stub (layer 9 → /LGA, layer 11 → /LOC), whatever A names the keys.
	const configPath = path.join(work, "config", "city.json");
	const config = JSON.parse(readFileSync(configPath, "utf8")) as {
		sources: Record<string, { url?: string }>;
	};
	let redirected = 0;
	for (const source of Object.values(config.sources ?? {})) {
		if (
			typeof source.url !== "string" ||
			!/Vicmap_Admin\/FeatureServer\/\d+/.test(source.url)
		)
			continue;
		const layer = /FeatureServer\/(\d+)/.exec(source.url)?.[1];
		source.url = `${stubUrl}/${layer === "9" ? "LGA" : "LOC"}/query`;
		redirected++;
	}
	if (redirected === 0)
		throw new Error(
			"config/city.json has no Vicmap Admin source URL to redirect — the poisoning strategy must be updated with Agent A's config",
		);
	writeFileSync(configPath, JSON.stringify(config, null, 2));

	// A one-commit git repo so a buildCommit lookup resolves inside the copy.
	// The lookup reads only `git rev-parse HEAD` and `git status --porcelain
	// -- scripts/data config`, so public/ (12,570 files) and the node_modules
	// symlink are ignored: committing them once cost several seconds of the
	// ~9.4 s hook and is what made beforeAll brush the default hook timeout
	// under full-suite load (Session 2 hardening; the paths are still all
	// present on disk — the fingerprint below walks the real copied files).
	writeFileSync(path.join(work, ".gitignore"), "public/\nnode_modules\n");
	const git = (args: string[]) =>
		spawnSync("git", args, { cwd: work, stdio: "pipe" });
	git(["init", "--quiet"]);
	git([
		"-c",
		"user.name=e-qa",
		"-c",
		"user.email=e-qa@example.invalid",
		"add",
		"-A",
	]);
	git([
		"-c",
		"user.name=e-qa",
		"-c",
		"user.email=e-qa@example.invalid",
		"commit",
		"--quiet",
		"-m",
		"fail-closed probe",
	]);
}, 300_000);

afterAll(async () => {
	await new Promise<void>((resolve) => stub?.close(() => resolve()));
	if (work) rmSync(work, { recursive: true, force: true });
}, 300_000);

it(
	"a critical LGA gate failure exits non-zero and leaves public/data byte-identical",
	async () => {
		const builderPath = path.join(work, BUILDER);
		expect(
			existsSync(builderPath),
			`${BUILDER} must exist (Agent A's geography builder, CONTRACTS §3.7)`,
		).toBe(true);

		const dataDir = path.join(work, "public", "data");
		const before = fingerprint(dataDir);

		const run = await new Promise<{ code: number | null; output: string }>(
			(resolve) => {
				const child: ChildProcess = spawn(process.execPath, [BUILDER], {
					cwd: work,
					env: {
						...process.env,
						CI: "",
						URBANICA_ALLOW_TEST_HOOKS: "",
						URBANICA_FETCH_LIMIT: "",
					},
					stdio: ["ignore", "pipe", "pipe"],
				});
				let output = "";
				child.stdout.on(
					"data",
					(chunk: Buffer) => (output += chunk.toString()),
				);
				child.stderr.on(
					"data",
					(chunk: Buffer) => (output += chunk.toString()),
				);
				const timer = setTimeout(() => child.kill("SIGKILL"), BUILD_TIMEOUT_MS);
				child.on("close", (code) => {
					clearTimeout(timer);
					resolve({ code, output });
				});
			},
		);

		expect(
			run.code,
			`builder must exit non-zero on a critical gate failure; output:\n${run.output}`,
		).not.toBe(0);
		expect(
			run.code,
			"the builder was killed by the timeout — it did not fail fast on the poisoned LGA set",
		).not.toBeNull();
		expect(
			run.output,
			"the failure must be the LGA membership gate (YARRA RANGES withheld, MITCHELL present), not an unrelated crash",
		).toMatch(
			/YARRA RANGES|MITCHELL|expected|unexpected|missing|gate|critical|31/i,
		);

		const after = fingerprint(dataDir);
		expect(
			Object.keys(after).sort(),
			"no file added or removed under public/data",
		).toEqual(Object.keys(before).sort());
		const changed = Object.keys(before).filter(
			(file) => before[file] !== after[file],
		);
		expect(changed, "files rewritten by a failed build").toEqual([]);
	},
	BUILD_TIMEOUT_MS + 30_000,
);
