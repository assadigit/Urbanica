import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The deploy target stays a static-asset site (docs/SPEC.md "Technology"):
 * Cloudflare Workers with `assets.directory = ./dist` and the SPA fallback —
 * no Worker script. This matters for the map-detail round because the whole
 * point of the plain-tile packaging is that no Worker code is needed
 * (spec-map-detail.md §2: "Plain tile files are the only packaging that
 * works without a Worker script: Cloudflare's static assets never answer a
 * byte-range request with 206, so PMTiles archives cannot be served").
 *
 * URBANICA_WRANGLER redirects the read for the QA failure demonstration
 * (a stand-in config with a `main` script must turn the gate red).
 */
const configPath = process.env.URBANICA_WRANGLER
  ? path.resolve(process.env.URBANICA_WRANGLER)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../wrangler.jsonc");

const config = JSON.parse(readFileSync(configPath, "utf8"));

describe("Cloudflare deploy config", () => {
  it("serves the vite build output", () => {
    expect(config.assets?.directory).toBe("./dist");
  });

  it("falls back to index.html so direct loads of any route work", () => {
    expect(config.assets?.not_found_handling).toBe("single-page-application");
  });

  it("stays assets-only: no Worker script is deployed", () => {
    // A `main` field would deploy a Worker entry point; the site must keep
    // serving from static assets only (free plan, unlimited static requests).
    expect(config.main, "wrangler.jsonc must not define main — the deployment is assets-only").toBeUndefined();
    expect(config.build?.command, "wrangler.jsonc must not build a Worker").toBeUndefined();
  });
});
