/**
 * Static server for the built app, for Playwright (webServer) and local
 * preview. Mirrors how the site behaves on Cloudflare Workers so the
 * browser gates measure what users get:
 *   - gzip when the client accepts it (Cloudflare always compresses JSON/JS;
 *     vite preview does not, which made early timings ~3x too slow)
 *   - SPA fallback: unknown paths without a file extension return
 *     index.html with 200 (the Workers `not_found_handling:
 *     "single-page-application"` behaviour)
 *   - .pbf street tiles served as raw bytes (any content type works for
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
	let pathname = decodeURIComponent(url.pathname);
	let file = path.join(root, pathname);

	const sendIndex = () => {
		response.writeHead(200, { "content-type": types[".html"], "cache-control": "no-store" });
		createReadStream(path.join(root, "index.html")).pipe(response);
	};

	if (
		!pathname.startsWith("/assets/") &&
		!path.extname(pathname) &&
		!existsSync(file)
	) {
		sendIndex(); // SPA fallback for /suburbs/carlton and friends
		return;
	}
	if (existsSync(file) && statSync(file).isFile()) {
		// keep the trailing-slash directory form working
	} else {
		// assets and data files must really exist; missing ones are 404s
		// (never a fallback — silent HTML would hide broken data links)
		const indexPath = path.join(file, "index.html");
		if (existsSync(indexPath)) {
			pathname = `${pathname}/index.html`;
			file = indexPath;
		} else {
			response.writeHead(404, { "content-type": "text/plain" });
			response.end("not found");
			return;
		}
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
