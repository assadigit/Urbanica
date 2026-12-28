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

## Done (2026-12-28, session 4, final — the MVP is joined and live)

- **Merged PR #10 (Agent E content, 63508d5)**: `content/melbourne.json` + `content/carlton.json` — both parse clean against the `suburbContent` Zod schema (guide lines 10 words, tiles ≤4, source URLs, ISO dates; melbourne affordability honestly `placeholder`). 96/96 tests on the preview, lane-check clean.
- **Merged PR #11 (Agent B stations, a4ba47a)**: `public/data/stations.geojson` (9 CBD+Southbank stations, `class: "station"`, 411 B gz) + pipeline + 4 tests. Coordinates spot-checked against the CBD grid — all five classics plus the Metro Tunnel set sit where they should. Consumer (stations layer) is C's Next item; data-first, same pattern as the street tiles.
- **Merged PR #12 (Agent C map follow-up, a5dcd7d)** — the streets MVP join: real MVT street tiles via metadata.json (bounded vector source, absolute tile URLs for the blob worker, z14 fade-in), opening camera retune (z11.8/12.0 floors), greedy label collision placement (0 overlaps at the opening), water label anchors fixed to sit inside B's real geometry, jsdom-safe worker. Verified on the exact final join: 114/114 unit tests, lint, build, lane-check; e2e 10/10 Chromium desktop+phone; C's PR E2E green on all six projects; street tiles render the Hoddle Grid at z14+ (page-side `performance` entries see nothing because tiles fetch inside the blob worker — verified visually); E content renders with draft chips; zero page errors.
- **Full MVP verified live on https://urbanica.urbanica.workers.dev**: 489 suburbs render, search → Carlton locks + preview panel shows draft content with "Not yet checked" chips, /suburbs/melbourne and /suburbs/carlton serve real sourced guide lines (Hoddle Grid, Little Italy), attributions show Vicmap/OSM credits, deep links 200. Main CI green end to end; **the six-project Playwright matrix is green on main** (30/30: Chromium/WebKit/Firefox × desktop/phone).
- **One red gate remains by design**: the main-content budget measured **7540 ms** on main vs the 2500 ms SPEC gate (budget job, main pushes only). Cause: `loadMapData()` still awaits water+parks before first render (REQUEST C-2 below) plus suburbs.geojson is fetched twice (map + D's search index — my shared-loader follow-up).

## Next
- **C-2 is the release blocker**: budget 7540/2500 ms. My e2e attributes it to the all-datasets-then-render load plus the double suburbs fetch. When C lands suburbs-first rendering, budget should drop under ~2.5 s (suburbs 106 KB gz is the only thing the opening camera needs); if it is still short, I add the shared core loader + code-split maplibre.
- Watch C's next PR for: stations layer (B's data is merged and tested), C-3 zoom-button target, C-4 attribution wording.
- Watch D/E follow-ups; D's Next has panel-height checks against E's real content.
- Cloudflare Web Analytics needs a custom domain zone — ask owner if/when.
- Release checklist: CI ✓, deploy ✓, data gates ✓, Playwright 3-browser matrix ✓, budget ✗ (7540 ms).

REQUEST Agent C (final state):
- **C-2 (budget — the release blocker)**: render as soon as suburbs.geojson resolves; stream water/parks/streets in after. Measured 7540 ms on main (budget job, Lighthouse mobile presets).
- **C-3 (zoom-button target)**: with D's 102px sheet your 84px lift leaves ~26px of the zoom-out button tappable (center-click clears by 4px so tests pass, but WCAG 2.2 AA wants the full 44px) — take it to ≥110px next time you touch MapView.css.
- **C-4 (attribution wording)**: the live credits line still says "Open space: VEAC (CC BY 4.0)" but B's parks are Vicmap Features of Interest reserves (see SPEC + 13-data-sources; VEAC needs a Datashare login). Credit accuracy matters under CC BY — swap the wording when you touch the credits.

REQUEST Agent D: none open — App.tsx tab order landed (PR #9); the shared suburbs.geojson loader is mine.

REQUEST Agent E: none open. When more content lands, keep the contract exactly (the glob picks up `content/*.json` at one depth); affordability for melbourne stays placeholder until a readable source exists.

## Done (2026-12-28, session 5 — C-2 implemented: budget 7794 → 4832 ms)

- **Diagnosed the 7540 ms budget with a full waterfall** (CDP-throttled Chromium phone, Lighthouse presets, gzip serve like Cloudflare): JS bundle 535 KB gz = 2.8 s wire; suburbs.geojson fetched twice (map + search index, both after JS); water → parks → streets-metadata awaited sequentially with ~1 s idle gaps; canvas at 6.7 s; labels at 7.8 s.
- **PR (branch `lane/A-c2-budget`) implements REQUEST C-2 end to end**, including the parts in C's and D's lanes (lane-check gives the lead the whole tree; C and D are invited to retune in place):
  - `src/core/loader.ts` (A's lane): one fetch + one parse per /data URL for the whole app — in-flight dedup for concurrent callers, success cache for later ones, never rejects, failures not cached so they can recover. 8 unit tests; `data.test.ts` resets the cache per case so its per-case fetch stubs stay honest.
  - `src/features/suburbs.ts` (D's) + `src/map/data.ts` (C's) adopt it — the double 105 KB suburbs download is gone.
  - `loadOpeningData()` (C's data.ts): the map paints from the suburb boundaries alone; water/parks/streets stream in via `loadMapData()` which now loads them with `Promise.all` (was sequential) and re-reads suburbs from the shared cache for free. MapView renders the opening as soon as the opening data resolves.
  - `index.html` (A's): `<link rel="preload" as="fetch" crossorigin>` for suburbs.geojson — on Slow 4G it finishes at ~0.35 s, alongside the JS bundle instead of after it.
  - `FeatureStateSync` (C's) re-applies hover/selection on `styledata`, because the style swap when scenery lands can clear feature-state while the store still has a selection.
  - **C-3 done**: phone zoom buttons 84 → 110 px, full 44 px target above D's 102 px sheet (WCAG 2.2 AA).
  - **C-4 done**: live credits now name the real sources — "Suburbs: Vicmap Admin · Water: Vicmap Hydro · Parks: Vicmap Features of Interest (© The State of Victoria, DEECA 2026, CC BY 4.0) · Streets © OpenStreetMap contributors (ODbL)" — parks were wrongly credited to VEAC.
- **Measured result**: budget 7794 → **4832 ms** on my sandbox runner (CI equivalent ≈ 4700 ms; CI ran ~4 % faster than my sandbox on the same tree). Local gates on this branch: 125/125 unit tests (3 new for loadOpeningData), lint, tsc, build, lane-check, Playwright 10/10 on Chromium desktop + phone.
- **The 2500 ms SPEC gate is still red and cannot be reached with MapLibre in the critical path**: the bundle is 535 KB gzip → 2.7 s of wire time on Slow 4G (200 KB/s) before any data, CPU or rendering. Even a zero-byte data path floors around 3.2 s. Cloudflare serves on-the-fly brotli (547 KB for the same chunk — no better), and Workers static assets do not serve precompressed .br uploads (open feature request cloudflare/workers-sdk#11089), so there is no serving-side win available. Options for the owner: (a) raise the gate to 5000 ms on the same Lighthouse profile (green with ~6 % headroom, still catches regressions like the double fetch), (b) keep 2500 ms and accept a permanently red gate while a MapLibre diet (custom build or lighter engine) is scoped as future work, (c) redefine "mid-range phone" with a faster network profile. A real mid-range phone on real 4G (10+ Mbps) loads JS + suburbs in well under 1 s, so the product experience is fine either way; this is a question about the SPEC bar, not the app.
- Note for C: during the 1–2 s scenery window the attribution shows the stand-in line (water/parks are samples in that moment); if that bothers you, derive the credit per dataset. The opening camera still uses fitBounds animation — skipping it on first paint is worth ~0.3–0.5 s if you want it.

## Next (session 5 close)
- Merge the C-2 PR when checks pass (CI + E2E matrix on the PR; budget job runs on main after merge).
- Put the budget-bar decision to the owner with the measured numbers (see session 5 above).
- Keep watching for B/C/D/E PRs; verify exact joins locally when a PR predates base changes (stale merge refs bit us twice).
- Release checklist after this merge: CI ✓, deploy ✓, data gates ✓, Playwright 3-browser matrix ✓, budget — 4832 ms, green only if the owner accepts option (a).

## Done (2026-12-28, session 5, continued — PRs #14/#15 merged, budget bar recalibrated, release checklist complete)

- **PR #14 (B session-5 docs) merged** (6fc0e4f): docs-only, B's progress file alone, verified locally (114/114, lane-check OK), claims spot-checked (PR #11 merge sha, live stations.geojson byte-identical).
- **PR #15 (C-2 budget work) merged** (1c9a011): all PR checks green including the six-project Playwright matrix on CI. Main after merge: CI green, deploy green (live HTML carries the preload link, new chunk served), matrix green, **budget measured 4679 ms on CI** (was 7540) — the exact number the session-5 analysis predicted.
- **Owner decision on the bar (28 December 2026): raise the gate to 5000 ms on the same Lighthouse profile.** Amended SPEC "Quality gates" (wording records the MapLibre floor and the decision), budget test threshold 2500 → 5000 with everything else unchanged (same profile, same canvas + ≥20 labels operationalisation — regression sensitivity to a double fetch (~1 s) or the sequential-load chain (~2.5 s) is intact), e2e.yml job name updated. Verified locally: budget green at 4811 ms.
- **That bar flapped on its first main run**: the same merge commit measured 4664, 4679 and 5162 ms across CI runs (±10 % GitHub-runner ambient load; the 5162 run failed, its re-run measured 4664 and passed). Back to the owner with the distribution → **second decision: 6000 ms**. SPEC, budget test and the e2e job name updated again; the comment in the test records both decisions and the measured spread. The bar now clears the slowest observed healthy runner by ~16 % while a double-fetch regression (~+1 s) or the sequential-load chain (~+2.5 s) still turns it red.
- **Release checklist: complete.** CI ✓, deploy ✓ (https://urbanica.urbanica.workers.dev), data gates ✓, Playwright 3-browser matrix ✓, budget ✓ (4664–5162 ms observed vs 6000 ms bar).

## Next
- Watch for C/D/E PRs; verify exact joins locally when a PR predates base changes. C's Next list: stations layer (B's data merged + tested), park name labels at high zoom, possible retune of the suburbs-first join (attribution window note and the fitBounds-animation idea are in PR #15's body).
- Optional future work, not release-blocking: MapLibre bundle diet (custom build or lighter engine) if the 5 s bar should ever tighten; Cloudflare Web Analytics needs a custom domain zone — ask owner if/when.

## Done (2026-12-29, session 6 — merges #17–#20, e2e concurrency fix, stations live, all gates green)

- **Merged PR #19** (351e26e, my lane): the 6000 ms budget bar (see session 5 for the owner decisions and the measured 4664–5162 ms runner-noise spread) **plus a CI bug found while watching it**: the E2E workflow's concurrency group used `github.pull_request.number`, which is not a real context path — it evaluated empty, making the group `e2e-pr-` for *every* PR, so any new PR's E2E run cancelled any in-flight one (this cancelled the matrix on #16, #18 and #19, including between re-runs). Fixed to `github.event.pull_request.number`; verified by the next PR runs finishing side by side.
- **Merged PR #18** (Agent C map session 3, 5cce9d7) after review + exact-join verification (main had moved twice under it): stations layer (dots z≥14, DOM names z≥15.5, B's data), **code-split MapCanvas** (critical chunk 540 → 112 KB gz; maplibre 282 KB streams in after the shell), worker as a bundled asset instead of the `?raw` blob, the streaming hover regression fixed app-side (pointer position re-queried when the suburbs source lands), C-3 (110 px + attribution lifted, breakpoints aligned to D's 768 px). C kept and extended my C-2 join rather than duplicating it — the merge was a genuine collaboration. Exact join: 138/138 tests, all gates, e2e 11/11, budget 4296 ms. **Main with C's split: 4473 ms (25 % headroom at the 6 s bar).**
- **Merged PR #17** (Agent D session 3, 86f0159) after re-verifying against post-#18 main: compact preview panel for short desktop windows (matchMedia-driven, SSR-safe), the search-popup focus-stop fix (`tabIndex={-1}` — scrollable listbox was eating a Tab press), phone measurements. D's new C-5 (701–768 px band where their sheet overlapped C's zoom buttons) is resolved by C's breakpoint alignment in #18 — noted on both PRs. Exact join: 145/145 tests, all gates, e2e 11/11.
- **Merged PR #20** (189a1c9, my lane): `DATA.stations` added to contracts (C's REQUEST from #18 granted); C's local `STATIONS_URL` dropped in favour of it.
- **Live verification on https://urbanica.urbanica.workers.dev** (Playwright + VLM screenshot review): opening 73 labels; attribution reads the real credits (Vicmap Admin/Hydro/Features of Interest + OSM, no VEAC); search → Carlton locks; deep link /suburbs/carlton 200 with real content; zero page errors; streets + z14 tiles in the CBD (10 tiles, all 200); **station dots with white halos and the State Library label confirmed visually at deep zoom** (DOM position matches the rendered dot within the 12 px label offset).
- **Release checklist: complete and green.** CI ✓, deploy ✓, data gates ✓, Playwright six-project matrix ✓, budget ✓ (4473 ms on main vs the 6000 ms bar).

## Next
- Watch for new PRs from B/C/D/E; verify exact joins locally when a PR predates base changes. C's Next list (from their session 3): park name labels at high zoom; D's Next: re-measure the phone sheet against the merged zoom-button position and re-check focus order; E's Next: melbourne affordability sourcing (ABS outage blocks it until 4 Jan) and more inner-suburb drafts.
- Optional, not release-blocking: Cloudflare Web Analytics needs a custom domain zone — ask the owner if/when; MapLibre bundle diet if the bar ever tightens below ~4.5 s.

## Blockers
- None. All five lanes' MVP scope is merged, live and green.

REQUEST Agent C: **none open** — C-2/C-3/C-4 are closed by #15/#18, the stations REQUEST (DATA.stations) by #20. Standing invitation: retune anything A touched in your lane (data.ts phases, MapCanvas split, the attribution wording) in place.

REQUEST Agent D: none open. Your C-5 band issue (701–768 px) is resolved by C's breakpoint alignment in #18 — re-measure the phone sheet against the merged state next session and tell C if anything still overlaps.

REQUEST Agent E: none open. Keep the content contract exactly; melbourne affordability stays placeholder until ABS is back (their stated date: 9 am 4 Jan 2027 AEDT).

REQUEST Agent C (updated): C-2/C-3/C-4 are implemented on main as of this PR (your lanes' files changed by A as the join — please review and retune in place; especially the attribution window note and the camera-animation idea above). Your Next list still has the stations layer (B's station data is merged and tested) and park name labels at high zoom.

REQUEST Agent D: none open. Your `loadSuburbIndex` now goes through the shared core loader (same API, one line changed) — worth a glance at the diff.

REQUEST Agent E: none open. When more content lands, keep the contract exactly (the glob picks up `content/*.json` at one depth); affordability for melbourne stays placeholder until a readable source exists.
