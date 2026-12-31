# A5 reconnaissance — data pipelines (read-only inventory)

Head inspected: `refactor/integration` @ `f43580f164d2f78e9f4de6cb45bab2b016f93ba2` (source identical to `main` @ `7389aeb1b6`; no `refactor/READY` existed while this was written).
Scope (A5 ownership): `scripts/data/`, `scripts/context/`, `scripts/media/`, `config/`. Every line reference below is to that head.

## 1. Size and shape

Code only (tests, JSON reports and fixtures excluded). Lines / bytes.

| File | Lines | Bytes | Shape today |
|---|---|---|---|
| scripts/data/build-walkability.mjs | 1,560 | 66,481 | one file; 2-space legacy style; module-level reads of `public/data/metro-boundary.geojson` and a `mkdirSync` of its cache at import |
| scripts/media/build-photos.mjs | 1,503 | 56,930 | functions + a 617-line `main()` (l. 880–1497); Biome tabs |
| scripts/data/build-search-index.mjs | 640 | 28,726 | linear top-level `await`, no `main()`, no `--out` |
| scripts/media/build-facts.mjs | 632 | 24,304 | function-based with an `isMain` guard; exports 11 names used by its test |
| scripts/media/lib/infobox.mjs | 718 | 23,522 | pure; wikitext scanner + renderer + field→fact + HTML population |
| scripts/media/lib/images.mjs | 601 | 20,989 | pure + sharp/ffmpeg encode; exports 20 names used by its test |
| config/city.json (985) / city.schema.json (577) | | | `additionalProperties: false`; 16 commits on the config, 14 on the schema |
| scripts/data/build-detail-tiles.mjs | 499 | 25,266 | linear top-level `await`; has `--out`, `--extract` |
| scripts/data/build-land-use.mjs | 439 | 17,336 | pure mapping (tested) + its own ArcGIS fetcher + mapshaper CSV union |
| scripts/media/check.mjs | 435 | 15,626 | Playwright checks in one `try` block |
| scripts/media/lib/wiki.mjs | 415 | 15,113 | Wikimedia client: throttle log, retries, 9 API wrappers, download |
| scripts/data/build-geography.mjs | 407 | 34,554 | linear top-level `await`; 40 gates (34 recorded + 6 `written-*`); atomic publish (temp dir + rename) |
| scripts/data/build-transit.mjs | 303 | 14,716 | exports 7 pure functions; download AND build run at import (no guard) |
| scripts/data/lib/geo.mjs / shared.mjs / arcgis.mjs | 334 / 218 / 129 | | the de-facto shared kernel (context already imports `data/lib`) |
| scripts/data/build-shopping-sprite.mjs | 249 | 10,572 | pure PNG codec + packing; side effects at import; no timestamps |
| scripts/context/build-context.mjs / build-cbd.mjs | 325 / 288 | | linear top-level `await`; hard-coded URLs; own geometry helpers |
| scripts/data/build-seifa.mjs / build-newcomer.mjs / build-water.mjs / build-parks.mjs / audit-legacy-coverage.mjs / build-all.mjs / build-suburbs.mjs | 134 / 119 / 64 / 53 / 162 / 26 / 5 | | small builders, tool, orchestrator, alias |
| scripts/media/candidates.mjs / sheets.mjs / calibrate.mjs | 203 / 76 / 79 | | review tools; write only under /tmp |

Totals: ≈ 10.5k lines of pipeline code (incl. 2.7k in the five lib modules), ≈ 3.6k lines of lane tests, 18.9k lines of tracked build reports under `scripts/media/reports/` (5 files).

Shipped-output facts read from the files (several README figures are stale): search-index.json holds **63,211** entries (README: 57,592), generated `2026-12-31T18:56:29.961Z`; detail.json 12,446 tiles / 42,969,852 bytes; shopping.json **5,165** stores (README: 1,889), services.json 2,338 places, both generated `2026-12-31T18:49:44.849Z`; qa-report.json records 34 gates (40 are evaluated; README says 33); metadata.json `generatedAt 2026-12-28T21:01:44.819Z`, `buildCommit c53892d1…`; facts.json 544 entries, photos.json 480 photos (960 files), both `generated 2026-12-29`.

Historical churn (commits touching the file): `config/city.json` 16, `city.schema.json` 14, `build-detail-tiles.mjs` 8, `lib/images.mjs` 5, `build-photos.mjs` 5; everything else ≤ 4. The newest and most-changed logic (Round 4: services, newcomer, retail kinds) lives in `build-detail-tiles.mjs` and `build-search-index.mjs`, which are still linear scripts.

## 2. Oversized scripts — the responsibilities each one mixes

**build-walkability.mjs (1,560)** — one file holds: 7 hard-coded source URLs/pins (l. 84–93, `PROTOMAPS_BUILD = "20261229"`); the frozen scoring model and weights (l. 95–115, exported); the OSM kind taxonomy (l. 122–207); a local projection and its own area function (l. 213–251); a third ArcGIS pager (l. 277–299); a JSON disk cache (l. 269–275); a pmtiles CLI download + extract (l. 302–331); tile addressing (l. 333–346); the tile scan (l. 355–470); graph conflation and CSR build (l. 491–702); the snapper (l. 710–772); FOI/SA1 fetchers (l. 775–853); a CSV parser (l. 857–881); GTFS unzip/calendar/frequency incl. the representative-Wednesday choice (l. 883–1026); the pure scoring functions (l. 1028–1130, exported); a Dijkstra measurer (l. 1156–1276); SA1→suburb area-share assignment (l. 1327–1405); output assembly and a 25-line calibration report (l. 1279–1556). Imports `pointInPolygons`, `fetchWithRetry`, `readJson`, `writeJson` from the kernel but never `CONFIG`.

**build-photos.mjs (1,503)** — arg parsing (135–179), title resolution (184–246), tiers/ordering (250–286), file management (290–308), the one-photo build with download + encode (312–578), statistics (582–654), two markdown renderers totalling 220 lines of templates (656–876), and `main()` (880–1497) with tier-3 budgeting, the 40 MB trim, orphan sweep and report carry-over between runs.

**build-geography.mjs (407)** — fetch, dissolve, bbox, regional fetch, locality fetch with proof, clip, sliver accounting, residual/leakage checks, properties, measured simplification (`simplifyMeasured`, l. 195–254), independent reference dissolve, WGS84 output validation, fringe/content/inner gates, budgets, metadata + QA assembly, atomic publish. Constants (`SCRIPT_VERSION`, `PRODUCTS`, `BUDGET_BYTES`, `FRINGE_PRESENT/ABSENT`) are in the script; `scriptVersions` are hand-written strings (l. 378).

**build-search-index.mjs (640)** — kinds table (57–137), street segment grid (193–250), tile scan (257–370), three index readers (373–450), street clustering (458–484), parks/water polygon collection and the reach test (486–546), suburb lookup (549–577), assembly (579–640). Input dir hard-coded (`public/data/detail`, l. 177); output written in place with the non-atomic `writeJson` (l. 626).

**build-detail-tiles.mjs (499)** — pmtiles CLI resolution/download/extract (57–97), tile math (100–112, exported), classification (114–158), shopping rules (160–176), services rules (178–202), locality lookup (204–237; copied verbatim into `build-newcomer.mjs` l. 32–64), the main loop (239–402), index assembly (404–422), metadata/outputs (430–466), budgets (468–491). `rmSync(outDir)` at l. 289 deletes the live 12,446-tile set before the first tile is written; the required-place/chain gates (l. 425–428) and the budgets (l. 468–491) run after writing.

**build-land-use.mjs (439)** — the pure, tested mapping/shares (62–150) sit beside a fourth ArcGIS fetcher with its own paging and proof (152–203, a re-implementation of `fetchLayerComplete` for Esri JSON), a cache, a direct `execFileSync` mapshaper run to CSV (271–319), a cross-check and the output.

**build-transit.mjs (303)** — pure exported functions (`readGtfsCsv`, `simplify`, `clipToBbox`, `dedupeSegments`, `routeGeometry`, `groupLines`, `routeAllowed`) beside module-level side effects: bbox constants, GTFS download/extract (182–206) and the whole build (208–303) run on import. `rmSync(outDir)` at l. 210; budgets checked after writing (295–302). None of the 7 exports has a unit test.

**context/build-context.mjs (325) and build-cbd.mjs (288)** — linear scripts without `main()`; URLs, centre lists and scheme versions in the script; bare `fetch` without retry in `build-context.mjs:67`; each carries its own ray-casting and bbox helpers.

**Already focused**: `scripts/media/lib/{distance,lga}.mjs` (pure, tested), `lib/infobox.mjs` (pure, tested; could be split in two but is cohesive), `build-facts.mjs` (function-based; the report renderer l. 545–620 is the one lump).

## 3. Fetching, retries and caching

### Retry policies (plus unprotected calls)
| Mechanism | Policy | Used by |
|---|---|---|
| `fetchWithRetry` — `scripts/data/lib/shared.mjs:28` | 4 tries, 8 s × attempt, retries 429/5xx, other statuses throw | `lib/arcgis.mjs`, walkability, land-use, parks, water, `build-cbd`, transit |
| `politeFetch` — `scripts/media/lib/wiki.mjs:117` | 5 tries, UA with contact, shared rate log (`/tmp/urbanica-media-rate.log`, ≤ 3/s across processes, ≥ 250 ms own gap), honours `Retry-After`, 404 definitive, `maxlag` loop | all media requests (the only Wikimedia path — good) |
| bare `fetch`, no retry | — | `scripts/context/build-context.mjs:67`, `scripts/data/build-seifa.mjs:59`, `scripts/data/audit-legacy-coverage.mjs:38` |

### Five ArcGIS pagers
| # | Where | Paging / order | Proof | Callers |
|---|---|---|---|---|
| 1 | `fetchLayerComplete` (`lib/arcgis.mjs:21`) | `resultOffset`, `orderByFields=OBJECTID`, `f=geojson` or `json` | service count = received, OBJECTIDs unique, last page without the transfer-limit flag | build-geography (4 queries) |
| 2 | `arcgisGeojson` (`lib/shared.mjs:49`) | short page, **no ordering** | none | build-parks, build-water |
| 3 | `arcgisFeatures` (`build-walkability.mjs:278`) | `orderByFields=OBJECTID`, stops on a short page without the flag | none | walkability FOI/SA1 |
| 4 | `fetchZones` (`build-land-use.mjs:152`) | `orderByFields=OBJECTID`, `f=json` | count and OBJECTID uniqueness after the loop (re-implements #1) | land-use |
| 5 | `fetchVictorianRows` (`build-seifa.mjs:46`) | `orderByFields=sal_code`, `returnGeometry=false`, bare `fetch` | stops on `!exceededTransferLimit` | seifa |

One-shot queries: `build-context.mjs:72` throws when a page is full (refuses to page); `audit-legacy-coverage.mjs:34`.
Risk specific to #2: without `orderByFields` the service's row order across pages is unspecified, so a page boundary can duplicate or skip a feature — a silent correctness risk for the frozen `parks.geojson` and `water.geojson`, and a nondeterminism source if the default order ever changes.

### Six caching mechanisms, no shared one
| Cache | Where | Refresh knob |
|---|---|---|
| `/tmp/urbanica-detail` extract | `build-detail-tiles.mjs` (`detail.cacheDir`, `--extract`) | reused while the file exists |
| `node_modules/.cache/urbanica-walkability/` | `build-walkability.mjs` (`URBANICA_WALKABILITY_CACHE`) | `--use-cache` for the FOI/SA1 tables; the Protomaps extract and the GTFS zip are reused indefinitely |
| `/tmp/urbanica-gtfs/` | `build-transit.mjs` (`transit.cacheDir`) | reused while present |
| a second GTFS zip + its own extraction | `build-walkability.mjs` cache | two downloads of the same 199 MB archive, different extracted table sets |
| `node_modules/.cache/urbanica-land-use/` | `build-land-use.mjs` | `--use-cache`, plain run re-downloads |
| `/tmp/urbanica-media-cache/<id>.json` (articles, with `fetchedAt`) and `/raw/` | media | `--refresh`; raw files deleted after conversion |

Knobs are split three ways (env, CLI flag, none). Two OSM snapshot pins disagree by a day: `detail.protomapsBuild = 20261228` (config) versus `PROTOMAPS_BUILD = "20261229"` (script const) — walkability and the tiles are built from different OSM days.

## 4. Geometry and file-writing responsibilities

### Duplicated helpers (copy count)
- Ray casting (point in ring): 8 — `shared.pointInPolygons`, `arcgis.mjs inRing`, `build-context inRing` + `insideGeom`, `build-cbd inside`, `build-detail-tiles inRing`, `build-newcomer inRing` (byte-identical copy), `context.test.mjs inRing`.
- Bbox walkers: 9 — `shared.bboxOf`, `geo.bboxOfGeometry`, three inline in walkability (l. 254, 1330, 1358), `build-detail-tiles` (l. 246), `build-search-index` (reach l. 521 and suburb shapes l. 556), `build-transit` (l. 27), `build-context bboxOf`, `lib/distance boundsOf`.
- Ring area / centroid: 7 area formulas (`shared.areaM2`, `geo.planarAreaM2`, `arcgis ringArea`, walkability `polygonAreaM2`, `distance.ringMoment`, `search-index shoelace`, `build-cbd twiceArea`) and 5 centroids; three different Earth radii (6 378 137, 6 371 008.8, 111 000/111 320 per degree).
- `polygonsOf`: identical in `geo.mjs` and `media/lib/distance.mjs`.
- mapshaper wrappers: `geo.mapshaperRun` (cleans its temp dir with `rm -rf`, `combine-files`, 64 MB `maxBuffer`) and `shared.mapshaperJson` (**never removes** `/tmp/urbanica-mapshaper-<pid>`, no `try/finally`, no `maxBuffer`) — plus a third direct CLI call in `build-land-use.mjs:286` writing CSV into its cache dir.
- CSV parsers: `build-transit.readGtfsCsv` and walkability `csvRows`/`splitCsvLine`. Tile math: `build-detail-tiles` exports, walkability inline (z fixed at 15), search-index `tileToLngLat`. pmtiles CLI/extract: detail (config + `curl`) and walkability (const + `fetchWithRetry`). `arg()` argv helper × 5 (detail, sprite, candidates, sheets, audit) plus two bespoke `parseArgs` (facts, photos).
- Locality lookup (`loadSuburbs`/`inRing`/`suburbOf`): `build-detail-tiles.mjs:204–237` and `build-newcomer.mjs:32–64` — verified identical by `diff`.

### File writing
| Pattern | Where |
|---|---|
| Atomic (temp + rename) | `build-geography.mjs` (temp dir inside `public/data`, `renameSync` per file, exit cleanup, stale `.geography-build-*` sweep); `build-context.mjs:316–319`; `build-facts.mjs writeCache` (cache only) |
| Non-atomic direct writes | `shared.writeJson` (walkability, newcomer, search-index, parks, water, cbd); `wiki.mjs writeJson` (photos.json + 3 reports; no `mkdir`); detail tiles (12,446 `.pbf` + 3 JSON); transit (4 files); sprite (4 files); seifa; land-use; facts checkpoints (`build-facts.mjs:450`) |
| **Destructive pre-clean of live output** | `build-detail-tiles.mjs:289` (12,446 tiles deleted before any is written; a later gate failure leaves the set empty), `build-transit.mjs:210`, `build-shopping-sprite.mjs:186` — all three validate budgets only after writing |
| Output path rewritten in place | `lib/images.mjs encodeVariant` writes the final path on every step of its binary search (l. 529, 545, 556): a crash mid-search leaves an arbitrary-quality file inside `public/photos/` |

## 5. Nondeterminism inventory

38 wall-clock reads (`new Date()` / `Date.now()`) in pipeline code; the ones that reach an output file:

| File:line | Field | Source of variance |
|---|---|---|
| lib/arcgis.mjs:25, 76 | `retrievedAt`, `retrievedAtEnd` (→ metadata.json, qa-report.json) | build time |
| build-geography.mjs:378 | `generatedAt` (both JSON files; shown in the UI as "Boundary data built on {date}") | build time |
| build-geography.mjs:56–64, 378 | `buildCommit` (40-hex or `+dirty`) | checkout |
| build-detail-tiles.mjs:430 | `generated` in detail.json, shopping.json, services.json | build time |
| build-search-index.mjs:628 | `generated` | build time |
| build-transit.mjs:280 | `generated` | build time |
| build-walkability.mjs:796, 852 | `retrieved` (FOI, SA1) | fetch time (frozen into the cache files) |
| build-walkability.mjs:909 | `downloaded` | mtime of the cached zip |
| build-walkability.mjs:949–964 | representative Wednesday | **the current year**: the candidate window is `now.year − 1 … now.year + 1`, so the same feed yields a different day in a different year |
| build-walkability.mjs:1505 | `generated` | build time |
| build-land-use.mjs:199, 396 | `retrievedAt` (cached), `generated` | fetch/build time |
| build-seifa.mjs:126, build-newcomer.mjs:110 | `generated` | build time |
| context/build-context.mjs:169, 185 | `retrievedOn` (every feature), `generatedAt` (evidence) | run date |
| context/build-cbd.mjs:46 | `retrievedOn`, `mapVersion` | run date |
| media/build-facts.mjs:184, 302 | `fetchedAt` → `checked` (YYYY-MM-DD) | when each article was cached (by design: the read date) |
| media/build-facts.mjs:368, 470 | `generated`; report `durationSeconds` | build time / run duration |
| media/build-photos.mjs:1291–1295, 1311, 1355 | `generated` (carried over unless photos changed — good), report `generated`, `tier3Outcome.run` | build time |

Ordering and formatting that depend on the environment:
- `localeCompare` with no explicit locale in 9 builders: search-index (entries order, `near` and `streets` tables — `data.test.mjs:945` asserts this very order), detail-tiles (stores, places, counts keys), geography (pfi order), land-use, seifa, context (feature order), photos (population order, report lists), facts (report lists), candidates. ICU default locale follows `LANG` (this sandbox: `en-US` under `C.UTF-8`). Default code-point order differs from ICU on case ("St Kilda" vs "st kilda") and letter-versus-punctuation pairs ("Zoo" vs "aquarium"), so the comparator must not be swapped blindly.
- `readdirSync` order reaching output: `build-photos.mjs:1278` (`orphansRemoved` list), `build-geography.mjs:334` (content ids — count only).
- `toLocaleString("en-AU")` in two renderers (ICU).
- `metadata.json scriptVersions` and `mapshaper` version are hand-written strings / read from `node_modules` — environment-derived.
- Photo bytes depend on the `sharp`/libwebp build (pinned by the lockfile; stable per environment).

Deterministic today: `build-shopping-sprite.mjs` (no clock, `zlib` level 9, fixed layout).

## 6. Pipeline inputs and outputs

| Builder | Inputs | Outputs | In `build-all` |
|---|---|---|---|
| build-geography | Vicmap Admin LGA_POLYGON + LOCALITY_POLYGON (`config.sources.lga/suburbs`); `content/*.json`, optional `public/data/rent.json` (gate only) | suburbs, lgas, metro-boundary, regional-context-lgas `.geojson`, metadata.json, qa-report.json | yes |
| build-parks | LGA_POLYGON (dissolved clip), FOI_POLYGON (`sources.parks`), `parks.*` | parks.geojson | yes |
| build-water | HY_WATER_AREA_POLYGON (`sources.water`), Nominatim bays (`water.bays`) | water.geojson | yes |
| build-detail-tiles | Protomaps `detail.protomapsUrl` (pinned 20261228) via `pmtiles extract` over metro-boundary; suburbs.geojson; config `detail/shopping/services/newcomer.places` | `detail/{z}/{x}/{y}.pbf` (12,446), detail.json, shopping.json, services.json | yes |
| build-newcomer | config `newcomer.places`, metro-boundary, suburbs | newcomer.json | no |
| build-search-index | detail tiles, shopping/services/newcomer.json, parks, water, suburbs, metro-boundary, detail.json | search-index.json (63,211 entries) | yes |
| build-transit | GTFS zip (`sources.gtfs`), metro-boundary bbox | transit/{train,tram,bus}-lines.geojson, transit.json | yes |
| build-shopping-sprite | config `shopping.chains`, `assets/shopping-logos/*.png` | public/sprites/shopping{,@2x}.{json,png} | yes |
| build-seifa | ABS SEIFA 2021 SAL service (URL in script), suburbs | seifa.json | no |
| build-land-use | Vicmap Planning PLAN_ZONE layer 3 (URL in script), lgas + suburbs | land-use.json | no |
| build-walkability | Protomaps z15 extract (script pin 20261229), Vicmap FOI, ABS SA1 G01, GTFS (all URLs in script); metro-boundary, suburbs | walkability.json | no |
| context/build-context | Vicmap Planning ACZ, Vicmap Admin LOCALITY (URLs in script) | strategic-centres.geojson (+ `--evidence`) | no |
| context/build-cbd | OSM `/api/0.6/map` | central-city-context.geojson (+ `--evidence` into `docs/progress/evidence/`) | no |
| media/build-facts | Wikipedia `parse` API, suburbs, lgas + regional (LGA display), titles/tiers | public/media/facts.json, reports/facts-build.{json,md} | no |
| media/build-photos | Commons `imageinfo`, enwiki `pageimages`, thumb downloads, facts.json, suburbs, tiers/titles/photo-overrides | public/photos (960 files), public/media/photos.json, public/media/SOURCES.md, 3 reports | no |

Dependency chain: `config/city.json` → everything; metro-boundary (from geography) → detail extract region, transit bbox, newcomer/search/walkability extents; suburbs.geojson → locality joins (detail, newcomer, search), land-use intersect, seifa join, walkability assignment, facts distances, photo tiers. `build-all` runs 7 of the 15 builders; seifa, land-use, walkability, newcomer, both context builds and both media builds are run by hand.

## 7. Existing validation and tests

Lane suites (vitest, no network), measured on this head (Node 24.24.0, vitest 5.1.2, `--testTimeout=120000`): 7 files, **210 tests: 208 passed / 2 skipped / 0 failed**, 12.4 s.
| File | Tests | Covers |
|---|---|---|
| scripts/data/data.test.mjs | 47 | config vs schema (+ a validator that must reject bad configs), product gates on the shipped files, budgets, `parseOsmXml` |
| scripts/data/geography.test.mjs | 23 | the spec §6 geographic gates on the shipped products |
| scripts/data/walkability.test.mjs | 11 | the exported pure scoring functions |
| scripts/data/land-use.test.mjs | 4 | fetch scope, `roundShares`, `labelForShares` |
| scripts/context/context.test.mjs | 10 (1 skipped) | shipped strategic-centres and CBD files |
| scripts/media/build-facts.test.mjs | 46 (1 skipped) | title rules, `factsEntry`, distance, LGA normalisation, infobox extraction (fixtures under `scripts/media/fixtures/`) |
| scripts/media/build-photos.test.mjs | 69 | lib/images and lib/wiki (licence, credits, encode search, thumbnails) |

Whole suite reproduced: 428 files, 1,514 tests, 1,512 passed / 2 skipped / 0 failed; `npm run lint` clean (328 files). Whole-repo gates that constrain these scripts: `tests/fail-closed.test.ts` (spawns `scripts/data/build-geography.mjs` in a copy of `scripts/`, `config/`, `public/` with a symlinked `node_modules` against a poisoned stub; requires non-zero exit and byte-identical `public/data`), `tests/data.test.ts`, `tests/geography.test.ts`, `tests/context-data.test.ts` (retrieval dates must not be in the future), `tests/assets-budget.test.ts`, `src/media/schema.ts` (`factsFile` zod gate inside `build-facts.mjs`; `photosFile`), `src/features/*.test.tsx` gates on walkability/land-use/seifa files.

In-build gates: geography (the script evaluates 40 gates: 34 are recorded in the shipped qa-report.json — README says 33 — and 6 `written-*` gates run after the report is written; plus budgets and the fail-closed publish), detail (budgets, `maxLargestTileBytes`, `maxFilesUnderData`, required places/chains, `minPlaces`), transit (budgets, floors), sprite (budget), land-use (unmapped zone codes fail; piece/suburb area ratio is logged, not gated), seifa (Toorak decile spot-check), cbd (landmark containment + plausibility), facts (schema before write), photos (hard caps are a product test, not a build gate). CI never executes a data build: the fail-closed probe stops geography at its first gate, and the other 14 builders run nowhere in CI, so the byte-identical runs will be the first recorded end-to-end execution evidence for every builder.

## 8. Constraints any refactor must respect
- `scripts/data/build-geography.mjs` stays the executable entry; its imports must resolve inside `scripts/` or `node_modules`; the `git status -- scripts/data config` dirty lookup and the `.geography-build-*` sweep are relied on by the fail-closed test.
- `build-all.mjs` and `build-suburbs.mjs` import steps for their side effects.
- Test import surface to keep (module path + export names): `build-walkability.mjs` (14 names), `build-land-use.mjs` (4), `lib/shared.mjs` (`parseOsmXml`, `areaM2`, `centroidOfPolygon`, `pointInPolygons`), `build-facts.mjs` (8+), `lib/{distance,lga,infobox}.mjs`, `lib/images.mjs` (20), `lib/wiki.mjs` (3), `src/media/schema` (A4's, imported by `build-facts.mjs`).
- `data.test.mjs:945` requires search-index order = kind index then `localeCompare` → an ICU-style collation must stay.
- Output timestamp formats are asserted: ISO 8601 UTC with `Z` (`metadata.generatedAt`, `retrievedAt`, `sourceLastEditDate`; facts `generated`); `retrievedOn` is a `YYYY-MM-DD` read by `src/map/data.ts`; the UI prints `generatedAt`, land-use `retrieved` and facts `generated`.
- Formatting: data/context files are 2-space legacy, media files Biome tabs; CI lints only today. If A0's format gate lands first, the 2-space files fail it → coordinate (format only touched files, or request a rule).
- No new directory outside the three owned trees without a request to A0 (`refactor/**` is A0's; R1 allows this recon branch).
- Freeze: `public/data/`, `public/photos/`, `content/` are never written by A5 — proofs run on temporary output, so every builder needs an output redirection that does not exist today in 13 of 15.
