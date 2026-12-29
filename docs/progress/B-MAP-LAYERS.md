# Agent B — Map layers (map-detail round)

Progress file for the map-detail round (spec `docs/map-detail-round/map-detail-pack/spec-map-detail.md`, contracts `orchestrator/CONTRACTS-DETAIL.md`). Sessions are logged newest first.

---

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
