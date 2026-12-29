# Agent E — QA — map detail everywhere (Round 3)

## Session 1 — 29 December 2026

**AGENT E — DONE** (Session 1 scope; nothing blocked)

- Base commit `1a557fc` (contract `map-detail/1.0`); branch `agent/e-detail`; worktree `worktrees/e-detail`.
- Code commit `fb3f068` (tests) + this report. No push, no PR, no npm install, no server left running.

### Files
Created: `tests/assets-budget.test.ts`, `tests/e2e/detail.e2e.ts`, `tests/e2e-helpers.test.ts`, `docs/progress/E-DETAIL.md`.
Modified: `tests/e2e/helpers.ts`, `tests/e2e/stations.e2e.ts`, `scripts/e2e/lib/dom.mjs`.
Not touched: `tests/data.test.ts` (already conditional), `playwright.config.ts`, `scripts/e2e/visual.mjs`, `docs/qa/*`.

### What was built
1. **Asset budget** (`tests/assets-budget.test.ts`, vitest): files under `public/data/` ≤ 15,000; `detail/**` ≤ 70 MB and no file > 1 MB; `transit/**` ≤ 3 MB and no file > 1 MB; only `14`/`15` zoom folders and every tile at `detail/<14|15>/<x>/<y>.pbf`; `detail.json.tiles` = `.pbf` count, `.bytes` = sum of file sizes (0.5 % rounding tolerance; the exact tile count guards drift), `minzoom/maxzoom` 14/15; `transit.json.files.{train,tram,bus}.bytes` = the files. Every failure message prints the measured number and the limit. "MB" read as 1,000,000 bytes (stricter).
2. **Browser helpers** — in-page observers in `scripts/e2e/lib/dom.mjs` (`hasMapHook`, `mapViewInPage`, `detailSources`, `layersForSourceLayer`, `layersForSource`, `layerRanges`, `renderedFeatures`, `lineWidths`, `projectPoint`, `tileBox`, `busSwitchState`), Node side in `tests/e2e/helpers.ts` (`trackRequests`/`requests`/`tileRequests`/`transitRequests*`, `consoleErrors`/`consoleMessages`, `setView`, `skipWithoutMapHook`, `MapHookMissingError`, `rendered`/`waitForRendered`/`findRenderedPixel`, `lineWidthsOf`, `rangesOf`, `project`/`tileScreenBox`/`boxAround`, `tileOf`/`tileCentre`/`tileIntersects`, `metresPerPixel`, `busSwitch`/`toggleBusRoutes`).
   - Layers and sources are discovered by what they draw (`source-layer`, `urbanica-tiles://detail/` template, the line-file `data` URL, `kind`) — never by Agent B's ids, which the contract does not fix.
   - `setView` jumps through `window.__urbanicaMap`, waits for MapLibre `idle`, and fails if the camera did not land on the zoom/centre asked for. Without the hook it throws `MapHookMissingError` (message names CONTRACTS-DETAIL §6.1); `skipWithoutMapHook(page)` turns that into a skip.
   - `consoleErrors` filters nothing: every `console.error` and uncaught page error; `consoleMessages` keeps warnings too.
3. **`tests/e2e/detail.e2e.ts`** — (a)–(j) plus (b+). Live now: (b). Fixme (`test.fixme(true, "needs Agent B's layers / Agent A's published set")`): (a) ×2 variants, (b+), (c), (d), (e), (f), (g), (h) ×4 (one per `config/city.json → shopping.pinned`), (i), (j). 30 skipped / 2 passed across the two Chromium projects.
   - (a) runs twice: the Cloudflare shape (a routed `200 text/html` answer — zero console errors allowed) and the test server's 404 (only Chromium's own "Failed to load resource" line at the tile's URL is allowed). The gap tile is found at run time by probing fixed candidates inside `detail.json.bounds` (fixture: `14/14789/10053`, east of the CBD tile), so the same test works on the published set.
   - (c) **evaluates the layers' `line-width` as MapLibre itself did at zoom 15** (the style layer's recalculated paint, read through the hook), for the line layers that actually painted each kind on screen; like-for-like comparisons (casing vs casing, fill vs fill). Painted-pixel measurement was rejected: the CBD grid's crossings and parallel casings make a profile ambiguous.
   - "renders" everywhere = `queryRenderedFeatures` through the hook (honours zoom ranges); (d) additionally samples the painted canvas at a pixel MapLibre says a train line covers; (j) samples the bay pixel to prove the frame is not blank.
   - Lazy loading (§10) is asserted from the request log: which line files were fetched at 12 / 12.4 / 12.5 / 14.4 / 14.5, and that no detail tile is requested at zoom 12 or at zoom 16 (overzoom).
4. **`tests/e2e/stations.e2e.ts`** rewritten for tile stations: jumps to the CBD at zoom 15.5 through the hook and expects a rendered `stops`/`station` label (or the existing DOM `.station-label`) with "Southern Cross" and a City Loop station; fixme until B lands. The drag/search choreography and the nine-name GeoJSON list are gone with the data they tested.
5. **Helper unit tests** (`tests/e2e-helpers.test.ts`, jsdom, 15 tests): the collectors with a fake page (nothing filtered, status/failed bookkeeping, untracked page refused), `setView` without the hook and with a wrong landing, `toggleBusRoutes` without the switch, the §13 fixture tiles reproduced by `tileOf`, and every in-page observer against a fake `window.__urbanicaMap`.

### Decisions worth knowing
- `scripts/e2e/serve.mjs` answers a missing `.pbf` with 404 (its SPA fallback only covers extensionless paths) while Cloudflare answers `200 text/html`; (a) covers both shapes rather than changing the server's deliberate 404 rule.
- MapLibre 6.23.1 facts verified in `node_modules/maplibre-gl/src`: `queryRenderedFeatures` returns a flat `MapGeoJSONFeature[]` with tile-coordinate geometry (so "within 300 m" uses a screen box around the hook's projection, shrunk by 10 px for the pin's own box); every style layer `recalculate`s on each zoom update (`style/style.ts:810`), so `layer.paint.get("line-width")` is the evaluated value at the current zoom; no `bbox` query option (geometry form used).
- (j) asserts "no detail feature other than `water`" over the bay: the published set's bounds cover the bay, where the tile `water` layer may legitimately paint; on the fixture the screen paints nothing. Tighten or keep in Session 2 against the published set.

### Commands run (verbatim results)
- `npm run lint` → `Checked 165 files in 187ms. No fixes applied.` (clean)
- `npm test` → first run `Test Files 1 failed | 48 passed (49)`, `Tests 3 failed | 484 passed | 1 skipped (488)` — the 3 were expectation slips in my new `tests/e2e-helpers.test.ts` (style order, a fake that ignored the `layers` option, a wrong index), fixed; the file then passes `15 passed (15)`. Full-suite re-run appended below.
- `npm run build` → `✓ built in 1.70s` (tsc + vite; the existing >500 kB chunk warning only).
- `E2E_PORT=4184 npx playwright test tests/e2e/detail.e2e.ts tests/e2e/stations.e2e.ts --project=chromium-desktop --project=chromium-phone` → `30 skipped`, `2 passed (18.5s)`; the passed ones are (b) on both projects; Playwright started and stopped its own server on 4184 (`pgrep` afterwards: none).
- Fixture decoded with `@mapbox/vector-tile` (scratch script in `/tmp`, not committed): 13 tiles, 144,428 bytes; `detail.json.tiles` 13 / `bytes` 144,428 match; transit 1,080,494 bytes, largest file 937,219.

### Evidence
No screenshots this session: nothing visible changed (the detail layers are Agent B's). Visual captures (`docs/qa/detail-*.png`, zoom 14 and 15 at the CBD and Footscray, desktop and phone, manifest entries) wait for (a)–(j) to run, as the brief schedules.

### REQUESTs
- REQUEST (Agent B / orchestrator, `orchestrator/CONTRACTS-DETAIL.md`): the contract does not name layer ids or the detail source id. Not blocking — the gates discover layers by `source-layer`/`kind`/template — but a short "layer ids" table in §6 would let Session 2 assert the style directly. Proposed addition: `detail` source id and `<kind>-casing`/`<kind>-fill` road layer ids, stop/shopping symbol layer ids.
- REQUEST (Agent C): `data-testid="bus-routes-switch"` must be a real `<input type="checkbox">` (or carry `aria-checked`); (g) reads `checked`/`aria-checked` and clicks the visible instance.

### Risks / follow-ups
- The fixme tests have never executed against a real map; expect Session-2 adjustments where B's or C's implementation differs from the assumptions above (label mechanism, symbol layers for pins, Chromium's 404 console line carrying the tile URL in `location().url`).
- `tests/e2e/detail.e2e.ts` reads `config/city.json` from disk at load time (pinned places) — fine for the repository, would need a served copy if the gates ever run away from the checkout.

### Exact next step (Session 2)
1. `git merge origin/integration/map-detail` into `agent/e-detail`.
2. Remove every `test.fixme(true, …)` line in `tests/e2e/detail.e2e.ts` and `tests/e2e/stations.e2e.ts`.
3. Gates, one at a time: `npm run lint && npm test && npm run build`; then `E2E_PORT=4184 npx playwright test tests/e2e/detail.e2e.ts tests/e2e/stations.e2e.ts --project=chromium-desktop --project=chromium-phone` (Playwright builds and serves on 4184 itself; `pkill -f "serve.mjs --port 4184"` if anything is left).
4. Extend (c)–(j) to the six places and zooms of the brief, run the label-overlap measurement, update `tests/data.test.ts` / `tests/fail-closed.test.ts` / `tests/fixtures.test.ts` for B's REQUESTs, run WebKit and Firefox, write `docs/QA-REPORT.md`.

### Prompt for Session 2
Read docs/SPEC.md, orchestrator/CONTRACTS-DETAIL.md and docs/progress/E-DETAIL.md. You are Agent E (QA), Session 2 of the map-detail round, worktree `worktrees/e-detail`, branch `agent/e-detail`, port 4184. Merge `origin/integration/map-detail`, remove every `test.fixme` in `tests/e2e/detail.e2e.ts` and `tests/e2e/stations.e2e.ts`, and make the gates pass on the published set by fixing the tests (never weakening a gate you did not write; say so with evidence if a gate is wrong). Then follow "Exact next step" items 3–4 in the progress file, capture `docs/qa/detail-*.png` (zoom 14 and 15, CBD and Footscray, desktop and phone) with manifest entries, and commit the updated `docs/progress/E-DETAIL.md` and `docs/QA-REPORT.md`. Do not push, do not open a PR, do not run npm install.

### Full-suite re-run after the fixes (appended verbatim by the final gate run)
 Test Files  49 passed (49)
      Tests  487 passed | 1 skipped (488)
   Duration  35.63s (environment 41%, tests 34%, import 23%, transform 2%, worker 1%)


## Session 2 — 29 December 2026 (the published set)

**AGENT E — DONE** (Chromium); Firefox and WebKit are blocked on this host and are CI items.

- Merged `integration/map-detail` twice (to `7839af6`: Agent A's metropolitan set, Agent B's layers and session 3, Agent C's legend). Commits on `agent/e-detail`: `8858d52` (gates live) and the final commit with the captures, the reports and the `overview.e2e.ts` fix. No push, no PR, no server left running.
- Files this session: `scripts/e2e/serve.mjs` (SPA fallback for every missing path), `scripts/e2e/lib/dom.mjs` (label readers, overlap measurement, source ids by §6.1), `tests/e2e/helpers.ts` (switch scoped to the visible surface; label helpers), `tests/e2e/detail.e2e.ts` (fixmes removed; DOM-label assertions; 12.51/14.51 thresholds), `tests/e2e/stations.e2e.ts`, `tests/e2e/detail-places.e2e.ts` (new), `tests/e2e/overview.e2e.ts` (JSON content type for the optional context file), `tests/e2e-helpers.test.ts`, `docs/qa/detail-*.png` (60) + `docs/qa/manifest.json`, `docs/QA-REPORT.md` (Round 3 section), this file.
- Results: lint clean; `npm test` 52 files / 571 passed / 1 skipped; build ok; Chromium whole suite 166 passed / 0 failed (desktop + phone); label gate 0 landmark-station-shopping overlaps and 0 street overlaps on all 36 gated screens (60 screens measured, none with any overlap); budget 6289 ms standalone (over 6 s) and 5624 / 5605 ms in-suite (under). Details and the matrix: `docs/QA-REPORT.md` §R3-S2.
- REQUEST (orchestrator): run the e2e matrix on CI for Firefox and WebKit — this host cannot launch WebKit (eight missing system libraries) and its Firefox never paints the map canvas (`map canvas painted — Timeout 30000ms`, 15/15 detail gates). REQUEST (Agent A / orchestrator): re-measure the phone budget on a CI runner; 6289 ms was measured once on this sandbox.
- Decision: desktop captures over the 400 KB budget are stored at 0.75 scale (PNG, `storedScale` in the manifest) rather than changed in format.
- Next step: on CI, `E2E_PORT=4184 npx playwright test` on all six projects; paste the Firefox and WebKit columns and the budget number into `docs/QA-REPORT.md` §R3-S2.4/§R3-S2.6.

### Prompt for a follow-up session
Read docs/SPEC.md, orchestrator/CONTRACTS-DETAIL.md and docs/progress/E-DETAIL.md. You are Agent E (QA) for the map-detail round, worktree `worktrees/e-detail`, branch `agent/e-detail`, port 4184. Merge `origin/integration/map-detail`, run the whole e2e suite on all six Playwright projects on a host with WebKit's libraries and a Firefox that paints WebGL, record the matrix and the phone budget number in docs/QA-REPORT.md §R3-S2, and close the open items there. Do not push, do not open a PR, do not run npm install.
