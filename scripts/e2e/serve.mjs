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
 * Test mode (--fixture <dir>, contract orchestrator/CONTRACTS-DETAIL.md §8):
 * the committed fixture tests/fixtures/detail-tiles/ is mapped over the
 * served paths, so the browser gates run against the curated 24-tile set —
 * never against a full data set that may or may not be published on the
 * branch under test:
 *
 *   /data/detail/{z}/{x}/{y}.pbf → <fixture>/detail/…     (24 tiles; the
 *        rest of the metropolis is ABSENT on purpose — the missing-tile →
 *        404 → empty-tile path of the `urbanica-tiles` protocol)
 *   /data/detail.json           → <fixture>/detail.json
 *   /data/transit/…             → <fixture>/transit/…
 *   /data/shopping.json         → <fixture>/shopping.json
 *   /sprites/…                  → <fixture>/sprites/…     (stub sprite)
 *
 * Mapped prefixes resolve ONLY against the fixture: a file the fixture
 * lacks is a 404 (never a silent fall-through to dist/, which after lane
 * A merges would serve the real 12,446-tile set and hide the missing-tile
 * path the fixture exists to exercise). Everything else comes from the
 * build output as usual.
 *
 * Usage: node scripts/e2e/serve.mjs [--dir dist] [--port 4173]
 *                                    [--fixture tests/fixtures/detail-tiles]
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
const fixtureRoot = arg("fixture", "") ? path.resolve(arg("fixture")) : null;

if (!existsSync(path.join(root, "index.html"))) {
  console.error(`no build in ${root} — run "npm run build" first`);
  process.exit(1);
}

/** url prefix/exact path → directory or file inside the fixture (CONTRACTS-DETAIL §8) */
const fixtureMap = fixtureRoot
  ? [
      { prefix: "/data/detail/", to: path.join(fixtureRoot, "detail") },
      { prefix: "/data/transit/", to: path.join(fixtureRoot, "transit") },
      { prefix: "/sprites/", to: path.join(fixtureRoot, "sprites") },
      { match: "/data/detail.json", to: path.join(fixtureRoot, "detail.json") },
      { match: "/data/shopping.json", to: path.join(fixtureRoot, "shopping.json") },
    ]
  : [];

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".geojson": "application/geo+json",
  ".pbf": "application/x-protobuf",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".map": "application/json",
  ".woff2": "font/woff2",
};

/** gzip-able text types (pbf tiles and images stay as-is) */
const compressible = new Set([".html", ".js", ".css", ".json", ".geojson", ".svg", ".map"]);

const serve = (request, response, file) => {
  const ext = path.extname(file);
  const headers = {
    "content-type": types[ext] ?? "application/octet-stream",
    "cache-control": "no-store",
  };
  const acceptsGzip = (request.headers["accept-encoding"] ?? "").includes("gzip");
  const size = statSync(file).size;
  if (acceptsGzip && compressible.has(ext)) {
    headers["content-encoding"] = "gzip";
    response.writeHead(200, headers);
    createReadStream(file).pipe(createGzip()).pipe(response);
  } else {
    headers["content-length"] = String(size);
    response.writeHead(200, headers);
    if (size === 0) response.end(); // the fixture's zero-byte empty tile
    else createReadStream(file).pipe(response);
  }
};

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  const pathname = decodeURIComponent(url.pathname);

  // test mode first: the fixture is the served data set for mapped paths
  const mapped = fixtureMap.find(
    (entry) => (entry.prefix && pathname.startsWith(entry.prefix)) || (entry.match && pathname === entry.match),
  );
  if (mapped) {
    const rest = mapped.prefix ? pathname.slice(mapped.prefix.length) : "";
    const file = path.join(mapped.to, rest);
    // a mapped path must stay inside the fixture (no ../ escapes, no empty parts)
    const parts = rest.split("/");
    if (rest !== "" && parts.some((part) => part === ".." || part === "")) {
      response.writeHead(404, { "content-type": "text/plain" });
      response.end("not found");
      return;
    }
    if (existsSync(file) && statSync(file).isFile()) {
      serve(request, response, file);
    } else {
      // absent from the fixture = the missing-tile path. Cloudflare's
      // `single-page-application` fallback answers 200 text/html here (as
      // measured on the live deploy for /data/detail.json), and the
      // urbanica-tiles protocol handler must turn that into an empty tile
      // (CONTRACTS-DETAIL §4). The stub serves the same shape so the e2e
      // gates exercise the production path, not a local 404 shortcut.
      response.writeHead(200, { "content-type": types[".html"], "cache-control": "no-store" });
      createReadStream(path.join(root, "index.html")).pipe(response);
    }
    return;
  }

  let file = path.join(root, pathname);

  const sendIndex = () => {
    response.writeHead(200, { "content-type": types[".html"], "cache-control": "no-store" });
    createReadStream(path.join(root, "index.html")).pipe(response);
  };

  if (!pathname.startsWith("/assets/") && !path.extname(pathname) && !existsSync(file)) {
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
      file = indexPath;
    } else {
      response.writeHead(404, { "content-type": "text/plain" });
      response.end("not found");
      return;
    }
  }

  serve(request, response, file);
});

server.listen(port, "127.0.0.1", () => {
  const size = statSync(path.join(root, "index.html")).size;
  const fixtureNote = fixtureRoot
    ? `; fixture ${fixtureRoot} mapped at /data (detail, transit, shopping.json) and /sprites`
    : "";
  console.log(
    `serving ${root} (index.html ${size} bytes) at http://127.0.0.1:${port}/ with gzip + SPA fallback${fixtureNote}`,
  );
});
