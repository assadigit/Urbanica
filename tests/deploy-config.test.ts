import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const config = JSON.parse(readFileSync(fileURLToPath(new URL("../wrangler.jsonc", import.meta.url)), "utf8"));

describe("Cloudflare deploy config", () => {
  it("serves the vite build output", () => {
    expect(config.assets?.directory).toBe("./dist");
  });

  it("falls back to index.html so direct loads of any route work", () => {
    expect(config.assets?.not_found_handling).toBe("single-page-application");
  });
});
