# Agent B — Map layers (map-detail round)

Progress file for the map-detail round (spec `docs/map-detail-round/map-detail-pack/spec-map-detail.md`, contracts `orchestrator/CONTRACTS-DETAIL.md`). Sessions are logged newest first.

---

## Session 2 — taxi ranks, shopping pins, native labels, overlay wiring, calibration (30 December 2026)

**AGENT B — DONE.**

### 1. Status

Session 2 delivered and verified: taxi ranks (dot + name), shopping pins (class dots, sprite logos, names), native station/tram-stop/road/landmark labels with the browser's fonts (no glyphs URL), the overlay-group toggles wired to layer visibility, the DOM street and station labels retired, and calibration screenshots at 1280×800 and 390×844 across the zoom ladder. One scope note: this session ran against the *fixture* data (the production tile set is Agent A's PR #70, unmerged when this branch started), so the calibration covers the CBD + Footscray fixture area rather than the six test places — the six-place capture belongs to the round's Session 3/4 QA over the merged integration branch.

### 2. Base commit, branch, worktree

- Base: `b46c6d3` (Session 0 tip); the branch now carries a merge of the pushed Session 1 (`5c9bb2a`) plus this session's work.
- Branch `agent/b-map-layers`; worktree `worktrees/b-map-layers`.
- Commits: `8fcaca1` (Session 1, superseded by the merge) · `5a71490` (merge: Session 1 layout + Session 2 layers) · `967224f`/`de09c4c` (cleanup).

### 3. Files created / modified (Agent B paths only)

Created: `src/layers/shopping/index.ts` (+ test) — the §2 classes, the sprite key rule, the class-dot/logo/label layers; `src/map/ShoppingLoader.tsx` — the lazy shopping load; evidence `docs/progress/evidence/B-MAP-LAYERS/s2-*` (7 files, each < 400 KB).
Modified: `src/layers/detail/index.ts` (+ test) — the native label layers (road names, station, tram-stop, taxi, landmarks), `LABEL_FONT`/`LABEL_FONT_BOLD`; `src/map/style.ts` (+ test) — the §4 order extended with names/stops/taxi/landmarks/shopping and the sprite declaration; `src/map/data.ts` (+ test) — `ShoppingData`, `loadShoppingSprite` (the probe), `loadShopping` (fail-closed); `src/map/MapCanvas.tsx` — ShoppingLoader mount, the DOM street/station labels unmounted; `src/map/MapView.tsx` — the shopping state flows into the style rebuild.

### 4. Summary and decisions

- **Native labels, browser fonts**: every name is a MapLibre symbol layer with `text-font` as the project stack; the style has no `glyphs` URL, so maplibre-gl 6.23.1 rasterizes locally (glyph_manager: no URL ⇒ TinySDF for every glyph). Verified in the browser — street names along roads, bold station labels, tram-stop names and landmark names all render (evidence below). The bold station stack leads with "Inter bold" because the local rasterizer sniffs the weight from the first family name.
- **Station labels' network-view half (§2 "from zoom 12 when min_zoom ≤ 13")**: the tile source only serves zooms 14–15, so the tile-backed label cannot appear at zoom 12. The layer's `text-opacity` step implements the rule for the data it has; the zoom-12 half needs a station data source on the train network view — REQUEST B-4 below.
- **Shopping classes (§2)**: owner-named (Costco, Panda Mart, the pinned markets) dot 14.6/label 15.0; markets the same; fruit-and-vegetable and discount chains 15.0/15.6; supermarkets and op shops 15.6/15.6 — one dot layer with a stepped opacity per class, one logo symbol layer for chains whose key exists in the sprite, one label layer with the same steps. The sprite is *probed* (`/sprites/shopping.json`) before the index loads: a missing sprite keeps the style sprite-less (no 404 error event) and every chain falls back to the class dot.
- **The lazy loads**: transit (Session 1) and shopping each have their own loader child mounted inside the map (useMap, a stable listener). Shopping fires within half a zoom of 14.6 while its group is on; each source loads at most once per page.
- **Overlay visibility** stays Session 1's design: the flags are baked into the rebuilt style (the contract's §9 wording as amended by the orchestrator's `4d05725`). Agent C's control (PR #69) writes the same flags — once both merge, the loop closes. The toggle behaviour could not be exercised in this worktree (C's `LayerControl` is not merged here); it is unit-tested through `overlayGroups` and awaits the integration merge for the in-browser pass.
- **DOM street and station labels retired**: `StreetLabels`/`StationLabels` no longer mount in MapCanvas; `stations.geojson` still loads through phase 3 (Agent A removes the file in its follow-up, and the loader is already null-tolerant).
- **Calibration (fixture area)**: the zoom ladder was driven with the app's own controls — search + zoom buttons. Because MapLibre's camera zoom is not exposed to the page, the ladder is evidenced by the tile zooms actually fetched (z14 → z15 tiles as the camera climbs; z16 is the overzoom of the z15 set — the source's `maxzoom: 15`, unit-tested) and by the screenshots at both viewports.

### 5. Commands run and results

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 220 files, 0 errors |
| `npm test` | exit 0 — **59 files, 821 passed, 2 skipped** (Session 1: 802; net +19: the native-label, taxi, landmark, shopping and loader tests) |
| `npm run build` | exit 0 — `tsc --noEmit && vite build` green |
| `GITHUB_BASE_REF=integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 — no out-of-lane path touched |
| Browser probe (`s2-calibration-probe.mjs`, evidence) | the fixture mounted under `dist/data`; **zero JS console errors** across the ladder (the only 4xx are the fixture-absent tiles outside the 24-tile set and `central-precincts.geojson`, both handled by the fail-closed loaders); the shopping index and sprite both fetch at the ladder's z15 step; the network view draws train lines at the locality band; pixel cluster counts at the deep zoom: tram-stop dots **21** over Footscray, station dots **808 px** over the CBD, a taxi-rank dot present after panning onto one of the fixture's two CBD ranks, shopping-class purple present |

### 6. Evidence (docs/progress/evidence/B-MAP-LAYERS/)

- `s2-desktop-network-z11.png` / `s2-phone-network-z11.png` — the network view in the locality band: train lines drawn (vision check: "colored lines … forming a rail network view"), no tram lines yet, no station labels (they wait for a data source, REQUEST B-4)
- `s2-desktop-footscray-z15.png` / `s2-phone-footscray-z15.png` — the detail band over Footscray: roads, rail, tram track, parks
- `s2-desktop-footscray-z16.png` / `s2-phone-footscray-z16.png` — the z16 overzoom: dense street grid with road names along the lines, a bold station label ("Middle Footscray"), tram-stop dots
- `s2-desktop-cbd-taxi-z15.png` — panned onto a CBD taxi rank: the yellow dot with its dark outline
- `s2-calibration-probe.mjs` — the probe (reproducible; serves the same flow the report describes)

### 7. REQUESTs

1. **(C — already answered as C-1.)** The theme's §7 colours are the tokens to mirror as CSS variables; C's `--u-detail-*` set matches. The one value to reconcile: the small-park green — Session 1 used `theme.detailPark #d5e9cb`, C's starting value `--u-detail-park-small #d9edcf`; mine calibrated no screenshot reason to move it, so **final: `#d9edcf`** — B will align `theme.detailPark` to it at the integration merge (a one-line change inside B's paths).
2. **REQUEST B-4 (orchestrator).** Contract §2's "station labels … from zoom 12.0 as a label on the network view when `min_zoom` ≤ 13" cannot be met from the tile set alone (it serves zooms 14–15). Options: (a) Agent A writes a `stations.geojson` of the ≤ 13 stations into `public/data/transit/` (a ~20-point file, cut from the GTFS or the tiles) and B adds a `transit-station-network-label` layer on it from zoom 12; or (b) the rule is dropped for this round. I propose (a) — it is a small, well-bounded data addition.
3. **REQUEST B-5 (orchestrator, §4 list).** Two layer ids need blessing as additions to §4's id list: `detail-taxi-label` (the taxi-rank name, §2 "15.6 when a name exists") and `detail-shopping-logo` (the brand-logo symbol layer §9 itself requires). Pure additions; both already sit in the correct overlay groups (`taxi`, `shopping`).
4. **(E.)** The station e2e (`tests/e2e/stations.e2e.ts`) reads the DOM `.station-label` elements that this session retired. E's lane owns the file; B's evidence and unit tests cover the native label, and E should re-point the gate at the GL layer (e.g. a screenshot pixel check or the fixture's known station positions) — or run it against the tile-backed layer ids `transit-station-label` / `detail-stop-station`.

### 8. Risks and follow-ups

- The six-place, six-zoom calibration of the round's acceptance list (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen) needs Agent A's published tile set (PR #70) merged — the fixture only carries the CBD and Footscray. The zoom ladder itself is verified here.
- The label overlap measurement (§7's Labels gate) needs the same full set; MapLibre's own collision handles native-vs-native, and the HTML overlays (suburb/council/water names) are the only cross-system overlaps left to measure.
- `transit-station-label` at zoom 12 currently draws only when tiles exist (≥ 14) — harmless in production (the rule it implements is for zoom 12–13 station data that does not exist yet) but worth revisiting with REQUEST B-4's answer.

### 9. Next step (Session 3 / the round's merge session)

Merge `origin/integration/map-detail` (Agent A's data and the orchestrator's REQUEST answers) into this branch; align `theme.detailPark` to `#d9edcf` (REQUEST 1); re-run the calibration against the published set — the six places at zoom 11, 12.5, 14, 15, 16, both viewports — and file the six-place screenshots; re-check the overlay toggles in the browser once Agent C's control merges; then hand the lane to the orchestrator's merge order (A → B → C → E).

### Ready-to-paste prompt for the next session

> You are Agent B (map layers) for Round 3 "map detail" of github.com/assadigit/Urbanica, Session 3 (the round's merge/tune session). First read `docs/map-detail-round/map-detail-pack/agents/AGENT-B-MAP-LAYERS.md` and `docs/progress/B-MAP-LAYERS.md` (Sessions 1–2 are reported there, including the REQUESTs: the small-park green alignment to `#d9edcf`, the network-view station-label data source, and the two layer-id additions). Work in `worktrees/b-map-layers` on `agent/b-map-layers`; merge `origin/integration/map-detail` (never rebase, never force-push, never run npm install). Your work: (1) merge and re-run the gates (lint, test, build) on the combined tree; (2) calibrate against Agent A's published tile set — screenshots at 1280×800 and 390×844 at zoom 11, 12.5, 14, 15, 16 for the six test places (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen), filing them under `docs/progress/evidence/B-MAP-LAYERS/` (≤10 files, <400 KB each) and reporting the final threshold values (any that moved); (3) check the overlay toggles in the browser if Agent C's layer control has merged (unit-level the groups are already wired); (4) measure label overlaps between the native labels and the HTML overlay labels per the round's Labels gate. Change only Agent B paths (`src/map/**`, `src/layers/**`, the progress file, its evidence). Open the pull request against `integration/map-detail` with the GitHub API (the `gh` CLI is not installed; the token is in the chat — never print or commit it). End with the AGENT-RULES §6 session report in this file and as your final message, and print the next session's prompt — or say "Agent B is finished" if the lane has nothing left.

## Session 1 — foundations: protocol handler, detail source, road hierarchy, transit, stop dots (30 December 2026)

**AGENT B — DONE.**

### 1. Status

All Session 1 work delivered and verified: the `urbanica-tiles` protocol handler, the `detail` source, the road hierarchy (freeway / arterial / street / lane / footpath / railway / tram track), water and small parks, the three transit line sources with lazy loading and overlay flags, and the stop dots — tested against `tests/fixtures/detail-tiles/` in unit tests and in the browser.

### 2. Base commit, branch, worktree

- Base: `b46c6d3` (Session 0 tip on `integration/map-detail`, includes main `0c76a5c`)
- Branch: `agent/b-map-layers`; worktree `worktrees/b-map-layers`
- Commits: `map: urbanica-tiles protocol handler` · `map: detail tile source, road hierarchy, parks and water` · `map: transit line layers with lazy loading and overlay wiring` · `docs(progress): map-detail Session 1` (SHAs in the PR)

### 3. Files created / modified (all Agent-B paths per OWNERSHIP-MANIFEST-DETAIL)

Created:
- `src/map/tileProtocol.ts` (+ `tileProtocol.test.ts`, `tileProtocol.url.test.ts`) — the protocol
- `src/layers/detail/index.ts` (+ `index.test.ts`) — detail source spec + park/water/road layers
- `src/layers/transit/index.ts` (+ `index.test.ts`) — the three line layers + V/Line twin
- `src/map/TransitLoader.tsx` — lazy loading by zoom + overlay flag
- `src/map/overlayGroups.ts` — contract §9 group → layer-ids map + visibility baking
- `docs/progress/evidence/B-MAP-LAYERS/session1-*` (4 files, all < 410 KB)

Modified:
- `src/map/data.ts` (+ test) — `DetailTiles`, `TransitData`, `loadDetailTiles` (Zod `detailTilesMeta` + degenerate-bounds check), `loadTransitTrain/Tram/Bus` (fail-closed validators); the old streets pipeline deleted
- `src/map/style.ts` (+ test) — new sources/layers in the contract §4 order; overlay visibility baked into `layout.visibility`; `layerOrder` model extended
- `src/map/mapLib.ts` — protocol registered once per page at module scope
- `src/map/MapCanvas.tsx`, `src/map/MapView.tsx` — transit state + `TransitLoader`, `detailTiles` wiring, GTFS credit clause
- `src/map/theme.ts` — 14 map-detail tokens (contract §7 values)
- `src/map/sample.ts` — `sampleStreets` deleted (no stand-in for the detail set)
- `src/layers/streets/index.ts` (+ test), `src/layers/stations/index.ts` (+ test) — GL layers/sources deleted (replaced by the detail layers); the DOM-label helpers stay until Session 2
- Deleted: `src/map/data.url.test.ts` (superseded by `tileProtocol.url.test.ts`)

### 4. Summary and decisions

- **Protocol**: `urbanica-tiles://{z}/{x}/{y}` → `/data/detail/{z}/{x}/{y}.pbf`; any non-2xx, any `text/html` content type, any fetch rejection and any malformed URL become a zero-byte tile. Registered once at `src/map/mapLib.ts` module scope (before any Map exists).
- **Draw order** exactly per contract §4: detail-park/detail-water under the Vicmap scenery (Vicmap polygons stay authoritative; the tiles add small features), roads where streets-casing/streets-line were, transit above roads below the perimeter, stops above the perimeter below the selected outline.
- **Widths**: the contract §7 ranges are the zoom-14→16 ramp endpoints (freeway casing 5→9, arterial 3→6, street 2→4, lane 1→1.5); the line is white inside each casing. Unit tests prove freeway > street > lane at z15/15.5/16 (the e2e gate, proven on the expressions).
- **Tram-track dash**: `#c47a5a` 1.5 px, `line-dasharray [2, 2]` — the gaps reveal the white street line beneath ("with a white dash"); the exact pattern is a calibration value for Session 2.
- **Overlay visibility** is baked into `buildStyle` from the store flags rather than applied with `setLayoutProperty`: react-map-gl rebuilds the style on every data phase through a diffed `setStyle`, which would silently revert imperative changes made between rebuilds. Same user-visible behaviour, one source of truth (see REQUEST 2).
- **Stations**: the old `stations-dot` layer and `stations` source are deleted; station dots now come from the tiles (`detail-stop-station`, 14.6). `stations.geojson` still loads for the DOM station names until Session 2's native labels (per the round plan), so Agent E's `stations.e2e.ts` keeps passing.
- **Transit lazy loading**: `TransitLoader` watches camera zoom + the `transit`/`bus` overlay flags; train from 11, tram from 12.5, bus from 14.5, each at most once per page. Opening view loads no line files.
- **Credits**: the attribution line now names the Department of Transport and Planning GTFS (CC BY 4.0) alongside OSM — Agent C's Credits panel should mirror it (REQUEST 3).

### 5. Commands run and results

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 216 files checked, 0 errors (2 pre-existing-style items fixed) |
| `npm test` | exit 0 — **58 files, 802 passed, 2 skipped** (Session 0 baseline: 724 passed; net +78) |
| `npm run build` | exit 0 — `tsc --noEmit && vite build` green |
| `GITHUB_BASE_REF=integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 — no out-of-lane path touched |
| `node scripts/e2e/serve.mjs --port 4174` + Playwright probe (`session1-probe.mjs`, evidence) | app served with the fixture mounted under `dist/data`; opening band `overview`, after search + zoom-in band `detail`; **zero JS console errors**; pixel analysis of the z15 CBD screenshot: street casings (621 px), lane colour (595), arterial casing (50), railway (29), station dots (3640 px) all present; the dominant screen colour `#d2dcef` is the selected-suburb tint (correct app behaviour) |

Fixture browser-check notes: the probe drove the app through its public UI only (search box + zoom buttons + a real drag). The 14 network-level "404" console lines come from tiles absent from the 24-tile fixture — `scripts/e2e/serve.mjs` answers unknown `.pbf` paths with a raw 404 where Cloudflare's SPA fallback answers `200 text/html`; both shapes are covered by the protocol handler (unit-tested) and produce the empty tile. On production there is no 404 at all. Screenshots `03`/`04` are byte-identical — the z16 overzoom frame did not repaint within the 2.2 s wait (software GL in the sandbox); the overzoom itself is exercised by the source's `maxzoom: 15` (unit-tested) and will be verified properly in Session 2's calibration.

### 6. Evidence

- `docs/progress/evidence/B-MAP-LAYERS/session1-opening-1280x800.png` — the opening view (unchanged, no tiles)
- `docs/progress/evidence/B-MAP-LAYERS/session1-cbd-z15-1280x800.png` — z15 CBD: roads, station dots, selected-suburb tint
- `docs/progress/evidence/B-MAP-LAYERS/session1-drag-over-missing-tiles-1280x800.png` — after a drag across absent tiles: no errors, no artefacts
- `docs/progress/evidence/B-MAP-LAYERS/session1-probe.mjs` — the probe itself (reproducible)

### 7. REQUESTs

1. **`orchestrator/CONTRACTS-DETAIL.md` §4 layer-id list + §9 transit group — add `transit-train-line-vline`.** `line-dasharray` cannot read feature properties (maplibre style-spec: "arrays cannot be read from or derived from feature properties"), so the V/Line dashed 4/3 rule needs its own layer beside `transit-train-line` (filter `operator ≠ "V/Line"` / `= "V/Line"`). Pure addition — no contract id moves; the layer already sits in the `transit` overlay group in `src/map/overlayGroups.ts`. Proposed text: insert `transit-train-line-vline` after `transit-train-line` in the §4 id list and in the §9 `transit` group's Layers column.
2. **`orchestrator/CONTRACTS-DETAIL.md` §9 wording** — the contract says Agent B applies the flags "with `setLayoutProperty`". I bake them into the rebuilt style instead (see §4 above): a diffed `setStyle` between toggles would revert imperative changes. Propose: "Agent B applies them to the group's layers' MapLibre `visibility` (baked into the rebuilt style, which the diffed `setStyle` applies atomically)".
3. **Agent C** — the map attribution line now carries "Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning (CC BY 4.0)" (`src/map/MapView.tsx` `credits.live`); the Credits panel and the new legend copy should match it. Also: the 14 new colour tokens in `src/map/theme.ts` (`detailFreewayCasing` … `transitTrainCasing`) are the contract §7 values to promote to CSS variables — happy to supply the `--u-*` list.
4. **Orchestrator (minor)** — consider a `.refine` on `detailTilesMeta`'s `bounds` (west < east, south < north); `loadDetailTiles` currently checks it on B's side.
5. **Agent E** — `tests/e2e/detail.e2e.ts` can rely on: layer ids as in `src/map/overlayGroups.ts` (`OVERLAY_LAYERS`), source ids `detail`/`transit-train`/`transit-tram`/`transit-bus`, minzooms 11/12.5/14.5 (transit), 14 (roads/surface), 14.6/15/16 (station/tram/bus stops). `tests/e2e/stations.e2e.ts` still passes unchanged (DOM names kept); it must be retired with Session 2's native labels. The fixture-served 404-vs-SPA difference (see §5) is worth encoding in the e2e server.

### 8. Risks and follow-ups

- Screenshot `04-cbd-z16` did not repaint in the sandbox's software GL within 2.2 s — Session 2's calibration (screenshots at 11/12.5/14/15/16, both viewports) will cover z16 properly.
- Tram-track dash pattern `[2, 2]` and the 3.5 px train casing are first values; calibrate in Session 2.
- `transit-train-line-vline` is a stand-in pending REQUEST 1; if the orchestrator prefers a different id, it is a one-line rename.
- The transit line files load at most once per page (a transient network failure keeps that network's layers off for the session, like every other dataset); acceptable per the fail-closed rule, noted for completeness.

### 9. Next step (Session 2)

Once this PR merges (and regardless of lane A/C/E, which touch no B paths): taxi ranks (`detail-taxi`, 15.6), shopping pins + names from `shopping.json` with the sprite, the native label layers (road names `symbol-placement: line`, station/tram-stop/landmark labels, the network-view station labels from zoom 12) with `text-font` as the project stack fallback list and NO `glyphs` URL, removal of the DOM street and station label components (and their data files' usage), and calibration screenshots at 1280×800 and 390×844 at zoom 11, 12.5, 14, 15 and 16 for the six test places.

### Ready-to-paste prompt for Session 2

> You are Agent B (map layers) for Round 3 "map detail" of github.com/assadigit/Urbanica, Session 2. First read `docs/map-detail-round/map-detail-pack/agents/AGENT-B-MAP-LAYERS.md` (your brief) and `docs/progress/B-MAP-LAYERS.md` (Session 1 report — it lists the decisions, REQUESTs and the stand-in `transit-train-line-vline` layer). Work in worktrees/b-map-layers on agent/b-map-layers, merging the integration branch if Session 1 has landed; change only Agent B paths; never run npm install; open your PR against integration/map-detail with the GitHub API (gh is not installed). Session 2 work: taxi ranks; shopping pins and names from shopping.json (chains with sprite logos, independents with class dots, the whole group behind the shopping overlay); native labels — road names along lines (arterials 15.0, streets 15.6), station labels (15.0, plus the network view from zoom 12 for stations with min_zoom ≤ 13), tram-stop names 15.6, landmark dots and labels by class — using the browser's fonts (text-font fallback list, no glyphs URL); delete the DOM street and station label components (src/layers/streets/Labels.tsx, src/layers/stations/Labels.tsx) and stop loading stations.geojson; then calibrate with screenshots at 1280×800 and 390×844 at zoom 11, 12.5, 14, 15 and 16 for the six test places (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen), served from the fixture like Session 1 (see the evidence probe). Test against tests/fixtures/detail-tiles/ (never edit it). End with the AGENT-RULES §6 session report, update this progress file, and print the next session's prompt (or "Agent B is finished").
