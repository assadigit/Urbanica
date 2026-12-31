/**
 * Asset budget gate (orchestrator/CONTRACTS-DETAIL.md §6, spec-map-detail.md
 * §7 "Asset budget"). The budgets bind public/data/ — the free Cloudflare
 * plan allows 20,000 files per version and the round keeps a safety margin:
 *
 *   | files under public/data/                | < 15,000          |
 *   | bytes under public/data/detail/         | < 70 MB           |
 *   | bytes under public/data/transit/        | < 3 MB            |
 *   | public/data/shopping.json               | < 1.5 MB          |
 *     (§6 amendment, the REQUEST-1 port of 31 December 2026: the owner's
 *      ruling lands the Round 4 newcomer retail kinds in the shopping
 *      index, growing it from 1,889 to ~5,200 places)                |
 *   | public/sprites/shopping.* (with @2x)    | < 150 KB          |
 *   | largest single file under public/data/  | ≤ 1 MB            |
 *     (search-index.json ≤ 3 MB and shopping.json ≤ 1.5 MB excepted —
 *      §6 amendments: the searchable index joined from the search round
 *      at 2.6 MB; the shopping index carries the newcomer kinds)      |
 *   | zooms under public/data/detail/         | 14 and 15 only    |
 *
 * "Correct in both states" (round baseline): on the contract commit
 * public/data holds ~150 files and no detail set — every row is trivially
 * green because it measures what exists. When lane A publishes the real
 * 12,446-tile set the same assertions bind it. A budget row never skips
 * because a directory is missing; it only ever measures less.
 *
 * Units are binary (KB = 1024 B, MB = 1024² B), matching the platform's
 * own "25 MiB per file" convention.
 *
 * Failure demonstration: URBANICA_PUBLIC=<dir> redirects every read to a
 * stand-in tree (used by the QA report to show each row going red on a
 * deliberately broken copy — never on the repository itself).
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** The public/ tree to measure: the repository's own, or a stand-in for the failure demonstration. */
const PUBLIC_ROOT = path.resolve(ROOT, process.env.URBANICA_PUBLIC ?? "public");
const DATA_DIR = path.join(PUBLIC_ROOT, "data");
const DETAIL_DIR = path.join(DATA_DIR, "detail");
const TRANSIT_DIR = path.join(DATA_DIR, "transit");
const SPRITES_DIR = path.join(PUBLIC_ROOT, "sprites");

const KB = 1024;
const MB = 1024 * 1024;

type Walk = { files: number; bytes: number; largest: { file: string; bytes: number } | null };

/** Recursive inventory of a directory (missing directory: nothing to measure). */
const walk = (dir: string): Walk => {
  const out: Walk = { files: 0, bytes: 0, largest: null };
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = walk(full);
      out.files += nested.files;
      out.bytes += nested.bytes;
      if (nested.largest && (!out.largest || nested.largest.bytes > out.largest.bytes)) out.largest = nested.largest;
    } else if (entry.isFile()) {
      const bytes = statSync(full).size;
      out.files += 1;
      out.bytes += bytes;
      if (!out.largest || bytes > out.largest.bytes) out.largest = { file: path.relative(PUBLIC_ROOT, full), bytes };
    }
  }
  return out;
};

/** The zoom directory names directly under public/data/detail/ (["14","15"] when healthy). */
const detailZooms = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : [];

/** The sprite files the round's build writes (shopping.{json,png} and @2x). */
const spriteFiles = (dir: string): { file: string; bytes: number }[] => {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /^shopping(\.json|\.png|@2x\.json|@2x\.png)$/.test(name))
    .map((name) => ({ file: name, bytes: statSync(path.join(dir, name)).size }));
};

describe("asset budget (CONTRACTS-DETAIL §6)", () => {
  it("holds fewer than 15,000 files under public/data/", () => {
    const data = walk(DATA_DIR);
    expect(
      data.files,
      `public/data holds ${data.files} files (budget 15,000; the free plan allows 20,000 per version)`,
    ).toBeLessThan(15_000);
  });

  it("keeps public/data/detail/ under 70 MB", () => {
    const detail = walk(DETAIL_DIR);
    expect(
      detail.bytes,
      `public/data/detail holds ${detail.files} files, ${detail.bytes} bytes (budget 70 MB = ${70 * MB} bytes)`,
    ).toBeLessThan(70 * MB);
  });

  it("keeps public/data/transit/ under 3 MB", () => {
    const transit = walk(TRANSIT_DIR);
    expect(
      transit.bytes,
      `public/data/transit holds ${transit.files} files, ${transit.bytes} bytes (budget 3 MB = ${3 * MB} bytes)`,
    ).toBeLessThan(3 * MB);
  });

  it("keeps public/data/shopping.json under 1.5 MB", () => {
    // §6 amendment (the REQUEST-1 port, 31 December 2026): the owner's ruling
    // lands the Round 4 newcomer retail kinds in the shopping index — cheap
    // eats, Middle-Eastern and Iranian grocers, printing, bicycle shops, the
    // op-shop chain recoveries — growing it from 1,889 to ~5,200 places
    // (still one lazy fetch off the opening view, gzipped on the wire)
    const file = path.join(DATA_DIR, "shopping.json");
    if (!existsSync(file)) return; // not published yet: nothing to measure
    const bytes = statSync(file).size;
    expect(bytes, `public/data/shopping.json is ${bytes} bytes (budget 1.5 MB = ${1536 * KB} bytes)`).toBeLessThan(
      1536 * KB,
    );
  });

  it("keeps the shopping sprite (shopping.* and @2x) under 150 KB", () => {
    const files = spriteFiles(SPRITES_DIR);
    if (files.length === 0) return; // not published yet: nothing to measure
    const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
    expect(
      bytes,
      `public/sprites/shopping sprite files (${files.map((f) => `${f.file} ${f.bytes} B`).join(", ")}) total ${bytes} bytes (budget 150 KB = ${150 * KB} bytes)`,
    ).toBeLessThan(150 * KB);
  });

  it("keeps every file under public/data/ at or under 1 MB (search-index.json ≤ 3 MB, shopping.json ≤ 1.5 MB)", () => {
    // §6 amendments: the searchable index (CONTRACTS-DETAIL §14, joined from
    // the search-everything round) and the shopping index (the REQUEST-1
    // port's ruling) are generated files — the 1 MB per-file row was written
    // for the many small tile files; each index carries its own budget
    // (Cloudflare's free plan caps a single asset at 25 MiB).
    const SEARCH_INDEX = path.join(DATA_DIR, "search-index.json");
    const SHOPPING_INDEX = path.join(DATA_DIR, "shopping.json");
    const files: { file: string; bytes: number }[] = [];
    const collect = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) collect(full);
        else if (full !== SEARCH_INDEX && full !== SHOPPING_INDEX)
          files.push({ file: path.relative(PUBLIC_ROOT, full), bytes: statSync(full).size });
      }
    };
    collect(DATA_DIR);
    const largestExIndex = files.reduce((win, f) => (f.bytes > win.bytes ? f : win), { file: "", bytes: 0 });
    expect(files.length, "public/data must contain files to measure").toBeGreaterThan(0);
    expect(
      largestExIndex.bytes,
      `the largest file under public/data/ (the two indexes excepted) is ${largestExIndex.file} at ${largestExIndex.bytes} bytes (budget 1 MB = ${MB} bytes)`,
    ).toBeLessThanOrEqual(MB);
    if (existsSync(SEARCH_INDEX)) {
      const indexBytes = statSync(SEARCH_INDEX).size;
      expect(
        indexBytes,
        `public/data/search-index.json is ${indexBytes} bytes (§14 budget 3 MB = ${3 * MB} bytes)`,
      ).toBeLessThanOrEqual(3 * MB);
    }
    if (existsSync(SHOPPING_INDEX)) {
      const indexBytes = statSync(SHOPPING_INDEX).size;
      expect(
        indexBytes,
        `public/data/shopping.json is ${indexBytes} bytes (§6 amendment budget 1.5 MB = ${1536 * KB} bytes)`,
      ).toBeLessThanOrEqual(1536 * KB);
    }
  });

  it("holds only zooms 14 and 15 under public/data/detail/", () => {
    const zooms = detailZooms(DETAIL_DIR);
    expect(
      zooms,
      `public/data/detail zoom directories are [${zooms.join(", ")}] — the contract allows exactly 14 and 15 (zoom 16 overzooms the z15 tiles)`,
    ).toEqual(zooms.filter((zoom) => zoom === "14" || zoom === "15"));
  });
});
