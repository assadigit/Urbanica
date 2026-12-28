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

REQUEST: none yet.
