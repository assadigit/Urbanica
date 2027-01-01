// pmtiles kernel (A5, refactor/a5-pipeline-kernel): the one CLI-resolution,
// CLI-download and extract routine for the two Protomaps readers the recon
// counted (build-detail-tiles.mjs l. 53–97 — config-driven, resolves the
// binary from $URBANICA_PMTILES_CLI, the configured path (unless "auto"),
// the cache dir, /tmp/pmtiles or PATH, downloads with curl when none is
// found — and build-walkability.mjs `ensureExtract` — env and cache dir
// only, downloads with fetchWithRetry). The kernel takes
// build-detail-tiles' fuller resolution and walkability's retry-based
// download as the defaults; both stay parameterised so each caller migrates
// with today's exact URLs and pins. No builder imports this yet.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fetchWithRetry } from "./retry.mjs";

/**
 * Find a go-pmtiles binary: $URBANICA_PMTILES_CLI (default), the configured
 * path (config value "auto" = no configured candidate), `<cacheDir>/pmtiles`,
 * /tmp/pmtiles, then PATH (`which`). Returns null when none exists.
 */
export function findPmtilesCli({
	env = process.env.URBANICA_PMTILES_CLI,
	configured = null,
	cacheDir,
}) {
	const candidates = [
		env,
		configured === "auto" ? null : configured,
		path.join(cacheDir, "pmtiles"),
		"/tmp/pmtiles",
	].filter(Boolean);
	for (const candidate of candidates)
		if (existsSync(candidate)) return candidate;
	try {
		return execFileSync("which", ["pmtiles"]).toString().trim() || null;
	} catch {
		return null;
	}
}

/**
 * Download the pinned go-pmtiles release into `cacheDir` and unpack it.
 * `fetchBinary(releaseUrl, tarPath)` is the download step — default: the
 * retry-based fetch walkability uses (`fetchWithRetry`, 3 tries, 15 s
 * waits); build-detail-tiles' curl call is a drop-in alternative for its
 * migration. Returns the path of the unpacked binary.
 */
export async function downloadPmtilesCli({
	releaseUrl,
	cacheDir,
	fetchBinary = fetchTarball,
}) {
	mkdirSync(cacheDir, { recursive: true });
	const tar = path.join(cacheDir, "go-pmtiles.tar.gz");
	await fetchBinary(releaseUrl, tar);
	execFileSync("tar", ["-xzf", tar, "-C", cacheDir]);
	const cli = path.join(cacheDir, "pmtiles");
	if (!existsSync(cli))
		throw new Error("go-pmtiles binary not found after download");
	return cli;
}

/** Run `pmtiles extract` over a region file into `extractPath`. `exec` is injectable for tests. */
export function pmtilesExtract({
	cli,
	archiveUrl,
	extractPath,
	region,
	minZoom,
	maxZoom,
	downloadThreads = 16,
	exec = execFileSync,
}) {
	exec(
		cli,
		[
			"extract",
			archiveUrl,
			extractPath,
			`--region=${region}`,
			`--minzoom=${minZoom}`,
			`--maxzoom=${maxZoom}`,
			`--download-threads=${downloadThreads}`,
		],
		{ stdio: "inherit" },
	);
	return extractPath;
}

/**
 * The whole cached flow of the two readers: an existing extract is reused
 * as is; otherwise resolve the CLI (downloading the release when
 * `releaseUrl` is given and none is found) and cut the extract now.
 */
export async function ensurePmtilesExtract({
	extractPath,
	archiveUrl,
	region,
	minZoom,
	maxZoom,
	cacheDir,
	configured = null,
	downloadThreads = 16,
	releaseUrl = null,
	fetchBinary = fetchTarball,
}) {
	if (existsSync(extractPath)) return extractPath;
	mkdirSync(cacheDir, { recursive: true });
	let cli = findPmtilesCli({ configured, cacheDir });
	if (!cli) {
		if (!releaseUrl)
			throw new Error(
				`no pmtiles CLI found for ${extractPath} and no releaseUrl to download one`,
			);
		cli = await downloadPmtilesCli({ releaseUrl, cacheDir, fetchBinary });
	}
	return pmtilesExtract({
		cli,
		archiveUrl,
		extractPath,
		region,
		minZoom,
		maxZoom,
		downloadThreads,
	});
}

/** Default download: walkability's retry fetch into the tarball path. */
async function fetchTarball(url, tarPath) {
	const res = await fetchWithRetry(url, { tries: 3, waitMs: 15000 });
	writeFileSync(tarPath, Buffer.from(await res.arrayBuffer()));
}
