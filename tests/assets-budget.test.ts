/**
 * Asset budget gate for the map-detail round (orchestrator/CONTRACTS-DETAIL.md
 * §12; docs/SPEC.md "Technology"). Cloudflare's free plan serves at most
 * 20,000 files per version, so the repository commits to 15,000 files under
 * public/data/; the detail tiles to 70 MB and the transit line files to
 * 3 MB, no single file over 1 MB; tiles at zooms 14 and 15 only; and
 * metadata (public/data/detail.json, public/data/transit/transit.json) that
 * agrees with the files on disk. Every failure message carries the measured
 * number and the limit.
 *
 * "MB" is read as 1,000,000 bytes — the stricter reading against the
 * contract's "70 MB", "3 MB" and "1 MB".
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const DATA = "public/data";
const MB = 1_000_000;

type Entry = { file: string; bytes: number };

/** Every file under a directory, with its size; an empty list when the directory is absent. */
const walk = (dir: string, out: Entry[] = []): Entry[] => {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file, out);
    else out.push({ file, bytes: statSync(file).size });
  }
  return out;
};

const total = (files: Entry[]) => files.reduce((sum, entry) => sum + entry.bytes, 0);
const largest = (files: Entry[]) => files.reduce((worst, entry) => (entry.bytes > worst.bytes ? entry : worst), { file: "", bytes: 0 });
const mb = (bytes: number) => `${(bytes / MB).toFixed(2)} MB (${bytes.toLocaleString("en-AU")} bytes)`;

const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));

describe("asset budget (CONTRACTS-DETAIL §12)", () => {
  const all = walk(DATA);
  const detail = walk(`${DATA}/detail`);
  const tiles = detail.filter((entry) => entry.file.endsWith(".pbf"));
  const transit = walk(`${DATA}/transit`);

  it("keeps public/data/ under 15,000 files", () => {
    expect(all.length, `files under public/data/: ${all.length.toLocaleString("en-AU")} (limit 15,000)`).toBeLessThanOrEqual(15_000);
  });

  it("keeps public/data/detail/ under 70 MB with no file over 1 MB", () => {
    expect(detail.length, "tiles under public/data/detail/").toBeGreaterThan(0);
    const bytes = total(detail);
    expect(bytes, `public/data/detail/: ${mb(bytes)} (limit 70 MB)`).toBeLessThanOrEqual(70 * MB);
    const worst = largest(detail);
    expect(worst.bytes, `largest file ${worst.file}: ${mb(worst.bytes)} (limit 1 MB)`).toBeLessThanOrEqual(MB);
  });

  it("keeps public/data/transit/ under 3 MB with no file over 1 MB", () => {
    expect(transit.length, "files under public/data/transit/").toBeGreaterThan(0);
    const bytes = total(transit);
    expect(bytes, `public/data/transit/: ${mb(bytes)} (limit 3 MB)`).toBeLessThanOrEqual(3 * MB);
    const worst = largest(transit);
    expect(worst.bytes, `largest file ${worst.file}: ${mb(worst.bytes)} (limit 1 MB)`).toBeLessThanOrEqual(MB);
  });

  it("carries zooms 14 and 15 only under public/data/detail/", () => {
    const top = readdirSync(`${DATA}/detail`, { withFileTypes: true });
    expect(
      top
        .filter((entry) => !entry.isDirectory())
        .map((entry) => entry.name),
      "nothing but zoom folders sits directly under public/data/detail/",
    ).toEqual([]);
    const zooms = top.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    expect(zooms.filter((zoom) => zoom !== "14" && zoom !== "15"), `zoom folders under public/data/detail/: ${zooms.join(", ")}`).toEqual([]);
    const misplaced = detail.filter((entry) => !/^public\/data\/detail\/1[45]\/\d+\/\d+\.pbf$/.test(entry.file)).map((entry) => entry.file);
    expect(misplaced, "every tile sits at public/data/detail/<14|15>/<x>/<y>.pbf").toEqual([]);
  });

  it("detail.json agrees with the tiles on disk", () => {
    const meta = read(`${DATA}/detail.json`) as { tiles: number; bytes: number; minzoom: number; maxzoom: number };
    expect(meta.tiles, `detail.json.tiles (${meta.tiles}) against the ${tiles.length} .pbf files on disk`).toBe(tiles.length);
    // the metadata's own rounding is allowed: within 0.5 % of the sum of file sizes
    const bytes = total(tiles);
    expect(Math.abs(meta.bytes - bytes), `detail.json.bytes (${mb(meta.bytes)}) against the sum of the tiles' sizes (${mb(bytes)})`).toBeLessThanOrEqual(bytes * 0.005);
    expect(meta.minzoom, "detail.json.minzoom").toBe(14);
    expect(meta.maxzoom, "detail.json.maxzoom").toBe(15);
  });

  it("transit.json's file sizes equal the files", () => {
    const meta = read(`${DATA}/transit/transit.json`) as { files: Record<string, { path: string; bytes: number }> };
    const modes = Object.keys(meta.files).sort();
    expect(modes, "transit.json.files lists the three modes").toEqual(["bus", "train", "tram"]);
    for (const mode of modes) {
      const entry = meta.files[mode];
      const file = `public${entry.path}`;
      expect(existsSync(file), `${entry.path} exists`).toBe(true);
      const bytes = statSync(file).size;
      expect(entry.bytes, `transit.json.files.${mode}.bytes (${entry.bytes}) against ${entry.path} on disk (${bytes})`).toBe(bytes);
    }
  });
});
