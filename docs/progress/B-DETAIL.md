# Agent B — map detail everywhere (Round 3)

AGENT B — DONE for Session 3's tasks 1–5 and 7; task 6 (Agent E's gates) ran: 4 pass, 28 fail — 26 of the failures are test-side (REQUESTs 1–3), 2 need a re-run after REQUEST 1 (see "Agent E's gates").

## Base, branch, worktree
Branch `agent/b-detail`, worktree `worktrees/b-detail`. Session 3: `git merge integration/map-detail` twice (clean; now includes A's published set, C's legend, E's gates, the orchestrator's label fix cfdc3cc and the contract correction 27e0b22). Commits this session: `b6bb46e` and the report commit. Not pushed, no PR.

## Session 3 changes
1. **Transit fade (§6, §7 as corrected in 27e0b22)** — `src/layers/transit/index.ts`: train and tram `line-opacity` = §7.1 opacity × fade, 1 up to zoom 13.5 and 0 at 15 (`TRANSIT_FADE_ZOOMS`, written as one `interpolate` that is flat below its first stop). Bus lines do not fade and keep 0.45 from 14.5 up. `TRANSIT_WIDTH_ZOOMS = [12, 14]`. Unit tests evaluate the fade at 12, 13.5, 14.25 and 15 and the bus opacity at 12, 14.75 and 16.
2. **Label tokens** — `theme.landmarkLabel #1f3a5f`, `theme.shoppingLabel #3b4250`, mirrored as `--u-landmark-label` / `--u-shopping-label` in `MapView.css`; both added to theme.test.ts's contrast list (≥ 4.5:1 on every fill) and its CSS mirror list.
3. **Station duplicates** — `toNamePoints(…, minSeparationM)` with `dropNearDuplicates`: a station within 60 m of one already kept gets no second label (`STATION_MIN_SEPARATION_M = 60`); unit-tested at about 35 m and 70 m.
4. **Lazy threshold tolerance** — `transitDue` treats a zoom within 1e-6 below a threshold as reached (a camera asked to land on 14.5 can arrive at 14.4999999); unit-tested. Found through E's gate (g).
5. **Label overlaps on the published set** — `docs/progress/evidence/B-DETAIL/overlaps.json`: 6 places × zooms 14, 15, 16 × 1280×800 and 390×844 = 36 views, after `jumpTo` + 3 s, overlaps by `getBoundingClientRect` of every visible `.landmark-label`, `.station-label`, `.shopping-label` and `.street-label` against every visible `.suburb-label`, `.lga-label`, `.water-label`, `.park-label`, `.precinct-label`, `.centre-label`. **Result: 36 views, 0 point-label overlaps, 0 street-name overlaps (max 0 per screen), 0 page errors.** Names render from zoom 16 only (floor 15.5): e.g. CBD 14 point / 15 street names (desktop), Footscray 20 / 24, phone CBD 4 / 4. Zooms 14 and 15 show no names (below the floor). **No tuning was needed: MAX_POINTS 28, MAX_STREETS 24, the 15.5 floor, widths and colours are unchanged — no contract value changed.**

## Gates (verbatim)
`npm run lint` → `Checked 172 files … No fixes applied` (0 warnings). `npm test` → `Test Files 52 passed (52)`, `Tests 571 passed | 1 skipped (572)`. `npm run build` → exit 0 (`✓ built`). Servers on 4182 killed after each run.

## Agent E's gates (fixme removed in the working copy, restored with `git checkout -- tests/`; nothing under tests/ committed)
`E2E_PORT=4182 npx playwright test tests/e2e/detail.e2e.ts tests/e2e/stations.e2e.ts --project=chromium-desktop --project=chromium-phone` → exit 1: **4 passed, 28 failed** (run before the 27e0b22 merge; (c)–(e) assertions on opacity were not re-run).
- PASS: (b) opening view requests no detail tile and no transit file — desktop, phone; (b+) detail.json loads once in phase 3 — desktop, phone.
- FAIL (test race, REQUEST 1): (c) road widths, (d) train line at zoom 12 — both on both viewports. `setView` (tests/e2e/helpers.ts:479) jumps the camera and returns without waiting for tiles or for the lazy transit fetch; (c) then reads rendered roads (`freeway roads paint at zoom 15 in the CBD: expected > 0, received 0`) and (d) reads the style (`the train-lines source … received null`) before the data has arrived. The layers do deliver: the same views measured through the hook after `loaded()` + 3 s show 127 street features at zoom 14 and the train source at zoom 12 (Session 2 measurements.json, overlaps.json).
- FAIL (test race / precision, REQUEST 1): (e) tram at 12.5, (g) bus at 14.5 — (g) polls 10 s for the bus source at exactly 14.5 and times out. The loader now tolerates a hair below the threshold (change 4); MapLibre's own `minzoom` on a camera landed at 14.4999 may still not draw the layer — the test should use 14.51 or compare with a tolerance.
- FAIL (local-server artifact, REQUEST 2): (a) ×2, (f), (h) ×4, (i), (j), stations.e2e — each asserts an empty error log and receives `Failed to load resource: 404` lines for `/data/central-city-context.geojson`, `/data/central-precincts.geojson` and missing detail tiles inside the bounds (the coordinator's note: production answers 200 HTML; E is fixing serve.mjs). Loader left unchanged as instructed. The error-log assertions must be re-run once serve.mjs answers like production; the layer assertions inside those tests were not reached.
- `tests/e2e/stations.e2e.ts` also still expects `Parliament` from the retired nine-station file (REQUEST 3, carried from Session 2).

## REQUESTs
1. `tests/e2e/detail.e2e.ts` (Agent E): after `setView`, wait before the first read — `await waitForRendered(page, { sourceLayer: "roads", kind })` in (c); `await expect.poll(detailSourceIds).not.toBeNull()` before `layersOfSource` in (d); use 12.51 / 14.51 (or a tolerance) for the threshold tests (e), (g). Reason: measured above.
2. `scripts/e2e/serve.mjs` (Agent E, in hand): answer missing `/data/*.geojson` and `/data/detail/**.pbf` with 200 `text/html` like the SPA fallback, so the console-error assertions in (a), (f), (h)–(j) and stations.e2e measure the app and not the server.
3. `tests/e2e/stations.e2e.ts` (Agent E): replace `KNOWN_STATIONS` / `Parliament` with a published-set station (e.g. Southern Cross at 144.9525, −37.8184 at zoom ≥ 15.5).

## Evidence (`docs/progress/evidence/B-DETAIL/`, 10 files, each under 400 KB)
`desktop-z12-network`, `desktop-z14-cbd`, `desktop-z15-footscray`, `desktop-z16-southern-cross`, and the four `phone-*` captures (390×844), PNG 1280×800 unless noted; `overlaps.json` (Session 3); `measurements.json` (Session 2, fixture). The two densest desktop captures (zoom 14, 16) were reduced to 4-bit colour depth in a canvas to stay under 400 KB; `desktop-z14-cbd` is additionally cropped to 1280×700 (the attribution strip removed).

## Next step
After REQUESTs 1–3 land, re-run the two gate files on this branch and fix any layer failure they then reach. Then the orchestrator merges.

## Prompt for the next session
Read docs/SPEC.md, orchestrator/CONTRACTS-DETAIL.md and docs/progress/B-DETAIL.md. Then merge integration/map-detail into agent/b-detail, re-run Agent E's gates as described under "Agent E's gates" (fixme removed in the working copy only), fix any failure that is in src/map/** or src/layers/**, re-measure overlaps with the method in docs/progress/evidence/B-DETAIL/overlaps.json, run `npm run lint`, `npm test`, `npm run build`, commit, update docs/progress/B-DETAIL.md.
      Tests  571 passed | 1 skipped (572)
