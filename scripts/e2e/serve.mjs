/**
 * Static server for the built app, for Playwright (webServer) and local
 * preview. Mirrors how the site behaves on Cloudflare Workers so the
 * browser gates measure what users get:
 *   - gzip when the client accepts it (Cloudflare always compresses JSON/JS;
 *     vite preview does not, which made early timings ~3x too slow)
 *   - SPA fallback for EVERY missing path, extensions included: the Workers
 *     `not_found_handling: "single-page-application"` answers a missing tile
 *     or data file with index.html and 200 (verified live 29 December 2026:
 *     https://urbanica.urbanica.workers.dev/data/streets/99/0/0.pbf →
 *     200 text/html). A 404 here would make Chromium log "Failed to load
 *     resource" for every gap in the tile set — a console error production
 *     never emits, so the gates would measure the wrong thing.
 *   - .pbf tiles served as raw bytes (any content type works for
 *     MapLibre's arraybuffer loader)
 *
 * Usage: node scripts/e2e/serve.mjs [--dir dist] [--port 4173]
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createGzip } from "node:zlib";
import path from "node:path";
import { createServer } from "node:http";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i !== -1 ? args[i + 1] : fallback;
};
const root = path.resolve(arg("dir", "dist"));
const port = Number.parseInt(arg("port", "4173"), 10);

if (!existsSync(path.join(root, "index.html"))) {
	console.error(`no build in ${root} — run "npm run build" first`);
	process.exit(1);
}

const types = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json",
	".geojson": "application/geo+json",
	".pbf": "application/x-protobuf",
	".svg": "image/svg+xml",
	".png": "image/png",
	".ico": "image/x-icon",
	".map": "application/json",
	".woff2": "font/woff2",
};

/** gzip-able text types (pbf tiles and images stay as-is) */
const compressible = new Set([".html", ".js", ".css", ".json", ".geojson", ".svg", ".map"]);

const server = createServer((request, response) => {
	const url = new URL(request.url ?? "/", "http://localhost");
	const pathname = decodeURIComponent(url.pathname);
	let file = path.join(root, pathname);

	const sendIndex = () => {
		response.writeHead(200, { "content-type": types[".html"], "cache-control": "no-store" });
		createReadStream(path.join(root, "index.html")).pipe(response);
	};

	if (existsSync(file) && statSync(file).isFile()) {
		// served below
	} else if (existsSync(path.join(file, "index.html"))) {
		// keep the trailing-slash directory form working
		file = path.join(file, "index.html");
	} else {
		sendIndex(); // the Workers SPA fallback: every missing path is the page
		return;
	}

	const ext = path.extname(file);
	const headers = {
		"content-type": types[ext] ?? "application/octet-stream",
		"cache-control": "no-store",
	};
	const acceptsGzip = (request.headers["accept-encoding"] ?? "").includes("gzip");
	if (acceptsGzip && compressible.has(ext)) {
		headers["content-encoding"] = "gzip";
		response.writeHead(200, headers);
		createReadStream(file).pipe(createGzip()).pipe(response);
	} else {
		headers["content-length"] = String(statSync(file).size);
		response.writeHead(200, headers);
		createReadStream(file).pipe(response);
	}
});

server.listen(port, "127.0.0.1", () => {
	const size = statSync(path.join(root, "index.html")).size;
	console.log(
		`serving ${root} (index.html ${size} bytes) at http://127.0.0.1:${port}/ with gzip + SPA fallback`,
	);
});
