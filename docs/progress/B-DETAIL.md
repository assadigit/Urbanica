# Agent B — map detail everywhere (Round 3, Sessions 1–2)

AGENT B — BLOCKED (one item): the HTML overlay labels (street, station, landmark, shopping names) render no text in the browser, although the rendered layers return named features to `queryRenderedFeatures`. Everything else of the brief is done and green.

## Base, branch, worktree
- Base: `1a557fc` (contract commit) on branch `agent/b-detail`, worktree `worktrees/b-detail`. Commits: `94fabac` protocol, `ee68dfc` pbf typing, `a9b5ade` layers/data/labels/hook (+ one earlier layers commit), `5451dad` evidence. Not pushed, no PR.

## Files
Created: `src/map/protocol.ts`, `protocol.test.ts`, `pbf.d.ts`, `expressions.ts`, `globals.d.ts`, `src/layers/detail/{index.ts,labels.ts,labels.test.ts,Labels.tsx}`, `src/layers/transit/{index.ts,Loader.tsx}`, `docs/progress/evidence/B-DETAIL/*`.
Modified: `src/map/mapLib.ts`, `data.ts`, `data.test.ts`, `data.url.test.ts`, `style.ts`, `style.test.ts`, `sample.ts`, `MapCanvas.tsx`, `MapView.tsx`, `MapView.css`.
Deleted: `src/layers/streets/`, `src/layers/stations/` (with their tests); `sampleStreets`.

## What works (measured, Playwright Chromium, build served on 4182)
- **Protocol** (`protocol.ts`): worker→main-thread path proven in the installed source (cited by file:line in the module header): worker `makeRequest` misses its own registry (`util/ajax.ts:263`) → `sendAsync(getResource, targetMapId 'global-dispatcher')` (`ajax.ts:273`) → main `GlobalDispatcher` handler = main-thread `makeRequest` (`global_dispatcher.ts:263`) → `addProtocol` table. Unit tests (21): HTML 200, 404, other statuses, network failure, unreadable body → empty tile; tile passes byte-for-byte and decodes; only abort rejects; registered once on maplibre's real `config.REGISTERED_PROTOCOLS`. Decision: the body test (first byte `0x1a`, the MVT `layers` key; 13/13 fixture tiles) gates every answer, so HTML labelled as protobuf is dropped too (stricter than §9.2's wording, implies it). The Content-Type list is therefore not consulted.
- **Loading** (`data.ts`): `loadDetail()` fetches `detail.json`, validates bounds/zooms 14–15/known layers (10 malformed cases → null), exposes `detailTiles`. `transitDue(zoom, busRoutes, requested)` is the lazy rule; `loadTransitLines(mode)` validates. `data.url.test.ts` and `data.test.ts` show the opening view fetches no `/data/detail/*` tile and no `/data/transit/*` file.
- **Layers**: `src/layers/detail` (water, parks, waterway, road casings+fills per §7.2, dashed footpath, railway with white breaks, tram, station/tram/bus/taxi dots, landmark dot, shopping pins (disc+rim+white core, no image asset), fruit-veg and supermarket dots), `src/layers/transit` (metro solid, V/Line dashed — dash arrays cannot be data-driven, tram, bus only while `busRoutes`). Source `{type:"vector", tiles:["urbanica-tiles://detail/{z}/{x}/{y}.pbf"], minzoom:14, maxzoom:15, bounds}`. Order in `style.ts` per the brief; orphan-source regression test over 256 dataset combinations × switch on/off.
- **Browser measurements** (`evidence/B-DETAIL/measurements.json`): opening view (zoom 8.34): zero tile and zero transit requests in all 7 runs. Zoom 12: 0 tiles, only `train-lines.geojson`. Zoom 14: tiles fetched, 127 street / 56 arterial / 18 freeway / 41 railway / 13 tram-track features, 1 station dot, train+tram lines loaded, no bus. Zoom 15 Footscray (desktop): 5 tram stops, 32 bus stops, pins incl. "Footscray Market", bus file loaded; phone (switch off): no bus file. Zoom 16 Southern Cross: 3 taxi ranks, 3 supermarket dots. No page errors and no app console errors (see risk 1).
- **Hook**: `window.__urbanicaMap` set once loaded (declared in `globals.d.ts`); used for every measurement above.

## Gates (verbatim)
`npm test` → `Test Files 47 passed (47)`, `Tests 511 passed | 1 skipped (512)`. `npm run lint` → `Checked 167 files … No fixes applied` (0 errors, 0 warnings after fixes). `npm run build` → `✓ built in 861ms`, exit 0. Server `pkill -f "serve.mjs --port 4182"` run.

## Blocker — labels
`src/layers/detail/Labels.tsx` (street names via `toStreetCandidates`; `PointLabels` for stations/landmarks/shopping with `pointSlots`+`placeGreedy` against the registry owners `stations`, `landmarks`, `shopping`, `streets`) compiles and is unit-tested (`labels.test.ts`: ranking freeway<arterial<street, lanes/footpaths and supermarkets never named), but in the browser the containers have 0 children at zoom 16 while `window.__urbanicaMap.queryRenderedFeatures({layers:["detail-station-dot"],filter:["has","name"]})` returns "Southern Cross" (Point). So `recompute()` in the components never fills its list. Not root-caused; the pure logic is proven, the component wiring is not. Next session starts here (suspect: the `useMap()` MapRef `queryRenderedFeatures`/`getLayer` calls inside the throttled `update`, or `useOverlayUpdate` not firing after `jumpTo`).

## Screenshots
`docs/progress/evidence/B-DETAIL/`: desktop 1280×800 `desktop-z14-cbd`, `desktop-z15-footscray`, `desktop-z12-train-lines`; phone 390×844 `phone-z14-cbd`, `phone-z15-footscray`, `phone-z16-southern-cross`; plus `measurements.json`. Each under 400 KB (the 437 KB desktop z16 capture was dropped for the limit; the phone z16 capture carries the taxi-rank view). The screenshots show layers only: no names are on them (blocker above).

## REQUESTs
1. `tests/e2e/stations.e2e.ts` (Agent E): it reads `src/layers/stations/Labels.tsx` (deleted) and `KNOWN_STATIONS` from the retired `stations.geojson`. Proposed: keep the `.station-label` selector (unchanged), replace the nine names with the fixture's stations (Southern Cross, Flagstaff, Melbourne Central, Flinders Street…), and fly to Southern Cross `[144.9525, −37.8184]` at zoom ≥ 15.5. Apply only after the label blocker is fixed.
2. `scripts/e2e/serve.mjs` (orchestrator): with the 13-tile fixture, every zoom-14/15 view requests neighbouring tiles inside `detail.json.bounds` that were never written; serve.mjs answers 404 and Chromium logs `Failed to load resource: 404` (8 lines at the z14 view = 8 missing tiles). These are network-layer logs, not app errors (the handler resolved each to an empty tile). Cloudflare answers 200 HTML, so production has no such line. Proposed: E's "any console error" gate ignores messages matching `Failed to load resource` for `/data/detail/`, or serve.mjs answers missing `.pbf` with 200 `text/html` like the fallback. Do not weaken the gate for other messages.
3. `src/core/contracts.ts`: `DATA.streets` and `DATA.stations` are now unreferenced by the map; remove them in the orchestrator's cleanup.

## Decisions and risks
- Pins are two circle layers (coloured disc + white rim + white core), not icon images (no asset pipeline).
- Label colours for landmarks/shopping are CSS literals in `MapView.css` (navy `#1f3a5f`, `#3b4250`), not mirrored in `theme.ts`; add tokens when C's legend needs them.
- The compact attribution (`MapView.tsx` `credits.live`) now names OpenStreetMap contributors for map detail/stops/shopping and the Department of Transport and Planning for GTFS lines (§11).
- Opening-view requests before/after: before also fetched `/data/streets/metadata.json` and `/data/stations.geojson`; after fetches `/data/detail.json` instead. No tile or transit file is fetched at the opening — the "byte-for-byte" claim holds for everything except that mandated substitution.

## Next step
Fix the label passes in `src/layers/detail/Labels.tsx` (see Blocker), re-run `node /tmp/bdetail-probe/labels.mjs`-style measurement (0 point-label overlaps, ≤2 street overlaps), capture names on the evidence screenshots, then hand the layer ids (`detail-*`, `transit-*`, listed in `detailLayerIds`/`transitLayerIds`) to Agent E for `tests/e2e/detail.e2e.ts`.

## Prompt for the next session
Read docs/SPEC.md, orchestrator/CONTRACTS-DETAIL.md and docs/progress/B-DETAIL.md. Then fix the blocker in docs/progress/B-DETAIL.md: the HTML label passes in src/layers/detail/Labels.tsx render no names although `window.__urbanicaMap.queryRenderedFeatures` returns the named features. Reproduce with the build on port 4182 at zoom 16 over Southern Cross, find why `recompute()` leaves the list empty, fix it, verify zero overlaps between point labels and other overlay labels and at most two street-name overlaps per screen at 1280×800 and 390×844, refresh the evidence under docs/progress/evidence/B-DETAIL/, run `npm run lint`, `npm test`, `npm run build`, commit on `agent/b-detail`, and update docs/progress/B-DETAIL.md.
