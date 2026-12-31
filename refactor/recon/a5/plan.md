# A5 — proposed split plan, determinism contract and proof protocol (post-READY)

Companion of `inventory.md` (same head, `f43580f1`). Nothing here is implemented before `refactor/READY` exists on `refactor/integration`. Branches after READY: `refactor/a5-<topic>` from integration; PRs target `refactor/integration`; `public/data/`, `public/photos/`, `content/` are never written.

## 1. Goals and non-goals
Goals (the kit's A5 brief): split the pipeline scripts into focused modules; deterministic and idempotent output — stable ordering, source-derived timestamps or `SOURCE_DATE_EPOCH`, temp-file writes and atomic rename; prove byte-identical output with two runs on temporary output.
Non-goals: no change to any shipped file's bytes on a default (unpinned) rebuild beyond what the sections below list explicitly; no change to gate semantics, test count or `data-testid`s; no new dependency; no reinterpretation of what `generated` means; no config move of the hard-coded source URLs (recorded as a follow-up, §9).

## 2. Target architecture
Kernel stays inside the owned tree — `scripts/data/lib/` is already the de-facto kernel (`scripts/context` imports it) and no new directory outside `scripts/data|context|media` is created (that would need an A0 request).

| Module (new or kept) | Holds | Replaces |
|---|---|---|
| `scripts/data/lib/fs.mjs` | `ROOT`, `readJson`, `readText`, `writeJsonAtomic` / `writeTextAtomic` (write to `<target>.<pid>.tmp` in the same directory, `renameSync`; `indent` parameter keeps each lane's exact serialisation — compact for data, tabs for media), `replaceDirectoryAtomic` (stage a sibling directory, validate, swap with two renames, sweep stale stages) | 4 non-atomic writers |
| `scripts/data/lib/clock.mjs` | `pipelineNow()`, `pipelineIso()`, `pipelineDate()` — see §3 | 38 wall-clock reads that reach outputs |
| `scripts/data/lib/compare.mjs` | `compareText` = `Intl.Collator("en")` (pinned collation), `compareIds` (code-point, already used by photos), `sortedReaddir` | 9 `localeCompare` builders, `readdirSync` order |
| `scripts/data/lib/retry.mjs` | `fetchWithRetry` (unchanged policy) | — |
| `scripts/data/lib/arcgis.mjs` | keeps `fetchLayerComplete`, `fetchLayerMeta`, `esriToGeojson`; adds `queryPages` (one paging loop with a per-call stop rule and request params, so every caller keeps today's exact URLs) | the 5 pagers' loops |
| `scripts/data/lib/geo2d.mjs` | `pointInRing`, `pointInPolygons` (with holes), `bboxOfCoords`, `bboxOfGeometry`, `ringArea`, `centroidOfRing`, `polygonsOf` | 8 ray-casting + 9 bbox + 7 area copies |
| `scripts/data/lib/mapshaper.mjs` | one `mapshaperRun` (cleans its temp dir, `try/finally`); `shared.mapshaperJson` becomes a thin wrapper with today's flags | leaky `mapshaperJson`, direct CLI call in land-use |
| `scripts/data/lib/gtfs.mjs`, `tiles.mjs`, `pmtiles.mjs`, `arg.mjs`, `locality.mjs` | one CSV parser, one tile-math set, one pmtiles CLI/extract routine, one `arg()` helper, one locality lookup | 2 CSV, 3 tile-math, 2 pmtiles, 5 `arg()`, the duplicated `loadSuburbs/inRing/suburbOf` |
| `scripts/data/lib/shared.mjs`, `geo.mjs` | keep every current export (re-exports) — tests import `parseOsmXml`, `areaM2`, `centroidOfPolygon`, `pointInPolygons` | — |
| `scripts/media/lib/wiki.mjs` | unchanged Wikimedia policy (`politeFetch`, throttle, `Retry-After`, 404); only `writeJson` becomes atomic with the same tab serialisation | — |

Each builder becomes `<name>/…` modules (pure logic, sources, assembly) plus a thin entry `build-<name>.mjs` that keeps its path, its CLI contract and — where tests import them — its exports (the entry re-exports the pure modules).

| Builder | New modules | Entry keeps |
|---|---|---|
| build-walkability (1,560) | `walkability/scoring.mjs` (weights, bands, the 6 score functions — tested), `walkability/geo.mjs` (`toM`, `polygonAreaM2`, `polygonCentroid`, `sliverShare`), `walkability/sources.mjs` (pins, FOI/SA1 via the kernel pager, JSON cache), `walkability/gtfs.mjs` (feeds, calendar, representative Wednesday), `walkability/scan.mjs` (tiles → segments/points), `walkability/graph.mjs` (conflation, CSR, snapper), `walkability/measure.mjs` (attach + Dijkstra), `walkability/assign.mjs` (SA1 → suburb shares) | the 14 names `walkability.test.mjs` imports; `--use-cache`, `--report`, `URBANICA_WALKABILITY_CACHE`; no module-level file reads (today it reads `metro-boundary` and `mkdir`s its cache at import) |
| build-search-index (640) | `search/kinds.mjs`, `search/streets.mjs` (per-tile streets, clustering, segment grid, `nearestStreet`), `search/places.mjs` (`seePlace`, water/parks/bays, `near`), `search/tiles.mjs` | `--bus-stops`; new `--out <file>`, `--detail <dir>` |
| build-detail-tiles (499) | `detail/curate.mjs` (kind tables, keep rules, `curatedLayer`), `detail/shopping-rules.mjs` (`matchStore`), `detail/services-rules.mjs` (`servicesKind`), `detail/scan.mjs` (per-tile pass, pins, index scans), `detail/assemble.mjs` (indexes, metadata, budgets) | `--out`, `--extract`, the exported tile functions |
| build-geography (407) | `geography/gates.mjs` (registry), `geography/fetch.mjs`, `geography/coverage.mjs` (dissolve, bbox, regional), `geography/localities.mjs` (clip, slivers, residual, leakage, properties), `geography/simplify.mjs` (`simplifyMeasured`), `geography/reference.mjs`, `geography/checks.mjs` (WGS84 validation, fringe, content, inner), `geography/publish.mjs` (budgets, metadata, QA, atomic publish) | the entry path, top-level execution (spawned by the fail-closed test), the test hooks `URBANICA_FETCH_LIMIT` / `URBANICA_ALLOW_TEST_HOOKS`, the `.geography-build-*` sweep, the same operation order |
| build-transit (303) | `transit/gtfs-feed.mjs`, `transit/geometry.mjs` (`simplify`, `clipToBbox`, `dedupeSegments`, `routeGeometry`, bbox passed in), `transit/lines.mjs` (`groupLines`, `routeAllowed`) | the 7 exports; download and build move under the entry's `main()` |
| build-land-use / seifa / newcomer / water / parks | `land-use/zones.mjs` (tested mapping + `roundShares`/`labelForShares`), `land-use/fetch.mjs`; `seifa/join.mjs`; newcomer uses `lib/locality.mjs`; water + parks share one clip-filter-simplify routine | the 4 names `land-use.test.mjs` imports; `--use-cache` |
| build-shopping-sprite (249) | `sprite/png.mjs` (`encodePng`/`decodePng`), `sprite/pack.mjs` (`slugColour`, `drawInto`, `chainSlug`, layout) | the 5 exports; `--logos`, `--out` |
| context/build-context, build-cbd | `context/point-on-surface.mjs` (pure), `context/centres.mjs` (lists + feature text), `context/junction.mjs` (`junction`, least squares, metrics, landmark checks) | `--evidence`, the output files |
| media/build-facts (632) | `facts/titles.mjs`, `facts/entry.mjs`, `facts/cache.mjs`, `facts/report.mjs` | the names its test imports (incl. `FILE_SOURCE`), `isMain` guard, `--tier/--limit/--refresh`, `URBANICA_MEDIA_CACHE` |
| media/build-photos (1,503) | `photos/titles.mjs`, `photos/tiers.mjs`, `photos/budget.mjs`, `photos/build-photo.mjs`, `photos/stats.mjs`, `photos/reports.mjs` (the two renderers), `photos/files.mjs` | CLI (`--tier/--only/--overrides/--force`), `URBANICA_MEDIA_RAW_DIR`, the incremental/resumable semantics (carry-over of notes, qualities and `generated`) |
| media/lib | `infobox.mjs` optionally split into `wikitext.mjs` + `facts.mjs` with `infobox.mjs` re-exporting; `images.mjs` unchanged except `encodeVariant` writing to a temp file and renaming once | every name the two media tests import |
| media/tools (`check`, `candidates`, `sheets`, `calibrate`) | only the shared `arg()`; otherwise untouched | — |

`build-all.mjs` and `build-suburbs.mjs` switch from "import for side effects" to calling each entry's exported `main()` (the fail-closed test still spawns the geography entry directly).

## 3. Determinism and idempotency contract
1. **Clock.** Every timestamp that reaches an output goes through `pipelineNow()`: if `SOURCE_DATE_EPOCH` is set it must be a non-negative integer of seconds, not in the future, and is the instant every output timestamp carries; otherwise the wall clock, i.e. today's semantics. Rate limiting, retry delays and the run-duration diagnostics stay on the real clock. Walkability's representative-Wednesday window reads the same clock. Not adopted: source-derived defaults for `generated` (it would reinterpret fields the UI prints as "built on"). Exception kept as is: facts `checked` is the article's read date from the cache.
2. **Ordering.** All output-affecting `localeCompare` calls use `compareText` (explicit `"en"`). Verified on this head: sorting the 61,016 distinct strings of the shipped search-index, seifa, land-use and walkability outputs gives the same order under the default locale, `"en"`, `"en-AU"`, `"und"` and `new Intl.Collator("en")`, and the shipped search-index follows that order — while code-point order differs. The pinned collation removes the `LANG` dependence without changing a byte. Directory listings are sorted before they reach a report.
3. **Writes.** Every product is written to a temp file in the target directory and renamed; a builder that replaces a directory (detail tiles, transit, sprite) stages it as a sibling, runs its budgets and required-place gates **on the staged tree**, then swaps — the live set is never deleted before the new one is complete (today `build-detail-tiles.mjs:289` deletes 12,446 tiles first).
4. **Caching.** The per-builder caches stay as they are (no production behaviour change); the only new cache is the guarded replay hook of §5 used for the proofs. The two pagers without an ordering guarantee (`arcgisGeojson`: parks, water) get `orderByFields=OBJECTID` **only if** a temp-output run shows the order equals the shipped files' order (else left as is and reported).
5. **Claim.** With the clock pinned and identical inputs, two runs of any builder produce byte-identical products. Reports that record the run itself (`durationSeconds`, fetched/cached counts, built/skipped counts, `orphansRemoved` in a warm run) are listed per file in the PR as the documented residual.

## 4. Behaviour tests to preserve, tests to add first
Preserve unchanged (count must not fall; 210 lane tests today): the 7 lane suites and every whole-repo gate listed in inventory §7. Import surface stays on the entry modules.
Add before moving code (characterisation of today's behaviour, no network):
- kernel: atomic write (failure leaves the target intact, no temp residue), directory swap (stale stage swept), clock (strict parse, future refused), collation (agrees with the default on a fixture where code-point differs), CSV (BOM, quoted commas, embedded newline), tile math round trip, `queryPages` stop rules against a local `http` stub, `activeServices` calendar exceptions.
- walkability: `buildGraph` on synthetic tiles (T-junction and crossing reconnected, bridge never conflated, intersection counting), `makeSnapper`, representative Wednesday from a fixed feed.
- detail: table-driven `keepPoi`/`keepRoad`, `curatedLayer`, `matchStore` (incl. `notName`), `servicesKind`, pin replacement radius.
- search: street clustering anchor, `nearestStreet`, `seePlace` dedupe, kind tables.
- transit: the 7 exported functions (today untested): `simplify`, `clipToBbox`, `dedupeSegments`, `groupLines`, `routeAllowed`, `readGtfsCsv`.
- geography: `displayCase`, `suburbId` suffix rule, slug, `widths`, fallback classification of `simplifyMeasured` on fixtures.
- sprite: `encodePng`/`decodePng` round trip, `slugColour` stability, `drawInto` letterbox.
- media: `titleCandidates`, `populationOrder`, `overTargetOf`, `factsEntry` ordering, report renderers on a fixed report object.

## 5. Proof protocol (every builder, in the worktree, never touching `public/data` or `public/photos`)
1. **Output redirection**: every builder accepts `--out <path>` (file or directory), landing the whole product in a temp tree; inputs that are other products keep being read from the repository (read-only).
2. **Pinned clock**: `SOURCE_DATE_EPOCH=<epoch>`; where a shipped file holds one `generated`, that instant is used so the run can be compared byte-for-byte.
3. **Inputs**: offline-reproducible builders (search-index, newcomer, sprite, shopping/services from the tiles) need no network. Network-bound builders use a guarded record/replay hook at the two fetch choke points (`URBANICA_REPLAY_DIR=<dir>`: record on the first run, replay after; refused when `CI` is set unless `URBANICA_ALLOW_TEST_HOOKS=1`, the same guard as `URBANICA_FETCH_LIMIT`; default off).
4. **Two runs**: run A (record), run B (replay), run C (replay) → `diff -r` and sha256 lists of the output trees; A = B = C byte-for-byte for every product file.
5. **Equivalence oracle**: the pinned output is compared with the shipped file — byte-identical where the sources did not move; otherwise a diff with only the timestamp and `buildCommit` fields masked, and every remaining difference explained as source drift (with the recorded `sourceLastEditDate`) or fixed. No oracle run is ever copied into `public/`.
6. **Record**: the PR body carries the exact commands, env, sha256 lists, and the list of residual run-metric fields.

Oracles available per builder on this head: sprite (deterministic, byte-for-byte), newcomer and search-index (pinned `generated`, no network), shopping/services/detail.json (needs the Protomaps extract), transit (GTFS feed of 26 Dec in config), facts (per-article cache), photos (cold runs on temp copies), geography/land-use/seifa/walkability/context (Vicmap, ABS, OSM may have moved since 28–30 Dec → masked diff expected).

## 6. PR slicing (small, reviewable; one integration PR at a time)
1. `refactor/a5-pipeline-kernel` — `scripts/data/lib/{fs,clock,compare,retry,arcgis,geo2d,mapshaper,gtfs,tiles,pmtiles,arg,locality}.mjs` with their new unit tests; no builder changes beyond `mapshaperJson` cleaning its temp dir. Evidence: lane suites + whole suite, lint, `node --check` on every script.
2. `refactor/a5-staged-output` — detail, transit, sprite write through the staged swap; budgets on the staged tree; `--out` everywhere. Evidence: budgets unchanged, temp-output runs of the three builders, oracle for sprite.
3. `refactor/a5-split-walkability` + 4. `refactor/a5-split-search-detail` — the two largest data monoliths with the characterization tests above and the two-run proofs.
5. `refactor/a5-split-geography` — the gate-critical builder, after the others; fail-closed test + both geography suites + two-run proof + masked oracle against the shipped files.
6. `refactor/a5-split-small-builders` — transit, land-use, seifa, newcomer, water/parks (+ the ordering check for parks/water).
7. `refactor/a5-context` — `build-context`, `build-cbd` (retries via the kernel, pinned collation, `--out`).
8. `refactor/a5-media` — facts, photos, `lib/images` atomic encode, reports; proofs per §5.
9. `refactor/a5-docs` — `scripts/data/README.md` (module map, `SOURCE_DATE_EPOCH`, `--out`, replay hook, stale figures corrected), status. Config: no change in this sprint unless a request is approved (§9).

Each PR: fetch + merge integration into the branch before final checks (never rebase shared history); `npm run lint`, `npm test` (count reported against the baseline), `node scripts/ci/lane-check.mjs`; PR body per the kit §5. Optional: one direct sub-agent on `scripts/media/**` (disjoint file list) once PR 1 has landed, reviewed and integrated by A5.

## 7. Risks and mitigations
- **Geography regression** (frozen products, 34 recorded gates): modules keep the exact operation order; fail-closed + two suites + two-run proof; last in the sequence.
- **Import-surface breakage** (tests import from the entry modules): entries re-export; lane count must stay ≥ 210.
- **Format gate collision** (A0 may add Biome format): the 2-space data/context files would fail; A5 formats only touched files with Biome once A0's rule is known — request in §9.
- **Cross-area import** `src/media/schema.ts` into `build-facts.mjs` (A4): kept verbatim; any change of that path needs a coordinated request.
- **Source drift during proofs**: record/replay for network-bound builders; `sourceLastEditDate` recorded in evidence.
- **Replay hook misuse**: env-only, default off, refused under `CI` without the explicit opt-in.
- **Photos' incremental state**: the refactor is a pure extraction of `main()`; proofs cover cold, warm and `--overrides` runs on temp copies.

## 8. Follow-ups recorded, not scheduled in this sprint
Hard-coded source URLs and pins (walkability ×4, land-use, seifa, context ×5, `PROTOMAPS_BUILD` in script vs config); two OSM snapshot pins a day apart; the two GTFS caches; README figures stale (entries, stores, gates); `build-all` runs 7 of 15 builders; the land-use area ratio is logged, not gated.

## 9. Requests to other owners
- **A0**: (a) tell A5 the formatting rule and whether a repo-wide Biome format is planned, before PR 1 lands; (b) `refactor/**` stays A5-free apart from this recon branch and `refactor/requests/a5-*` files; (c) if a shared kernel directory outside `scripts/data|context|media` is preferred, approve `scripts/lib/` ownership for A5 — otherwise the kernel lives in `scripts/data/lib/` as proposed.
- **A4**: confirm `src/media/schema.ts` (`factsFile`, `photosFile`, `COMPASS`) stays importable from `scripts/media/` as a `.ts` import under Node 24 type stripping.
- **A6**: the lane suites under `scripts/{data,context,media}/*.test.mjs` are A5-owned but A6 owns `tests/`; `fail-closed.test.ts` is treated as an immutable contract for the geography entry.
- **A8**: `scripts/data/README.md` is A5-owned documentation; A8 may link to it from the architecture docs.
