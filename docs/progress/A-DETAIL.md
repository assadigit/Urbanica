# Agent A — map detail data (Round 3, Session 2)

**AGENT A — DONE** (all six tasks; one gate outside this lane fails on this branch alone — see REQUEST 1).

- Base: contract commit `1a557fc`; branch `agent/a-detail` (HEAD at start `8da1df9`); worktree `/home/z/projects/draft-67b4d1a9-93f4-44b0-849f-d01ac4aaa847/worktrees/a-detail`. Not pushed, no PR (orchestrator).
- Commits: `c93d21a` data: retire CBD street tiles; fix detail counts and poi de-duplication; add map-detail data gates — then the publish commit (data + gates + this report) on top.

## Files

Created: `docs/progress/A-DETAIL.md`, `docs/progress/evidence/A-DETAIL/a-detail-desktop-1280x800.png`, `…/a-detail-phone-390x844.png`.
Modified: `scripts/data/build-detail-tiles.mjs`, `scripts/data/lib/detail-kinds.mjs`, `scripts/data/data.test.mjs`, `scripts/data/build-all.mjs`, `scripts/data/README.md`, `scripts/data/SOURCES-rows.md`, `config/city.json`, `config/city.schema.json`, `public/data/detail/**` (8,223 tiles, replacing the 13-tile fixture), `public/data/detail.json`, `public/data/shopping.json`, `public/data/transit/transit.json` (stamp only; the three line files are byte-identical).
Deleted: `public/data/streets/` (102 tiles + `metadata.json`), `scripts/data/build-streets.mjs`.

## Measured numbers (final build, Protomaps `20261228`)

| | |
|---|---|
| Tiles requested / written | 8,370 / 8,223 (zooms 14 and 15; 147 empty tiles not written) |
| `public/data/detail/**` | 20,147,758 bytes (19.2 MiB) of 70 MB; largest tile 32,626 bytes |
| `public/data/transit/**` | 1,080,494 bytes (1.03 MiB) of 3 MB; largest file `bus-lines.geojson` 937,219 bytes of 1 MB |
| Files under `public/data/` | 8,241 of 15,000 |
| Wall time | 7 min 34 s (05:48:54–05:56:27 UTC), `concurrency: 8`; the first run took 7 min 29 s |
| Transit build | 31 s from the cached GTFS zip: 31 train, 24 tram, 560 bus lines; stops 320 / 1,431 / 22,589 |

Per-kind counts: roads 324,760 (street 204,633 · footpath 41,467 · arterial 38,955 · lane 32,535 · freeway 7,170); parks 61,294; water 9,471; rail 3,644 (railway 2,732 · tram 912); stops 21,872 (bus_stop 19,633 · tram_stop 1,825 · station 341 · taxi_rank 73); landmarks 1,783; shopping 2,775 (supermarket 1,140 · chemist 764 · discount_chain 340 · op_shop 268 · fruit_veg 220 · market 43); **waterway 0**. `shopping.json`: 2,458 places (floor 1,800).

## Decisions

1. **Builder fixes found by the new gate** (all in `build-detail-tiles.mjs`):
   - `detail.json.counts` tallied kinds *before* the zoom-14 filter and the pinned-place injection, so it listed features that were never written (the fixture's `shopping.*` kinds summed to 130 against 95 features). Counts now come from the layers as written; `perZoom` gains per-kind keys.
   - In-tile de-duplication never fired: `toCoords(…, 1)` already returns `[[x, y]]` and was wrapped once more, so the distance test compared against an array (`NaN`). Verified on tile `15/29572/20098`: two "Woolworths" → one.
   - Pinned places were written with `pinned: true` (boolean); §2.2/§2.7 require the string `"true"`.
   - The `shopping` layer is clipped to the metropolitan perimeter (§4) — a no-op for this build (0 places outside), kept so the rule holds by construction.
2. **Removed with the streets build**: the `streets` config section and schema entry, the `streets` step, and two knobs nothing read — `sources.streets` and `simplify.streetsPercent` (both only ever described the retired build). `build-all.mjs` gains `detail` and `transit` steps. The schema's root `required` now lists `detail`, `transit`, `shopping` (it did not).
3. **`lib/detail-kinds.mjs`** gains `DETAIL_PROPERTIES`, `DETAIL_GEOMETRY`, `DETAIL_ZOOM14_LAYERS` — mirrors of contract §2.1–§2.2 for the gate; the kind tables are unchanged.
4. **Station-count gate implemented as the contract states it**: `counts["stops.station"]` 341 vs `stops.train` 320 (6.6 %, passes). Note the two figures have different scopes: 341 is 73 zoom-14 features (Protomaps emits a sparse subset there) plus 268 zoom-15 features (245 unique after Protomaps' tile-edge duplication), against a state-wide feed count. Like for like: 245 unique zoom-15 stations vs **241** GTFS train stations inside the perimeter (1.7 %). See REQUEST 7.
5. The fixture-state branches (pinned places, required names, station facts, no place floor) were exercised only against the committed fixture's published `detail.json` shape before the build replaced it; the committed state is metropolitan (`fixture: false`).

## Commands run (verbatim results)

- `node scripts/data/build-detail-tiles.mjs` — `EXIT_CODE=0`; `tiles written: 8223 of 8370 requested; total 20147758 bytes; largest 32626 bytes`; `shopping.json: 2458 places`.
- `node scripts/data/build-transit.mjs` — `EXIT=0 wall=31s`; `train: 31 lines, 320 stops, 89 KB`, `tram: 24 lines, 1431 stops, 50 KB`, `bus: 560 lines, 22589 stops, 915 KB`.
- `npm run lint` — `Checked 161 files. No fixes applied.` exit 0, no diagnostics.
- `npm test` — `Test Files 1 failed | 46 passed (47)`, `Tests 472 passed | 1 skipped (473)`, exit 1. The failing file is `tests/data.test.ts` (REQUEST 1). All 40 tests of `scripts/data/data.test.mjs` pass.
- `npm run build` — `✓ built in 2.16s`, exit 0.
- Browser smoke (Playwright Chromium against `node scripts/e2e/serve.mjs --port 4181`, 2026-12-29T05:57:14Z, script kept outside the repository): every published file `200` with its on-disk size — `detail.json` 4,529 B (JSON, `fixture: false`, `bounds` = the metropolitan bbox), `detail/15/29576/20106.pbf` 7,287 B, `detail/14/14788/10053.pbf` 17,370 B, `shopping.json` 393,932 B, `train/tram/bus-lines.geojson` 91,247 / 50,756 / 937,219 B, `transit.json` 1,272 B. A tile outside the set and the retired `/data/streets/metadata.json` answer 404 locally (Cloudflare answers 200 HTML). The local server sends `.pbf` with no `Content-Type`. Six console errors per view, all 404s: three for `/data/streets/*` (REQUEST 3) and three for `central-city-context.geojson` / `central-precincts.geojson`, files that are not on this branch and not this lane's. `window.__urbanicaMap` is not assigned on this branch, so there is no in-map measurement.
- Screenshots: desktop 1280×800 (re-encoded to a palette PNG to stay under 400 KB) and phone 390×844, both showing the opening view rendered.

## REQUESTs

1. **`tests/data.test.ts`** (not this lane) — the "street tiles" suite is `describe.skipIf(!existsSync(.../streets/metadata.json))`, but `read(...)` of that file sits at the describe callback's top level and Vitest runs a skipped suite's callback during collection, so deleting the tiles makes the file fail: `Error: ENOENT: no such file or directory, open 'public/data/streets/metadata.json'` (line 107). Proposed diff: delete the block from the `// The CBD-only street tiles are retired…` comment through its closing `});` (about lines 104–160).
2. **`public/data/SOURCES.md`** — remove the `streets/` row (line 14) and splice the two new rows and two attribution lines from `scripts/data/SOURCES-rows.md` (Protomaps 28 December 2026, ODbL 1.0; GTFS feed of 14 November 2026, CC BY 4.0, catalogue `https://discover.data.vic.gov.au/dataset/gtfs-schedule`).
3. **Agent B, `src/map/data.ts`** — until it stops reading `DATA.streets` (contract §1), the app logs three 404 console errors for `/data/streets/*` and falls back to the sample streets. The two lanes must land together; E's "any console error" gate depends on it.
4. **Contract §2.7 vs §2.8** — §2.8 makes every `variety_store`/`wholesale` a `discount_chain`, §2.7 and the brief's gate require every `discount_chain` to carry a brand equal to a configured chain. The data follows §2.8: 178 tile features / 153 places are `discount_chain` with no brand. The gate checks that a brand, when present, is a configured chain. Please decide which rule stands.
5. **Transit ids and names (contract §3.2)** — 100 of 615 lines share an id with another line (5 train: `train-vline-seymour` ×3, `-ballarat` ×3, `-traralgon` ×2, `-bendigo` ×3, …; 95 bus), because V/Line routes are slugged by shared short names and bus lines are named by `route_long_name` rather than the `route_short_name` §3.2 specifies. Not changed here: Agent B develops against these files and the ≥ 500 floor may depend on the current grouping. Any `promoteId: "id"` use will be affected.
6. **Shopping id formula (§4)** — `shop-<kind>-<slug>-<lng 3 dp>-<lat 3 dp>` is not unique: 2 of 2,458 ids are duplicated (`shop-supermarket-psarakos-market-145.001--37.760`, `shop-discount_chain-the-reject-shop-145.000--37.769`). Suggest 4 decimals or an occurrence suffix.
7. **Station-count gate (§12)** — suggest recording the GTFS train stations inside the perimeter in `transit.json` (241 today) and comparing the unique zoom-15 stations (245) against it, instead of the two-zoom count against the state-wide figure.

## Risks and follow-ups

- **`waterway` is empty**: no Protomaps `waterway` feature of the contract's kinds (river, stream, canal, drain) reaches zooms 14–15 in this build, so rivers are drawn only from the Vicmap water polygons. The fixture showed the same. The contract's layer list should be reconciled with the source.
- About 23 station features are Protomaps tile-edge duplicates (the same station in two adjacent zoom-15 tiles); they draw identically but a label could double at a tile edge.
- The local `scripts/e2e/serve.mjs` sends `.pbf` without a `Content-Type`; B's handler must accept a body that decodes as a tile regardless (§9).
- `bus-lines.geojson` is at 89 % of the 1 MB file budget; a GTFS refresh could cross it (bus precision is 4 decimals today).

## Next step

Orchestrator: push `agent/a-detail`, open the PR against `integration/map-detail`, apply REQUESTs 1–2, and merge it together with Agent B's lane (REQUEST 3). No further data session is needed unless REQUESTs 4–7 change the builders.

Next-session prompt (ready to paste): "Read docs/SPEC.md, orchestrator/CONTRACTS-DETAIL.md and docs/progress/A-DETAIL.md. You are Agent A (data), worktree `worktrees/a-detail`, branch `agent/a-detail`. The metropolitan detail set is published (8,223 tiles, 20.1 MB, `fixture: false`). Resolve the REQUESTs the orchestrator accepted in docs/progress/A-DETAIL.md — most likely: give transit lines unique ids and short bus names per §3.2 while keeping ≥ 500 bus routes; make shopping ids unique; decide brandless `discount_chain` features per §2.7/§2.8; record GTFS stations inside the perimeter in transit.json and compare the unique zoom-15 stations against them. After any builder change rerun `node scripts/data/build-detail-tiles.mjs` (8 min) or `node scripts/data/build-transit.mjs` (30 s), then `npm run lint`, `npm test`, `npm run build`, and update docs/progress/A-DETAIL.md with the measured numbers. Do not push; commit small."
