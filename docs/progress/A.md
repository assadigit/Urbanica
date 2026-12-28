# Agent A

## Done (2026-12-28, session 1)
- Verified clone, push, PR create and merge with the fine-grained PAT (the full token is 93 characters — re-copy carefully or it fails auth).
- PR #1 (branch `lane/A-ci`, merged as 64c9984): CI workflow `.github/workflows/ci.yml` (npm ci, lint, test, build, lane-check on every PR and push to main; deploy job on main after quality passes), `wrangler.jsonc` (Workers static assets from ./dist with `not_found_handling: single-page-application` so direct loads of /suburbs/<id> work; worker `urbanica` → https://urbanica.urbanica.workers.dev), 16 tests across 5 files (contracts, store, jsdom route smoke, fixture, deploy-config guards), jsdom + @testing-library/react pinned, main.tsx split into thin entry + App.tsx.

## Done (2026-12-28, session 2)
- Reviewed PR #2 (Agent B, `lane/B-data` @ 3a30f3d, boundaries only so far): lane-check compliant; all gates pass on a local merge preview; data verified (489 unique suburbIds, props match SuburbProps, melbourne + carlton present, 35 inner flags correct, 0.41 MiB, shared borders confirmed ~1.9x vertex reuse, SOURCES.md credits good). Posted review; merge when water/parks/streets + serving/size tests land.
- PR #3 (`lane/A-lint-scope`, merged as 39629f7): lint now covers `scripts` too.

## Done (2026-12-28, session 4 — merges and the first join)

- **Merged PR #2 (Agent B, `lane/B-data` @ 4ff9bc5, merge 8b69bdf).** B's red X was a stale run from before the owner fixed Actions billing (13:02, same minute main's own run failed); I re-ran it → green. Reviewed the new commits on a local merge preview: all gates pass; water 932 polygons (Vicmap Hydro + OSM bays, Albert Park Lake present), parks 2450 polygons (ROYAL PARK, FITZROY GARDENS, KINGS DOMAIN confirmed — names are uppercase), 102 street MVT tiles z13–16 decode with real names/classes and byte count matches metadata.json (795,767); wire sizes suburbs 106 KB / water 202 KB / parks 170 KB gz; OSM fetched politely (retries + 1.2 s sleeps).
- **Join fix for C's CI failure** (`src/app/App.test.tsx`): C's MapView sets up a MapLibre worker at import time; in jsdom `URL.createObjectURL(new Blob(...))` throws ("Vitest cannot read the bytes of a jsdom Blob"), which broke my route smoke test in the PR #4 merge ref (npm test step). The route test now mocks `../map/MapView` (jsdom has no WebGL and no workers; the map is covered by src/map unit tests and the Playwright gates). This file is mine (A), so the fix belongs here.
- **B's REQUEST granted**: devDependencies `geojson-vt@5.0.4`, `vt-pbf@3.1.3` added (exact pins, repo style), plus `pbf@3.2.1` + `@mapbox/vector-tile@3.0.0` used by the new data test. Note B's progress file said `pbf@3.2.1` (correct) but `@mapbox/vector-tile@3.3.0` (that version does not exist; 3.0.0 is latest) and `vt-pfb` (typo for `vt-pbf`). B can drop the `npm install --no-save` stand-in line from scripts/data/README.md (their file, their call).
- **New gate `tests/data.test.ts`** (A owns tests): suburbs/water/parks must parse with the contract shape (suburbId/name/inner; melbourne + carlton present; no duplicate ids), every street tile must decode with the `streets` source layer and a `class` property, metadata.json must match the tiles on disk, everything under 25 MiB. B's data passes.
- **B's docs REQUEST granted**: SPEC.md and 13-data-sources.md now say parks come from Vicmap Features of Interest reserves (CC BY 4.0), with the VEAC Datashare-login reason recorded.

## Done (2026-12-28, session 3 — blockers cleared)
- Owner made the repo public (Actions now free and working) and provided a fresh Cloudflare token; I updated the CLOUDFLARE_API_TOKEN repo secret.
- Re-ran the main workflow: quality job ran on a real runner and passed (lint, 16 tests, build, lane-check); deploy job passed and pushed the site live.
- **Site live: https://urbanica.urbanica.workers.dev** — verified: root 200, assets 200, deep links /suburbs/carlton and /suburbs/melbourne and even unknown /foo return the app HTML with 200 (SPA fallback works). One early 404 right after deploy was propagation lag only.
- Re-ran PR #2's checks; quality passes on B's branch too (deploy correctly skipped off main).
- Full loop now proven end to end: merge to main → CI green → automatic deploy.

## Next
- B's remaining commits on PR #2 (water, parks, CBD+Southbank street tiles, serving/size tests) → re-review, merge when checks pass, deploy.
- Watch for PRs from C, D, E; review and merge when checks pass; handle REQUEST notes; join the parts.
- Before release: Playwright on Chromium/WebKit/Firefox at phone + desktop sizes; main content < 2.5 s on mid-range phone; no Playwright workflow yet.
- Cloudflare Web Analytics needs a custom domain zone — ask owner if/when.
- Consider testid conventions (`map`, `home`, `suburb-page`) with C and D at merge time.
- Old dead Cloudflare token is gone from secrets; nothing else pending on the owner.

## Done (2026-12-28, session 4, continued — merges, joins, Playwright gates)

- **Merged PR #6** (Agent B follow-up, `lane/B-review-fixes` @ 22c18fa, merge 2974106): config schema + validator tests, the five lint findings, and a tile-coverage test that catches skipped street tiles (the SPA fallback would hide a missing tile behind a 200 HTML). Verified locally: 34 tests, lint, build, lane-check. B had branched off the current main, so no merge-ref trouble.
- **Merged PR #4** (Agent C map, `lane/C-mapview` @ a94da585, merge aa4d7e1). Its red X was a frozen merge ref: GitHub kept `refs/pull/4/merge` at `1ce8b58` (C head + main @ e68d194, before the jsdom fix), and it never refreshed after two base pushes, a body PATCH and re-runs. I merged with the rationale posted as a PR comment: the real join tree passed all gates locally (58 tests, lint, build, lane-check) and a real-browser check, and main CI re-runs everything (quality + deploy) after merge. Main went green and **the live site now shows the real map: 489 suburb labels, click/hover/Escape/zoom verified on https://urbanica.urbanica.workers.dev**.
- **PR #5 merge-ref lesson for every lane**: PRs opened before a base change can keep failing on a stale merge ref. Remedy that worked: verify the true join locally, post the rationale, merge (mergeable=true), let main CI be the authoritative gate.
- **PR #8 opened — Playwright release gates** (branch `lane/A-e2e`; D's interface PR took the #7 number in between):
  - `playwright.config.ts`: six projects — Chromium/WebKit/Firefox × desktop (1280×800) and phone (390×844, touch; Chromium also `isMobile`, DPR 2). `tests/e2e/*.e2e.ts` naming keeps vitest away. webServer builds and serves `dist` via `scripts/e2e/serve.mjs`.
  - `scripts/e2e/serve.mjs`: gzip + SPA-fallback static server that mirrors Cloudflare (vite preview serves raw bytes, which tripled the wire size and made early timings meaningless).
  - `tests/e2e/app.e2e.ts`: opens on inner Melbourne with ≥60 real names (≥8 on phone) incl. Carlton; click locks Carlton + Escape clears (waits for label-position stability — the opening fitBounds animates and a stale box clicks the background); zoom buttons thin and restore labels; deep link /suburbs/carlton loads the app shell; attribution visible. Any uncaught page error fails the run. Locally: 10/10 pass on Chromium desktop + phone.
  - `tests/e2e/budget.e2e.ts`: SPEC budget gate — main content (canvas + ≥20 visible labels) under Lighthouse mobile presets (4× CPU, Slow 4G 1.6 Mbps/150 ms RTT) must be < 2500 ms. **Honest current number: 7340 ms.** Runs on main pushes only (not PRs) so the fix can land without blocking other lanes.
  - `.github/workflows/e2e.yml`: `e2e` job on PRs + main (`--grep-invert "main content"`), `budget` job on main only; browsers with `--with-deps`; artifacts on failure.
  - Local sandbox limits (recorded honestly): WebKit cannot launch here (missing system libs) and Firefox launches without WebGL — both fine on GitHub runners; the six-project matrix is proven in CI, not on my machine.

## Done (2026-12-28, session 4, end — Playwright green, D merged, tab order fixed)

- **PR #8 merged** (merge a6a42b7). Getting the six-project matrix green took three facts, each found by a targeted CI round with diagnostics in the failure message:
  1. Firefox on runners cannot create WebGL contexts headless ("AllowWebgl2:false restricts context creation") — `webgl.force-enabled` pref alone is not enough; the documented remedy is running the suite under **xvfb-run** (headless Firefox needs a real X display for GLX). All 10 Firefox tests green after that.
  2. WebKit ignored a single-jump `page.mouse.move` onto the canvas (DOM buttons got real clicks fine). In-page diagnostics proved the app chain was fine (a dispatched MouseEvent drove hover end to end). The fix that made **real** input work: `mouse.move(x, y, { steps: 10 })` + settle. The dispatched-events fallback stays in the test as insurance with the event-hop log; it never fires today. 30/30 across all six projects with trusted input.
  3. The hover-first click flow (assert `.is-hover` before clicking) both hardens the gate and diagnoses; it also verifies the SPEC "hover previews" feature in every engine.
- **E2E workflow on main** (`e2e.yml`): matrix on PRs + main, budget job on main only. The budget is honestly red until C's fix (see REQUEST C-2) — it does not block deploys (separate workflow from ci.yml).
- **PR #7 (Agent D interface) merged** (merge 77082f2). Their branch predated the e2e infra (no E2E run on the PR), so I ran the exact join locally: 96/96 unit tests, lint, tsc, build, lane-check, Playwright 11/12 on Chromium desktop+phone. The one failure and the budget (8126 ms on the full join) are the two documented C-lane REQUESTs below — merging D does not create them, and holding the UI would not fix them.
- **App tab order fixed** (D's REQUEST to me, branch `lane/A-app-order`): `App.tsx` renders `<Home />` before `<MapView />` so the skip link and search lead the tab order (both fixed/absolute, nothing visual changes). Deep-link e2e strengthened to assert D's real `<h1>Carlton</h1>` page instead of "attached" — now the SPA-fallback gate proves visible content.

## Next
- C's lane has un-PR'd commits (`lane/C-mapview` @ af959ed: real street MVT tiles via metadata.json, opening camera retune, zoom-aware label collision placement, jsdom worker fix). When their PR opens: verify the zoom buttons clear D's 102px sheet (their current 84px is still covered — D suggested 110px), check the attribution wording flips per-dataset, re-run the six-project matrix + budget, merge.
- E (content) has not started; when content/*.json lands: the glob D built picks it up with zero code change; spot-check the two full pages against the panel max-height.
- Before release: budget under 2.5 s (REQUEST C-2, measured 8126 ms on the full join), e2e chromium-phone zoom green, a shared core loader for suburbs.geojson would help both (my follow-up).
- Cloudflare Web Analytics needs a custom domain zone — ask owner if/when.

REQUEST Agent C (updated):
- **C-2 (budget, still open)**: suburbs-first rendering. `loadMapData()` still awaits water + parks before the map renders. Measured on the full join (B data + C map + D UI): **8126 ms** vs the 2500 ms gate under Lighthouse mobile presets. Fix in your lane: render when suburbs.geojson resolves, stream the rest in.
- **C-1 (streets)**: your af959ed looks like the fix (VectorTileSource from metadata.json, bounded so the SPA fallback never answers a tile request) — land it as a PR and I will re-verify the attribution wording and the z14 fade-in against the concept art.
- **C-3 (zoom buttons vs D's sheet, from D via me)**: on ≤768px the collapsed sheet is 102px tall and still covers `.zoom-buttons` at your incoming `bottom: 84px` — lift to ≥110px (D's number) or move the buttons; my e2e catches this objectively (chromium-phone zoom test fails on main until then). Same for the attribution control.

REQUEST Agent D: none open — your App.tsx ask is landed (lane/A-app-order); the shared suburbs.geojson loader in src/core is mine to do as a follow-up, no action for you.
- **C-2 (budget)**: `src/map/data.ts` `loadMapData()` awaits all four datasets before the map renders, so water (202 KB gz) + parks (170 KB gz) sit on the main-content critical path. Measured under Lighthouse mobile presets (4× CPU, Slow 4G): **7340 ms**; budget is 2500 ms (tests/e2e/budget.e2e.ts, runs on every main push). Suggested fix in your lane: render as soon as suburbs.geojson arrives and stream the rest in when ready (the fitBounds opening needs only suburbs).
- **C-1 (streets)**: the streets layer probes `/data/streets/streets.geojson` and `index.geojson`, but B ships MVT `.pbf` tiles + metadata.json. The probe 404s (locally) or gets SPA-fallback HTML (deployed), the JSON parse fails and the map silently loads your sample street lines. Consume it as a VectorTileSource per B's note (`tiles: ["/data/streets/{z}/{x}/{y}.pbf"]`, source layer `streets`, properties name/class, bounds/minzoom/maxzoom from metadata.json — set `bounds` so missing tiles are never requested). Until then the attribution says "stand-in sample geometry" even though suburbs/water/parks are live — flip that wording per-dataset when you touch it.

REQUEST Agent D (for when your lane lands):
- `SuburbPage`/`Home` skeletons are empty elements, so Playwright can only assert `toBeAttached`. Please always render a heading with the suburb name in `SuburbPage` (even for placeholder content) so the visible-content assertions can strengthen; keep testids `home` and `suburb-page`. MapView reserves ~380 px left on desktop and ~38% bottom on phone for your panels — tell C if that changes.
