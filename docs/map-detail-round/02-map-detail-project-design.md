# Urbanica Round 3 — Map detail everywhere: project design

Multi-session, multi-agent project plan for showing, from zoom 14, streets of every kind, the train, tram and bus network with its stops, taxi ranks, landmarks, affordable shopping chains and parks across metropolitan Melbourne. Companion to `01-feasibility-study.md` (which shows the plan fits the Cloudflare Workers free plan). Written in the repository's round format (`docs/PLAN.md`, `docs/PHASING-AND-SESSIONS.md`, `orchestrator/`). A ready-to-use pack of briefs, contracts and starter prompts is in `map-detail-pack/`.

**Revision 2 (29 December 2026):** adds public transport lines and stops, taxi ranks, affordable shopping, a visible road hierarchy and small parks, as requested after the first draft. **Revision 3 (same day):** the shopping layer widens to all affordable supermarkets, fruit and vegetable shops, markets, discount stores, op shops and chemists (1,886 places); the researched list is `03-affordable-shopping-melbourne.md`.

## 1. Goal and scope

**Goal.** From zoom 14, anywhere in the 31 metropolitan councils, the map shows freeways, arterial roads, streets, lanes and alleys, footpaths, railway lines and tram tracks — each kind drawn differently — plus every railway station, tram stop and bus stop, taxi ranks, rivers, small parks, landmarks (museums, stadiums, galleries, attractions, arts centres, monuments, markets, universities, hospitals, libraries, zoos) and affordable shopping: supermarkets, fruit and vegetable shops, markets, discount stores such as Kmart, op shops and discount chemists. Train and tram lines form a network view from the mid zooms. Everything is calm, legible on a phone, and served entirely from Urbanica's own static files on the free plan.

**In scope**

- A repeatable build step that turns an OpenStreetMap-derived extract into zoom 14–15 tiles: roads with their sub-kind, points of interest (landmarks, all transit stops, taxi ranks, shops), water, small green spaces.
- A second build step that turns Victoria's official public-transport data (GTFS) into three small line files: train lines, tram lines, bus routes.
- A generated index of affordable shopping (supermarkets, fruit and vegetable shops, markets, discount stores, op shops, chemists), with the owner's chains and the markets the data misses pinned.
- New map layers as **interactive overlays** — each group a tick-untick row in the legend with its icon — plus native labels, credits and specification updates.

**Out of scope (later rounds)**

- Timetables, departures, journey planning, building footprints, landmark search, suburb pages listing landmarks or shops, zoom 17, dark mode.

## 2. Architecture

```text
BUILD TIME — two commands, run by Agent A, refreshed about quarterly          RUN TIME — plain static files, no Worker script

OpenStreetMap data                                                              public/data/detail/{z}/{x}/{y}.pbf  12,446 files, 42.7 MB
  Protomaps daily build ─► pmtiles extract (metro polygon, z12–15)              public/data/detail.json             bounds, zooms, counts, build date, sources
  alternative: planetiler on the BBBike Melbourne extract                      public/data/transit/train-lines.geojson   ≈ 0.09 MB
                                         │                                      public/data/transit/tram-lines.geojson    ≈ 0.04 MB
              scripts/data/build-detail-tiles.mjs                             public/data/transit/bus-lines.geojson     ≈ 0.91 MB
              keep roads (+kind_detail), pois (landmarks, stops, taxi,          public/data/transit/transit.json        GTFS release date, counts
              shops), water, landuse (small parks) → curate → write            public/data/shopping.json               matched chain branches
                                                        │
GTFS Schedule (Department of Transport and Planning, CC BY 4.0) ─► scripts/data/build-transit.mjs
              de-duplicate route shapes per route → simplify → one feature per line

                                                        ▼   Cloudflare static assets: free, unlimited requests
BROWSER (MapLibre GL JS 6.23.1, react-map-gl)

  source "detail" (tiles, minzoom 14, maxzoom 15, bounds from detail.json) through protocol "urbanica-tiles"
      layers: detail-park · detail-water · detail-highway-casing · detail-highway · detail-major-casing · detail-major
              · detail-minor-casing · detail-minor · detail-lane · detail-path · detail-rail · detail-tram-track
              · detail-road-name-major · detail-road-name-minor · detail-stop-bus · detail-stop-tram · detail-taxi
              · detail-landmark-dot · detail-landmark-label · detail-stop-tram-label · detail-shopping-dot · detail-shopping-label
  sources "transit-train", "transit-tram", "transit-bus" (GeoJSON line files, loaded lazily: train from zoom 11,
      tram from zoom 12.5, bus from zoom 14.5 and only while the public-transport overlay and its bus sub-toggle are on)
      layers: transit-train-casing · transit-train-line · transit-tram-line · transit-bus-line · transit-station-label
  zoom 16: overzoom of the zoom-15 tiles (no zoom-16 files); bus-stop dots appear here
  existing HTML labels: suburb, council and water names stay; station and tram names become native labels
  overlay control: every group is a tick-untick row in the legend (Streets & roads · Public transport
      [with a bus sub-toggle] · Affordable shopping · Landmarks · Parks · Taxi ranks); the toggle sets the
      group's layers' visibility and is remembered per device (localStorage). The base map never changes.
  shopping pins: chains draw with their own brand logos from a self-hosted sprite; independents use class dots
```

Why this shape (measured, see the feasibility study): plain tile files are the only packaging that fits the free plan without a Worker script (static assets never serve byte ranges, so PMTiles archives cannot be used); the widened tile set is 12,446 files and 42.7 MB; GTFS route shapes shrink to about 1 MB once de-duplicated; MapLibre 6.23.1 renders text without a glyph server.

## 3. Shared contracts (committed by the orchestrator before any lane starts)

Lanes may not edit these; a change is a `REQUEST:` in the lane's progress file.

### 3.1 Tile set `public/data/detail/`

| Item | Value |
|---|---|
| Path | `public/data/detail/{z}/{x}/{y}.pbf`, Web-Mercator (XYZ), one file per tile that has content |
| Zooms | 14 and 15 only |
| Bounds | `[144.444, -38.5, 146.193, -37.402]` (the bounding box of `metro-boundary.geojson`; also the `bounds` of the map source) |
| Format | Mapbox Vector Tile version 2, extent 4096, uncompressed |
| Layers | `roads`, `pois`, `water`, `landuse` |
| `roads` properties | `kind` (`highway`, `major_road`, `minor_road`, `path`, `rail`), `kind_detail` (for example `motorway`, `primary`, `residential`, `service`, `alley`, `footway`, `rail`, `tram`), optional `name`, `ref`, `min_zoom`, `is_bridge`, `is_tunnel` |
| `pois` properties | `name` (optional for bus stops and taxi ranks), `kind`, `min_zoom`. Kinds written: the landmark list (3.2), `station`, `tram_stop`, `bus_stop`, `taxi`, and the shop kinds `supermarket`, `department_store`, `variety_store`, `wholesale`, `second_hand` |
| `water` properties | `kind`, `name`, `min_zoom` |
| `landuse` properties | `kind` ∈ {`park`, `garden`, `playground`, `nature_reserve`, `zoo`}, optional `name`, `min_zoom` |
| Metadata | `public/data/detail.json`: `{ bounds, minzoom, maxzoom, layers, tiles, bytes, largestTileBytes, generated, source: { name, url, dataDate, licence }, buildScript }` |

### 3.2 Landmarks, stops and shops

| Class | Kinds | Dot from | Label from |
|---|---|---|---|
| Headliner landmark | `stadium`, `museum`, `arts_centre`, `casino`, `conference_centre`, `exhibition_centre`, `market`, `zoo`, `aquarium`; plus `attraction` and `station` with `min_zoom` ≤ 14 | 14.6 | 15.0 |
| Civic landmark | `gallery`, `theatre`, `monument`, `memorial`, `library`, `university`, `college`, `hospital`, `townhall`, `bus_station`, `ferry_terminal`, `aerodrome`, `winery`, `landmark`, `lighthouse`, `botanical_garden` | 15.6 | 15.6 |
| Railway station | `station` | 14.6 | 15.0 (also from zoom 12 as a label on the train network view for stations with `min_zoom` ≤ 13) |
| Tram stop | `tram_stop` | 15.0 | 15.6 |
| Bus stop | `bus_stop` | 16.0 | never |
| Taxi rank | `taxi` | 15.6 | 15.6 when a name exists |
| Owner-named places | Costco and Panda Mart; the pinned markets (Footscray Market, Prahran Market, and any the owner adds) | 14.6 | 15.0 |
| Market | every marketplace in the data (40) | 14.6 | 15.0 |
| Fruit and vegetable shop | every greengrocer and farm shop (218) | 15.0 | 15.6 |
| Discount chain | Aldi, Kmart, Big W, Target, The Reject Shop, Daiso, Savers, Chemist Warehouse | 15.0 | 15.6 |
| Supermarket | Woolworths, Coles, IGA, Foodworks, independent and ethnic supermarkets | 15.6 | 15.6 |
| Op shop | every second-hand and charity shop (201) | 15.6 | 15.6 |

The build writes `public/data/shopping.json`: `{ generated, categories: [...], stores: [{ category, chain, name, kind, lng, lat, suburb }] }` — in the prototype, 1,886 places in 361 KB — matched by name and shop kind against the tile points of interest with the rules in `config/city.json` → `shopping`. The owner-named chains and the pinned markets are also listed as `pinned` entries with coordinates checked against the place's own website (URL and date recorded in `config/city.json`), because the data has gaps: OpenStreetMap records Footscray Market only as a fruit shop and does not record Prahran Market at all. The build fails if a pinned place is missing.

### 3.3 Transit line files `public/data/transit/`

| File | One feature per | Properties | Source |
|---|---|---|---|
| `train-lines.geojson` | train line | `id`, `name`, `colour` (PTV line colour), `operator` (`Metro` or `V/Line`) | GTFS metropolitan train routes without the rail-replacement bus routes (18 lines) and V/Line routes inside the metropolis |
| `tram-lines.geojson` | tram route | `id`, `name` (route number), `colour` | GTFS tram routes (24) |
| `bus-lines.geojson` | metropolitan bus route | `id`, `name`, `colour` | GTFS metropolitan bus routes (540) |
| `transit.json` | — | `{ generated, gtfsRelease, licence, counts: { train, tram, bus } }` | — |

Geometry is de-duplicated per route and simplified to about 10 metres; coordinates at five decimals. Target sizes: train ≤ 150 KB, tram ≤ 80 KB, bus ≤ 1.2 MB.

### 3.4 Identifiers and draw order

- Sources: `detail` (tiles, through protocol `urbanica-tiles` registered once in `src/map/mapLib.ts`; an HTML or non-2xx answer becomes an empty tile), `transit-train`, `transit-tram`, `transit-bus`, `shopping` (from `shopping.json`).
- Layer ids as in section 2. In `src/map/style.ts`: parks and water above the background and below the existing Vicmap parks; road layers where `streets-casing` and `streets-line` are today; transit line layers above the roads, below the metropolitan perimeter; stops, landmarks and shopping above the perimeter, below the selected outline.
- Native labels: road names, landmark names, station and tram-stop names, shopping names. HTML overlays keep suburb, council and water names.

### 3.5 Zoom thresholds (starting values; Agent B calibrates with screenshots)

| What | From zoom |
|---|---|
| Train lines and major station labels (network view) | 11.0 (labels 12.0) |
| Tram lines | 12.5 |
| Parks, water, roads, railways, tram tracks | 14.0 |
| Bus routes (only while the switch is on) | 14.5 |
| Headliner dots, station dots, owner-named shopping dots | 14.6 |
| Major road names, headliner labels, footpaths, tram-stop dots | 15.0 |
| Lanes and alleys (service roads) | 15.0 |
| Minor road names, civic landmarks, tram-stop names, taxi ranks, other shopping chains | 15.6 |
| Bus-stop dots | 16.0 |

### 3.6 Budgets (enforced by a CI test)

| Budget | Limit | Measured now |
|---|---|---|
| Files under `public/data/` | ≤ 15,000 | About 12,490 after the change |
| Bytes under `public/data/detail/` | ≤ 70 MB | 42.7 MB |
| Bytes under `public/data/transit/` | ≤ 3 MB | About 1 MB |
| `public/data/shopping.json` | ≤ 500 KB | 361 KB in the prototype (1,886 places) |
| Largest file under `public/data/` | ≤ 1 MB | 786 KB (`parks.geojson`) |
| Zooms under `public/data/detail/` | 14 and 15 only | — |

### 3.7 Colours and type

Reuse `theme.street`, `theme.streetCasing`, the water colour and the Vicmap park green (small parks one step lighter). New values, promoted to CSS variables by Agent C in this round:

| Token | Value |
|---|---|
| Freeway casing / line | `#d9d4c9` / `#ffffff`, 5–9 px |
| Arterial road casing / line | `#dedad2` / `#ffffff`, 3–6 px |
| Street casing / line | `#e3e1dc` / `#ffffff`, 2–4 px |
| Lane or alley | `#e8e6e2`, 1–1.5 px, no casing |
| Footpath | `#d8d6d2`, 1 px, dashed 2 / 1.5 |
| Railway | `#9a968f`, 1.5–2.5 px |
| Tram track | `#c47a5a` with a white dash, 1.5 px |
| Train line (network view) | the PTV line colour from GTFS, 2 px, with a white casing |
| Tram line | `#00754a`, 1.5 px |
| Bus route | `#e87722`, 1.25 px, 55 % opacity |
| Station | `#1d1d1f` dot 5 px with a white ring; label 12 px bold |
| Tram stop | `#00754a` dot 3 px; label 10.5 px |
| Bus stop | `#e87722` dot 2 px |
| Taxi rank | `#f2b705` dot 4 px with a dark outline |
| Shopping by class | Owner-named `#7a3ea1` dot 4 px, white ring; market `#c0392b` square 5 px; fruit and vegetable `#2e8b57` dot 3.5 px; discount chain `#8e44ad` dot 3 px; supermarket `#7f8c8d` dot 3 px; op shop `#16a085` dot 3 px; labels 11 px |
| Landmark dot / label | `#5b6b7a` 2.5 px / `#3f4247` 11–12 px, white halo |
| Road name | `#7a7a78` major / `#8b8b89` minor, 11 / 10 px, white halo, along the line |

`text-font` is the project font stack as a fallback list (`-apple-system`, `BlinkMacSystemFont`, `Inter`, `sans-serif`). The style has no `glyphs` URL and no `font-faces`.

### 3.8 Fixture

`tests/fixtures/detail-tiles/` (orchestrator-owned): 24 real tiles from the first build (the CBD at zoom 14 and 15, Footscray at zoom 15, a coastal tile with no content), `detail.json`, small cut-outs of the three transit line files (the lines crossing the fixture area) and `shopping.json`. About 400 KB. Agents B and E test against the fixture, never against the full set.

### 3.9 Overlay layer control (owner requirement, 29 December 2026)

The detail layers are overlays above the unchanged base map (suburbs, councils, perimeter, regional context, Vicmap parks, water). The legend becomes a layer control: one row per group, each with an icon and a tick-untick checkbox that sets every layer of the group's MapLibre `visibility`. The choice persists per device (`localStorage`, key `urbanica.overlays.v1`). Defaults: all on, except the bus sub-toggle (on for desktop, off for phones).

| Group id | Label | Icon | Layers | Default |
|---|---|---|---|---|
| `streets` | Streets & roads | road | the road hierarchy, lanes, footpaths, street names | on |
| `transit` | Public transport | train | train/tram/bus lines, rail, tram tracks, station, tram-stop and bus-stop dots and labels; contains the **bus sub-toggle** (lines and bus-stop dots) | on (bus: desktop on, phone off) |
| `shopping` | Affordable shopping | shopping bag | markets, fruit and vegetable shops, discount chains, supermarkets (brand logos), op shops, chemists | on |
| `landmarks` | Landmarks | star | landmark dots and labels | on |
| `parks` | Parks | tree | small parks | on |
| `taxi` | Taxi ranks | taxi | taxi dots and labels | on |

Store keys (orchestrator-owned, Session 0): `overlays: { streets, transit, bus, shopping, landmarks, parks, taxi }` in `src/core/store.ts`. Agent C's rows write the flags; Agent B applies them and lazy-loads the transit line files only when `transit` (and `bus` for the bus file) is on. Each row is a real labelled checkbox, 44 px, keyboard-operable, reduced-motion respected.

**Brand logos (owner decision).** Supermarket and chain branches are drawn with the chain's own logo, never a text label "affordable", and only while the `shopping` overlay is on. Logo files live in `assets/shopping-logos/<chainId>.svg|png`, used unaltered and only to identify the chain at its real locations (no endorsement implied); Agent A packs them into a self-hosted MapLibre sprite `public/sprites/shopping.{json,png}` (+`@2x`, ≤ 150 KB). Chains without a logo file fall back to the class dot.

## 4. Agents and ownership

The round uses the repository's pack lanes (branches `agent/<letter>-<role>`), enforced by `scripts/ci/lane-check.mjs`. The orchestrator adds the new paths to that script in Session 0.

| Lane | Branch | Owns | Delivers |
|---|---|---|---|
| Orchestrator (the owner's coordinator session, "A lead" in the SPEC) | `integration/map-detail` | `docs/SPEC.md`, `docs/PLAN.md` (this round), `orchestrator/**`, `src/core/**`, `scripts/ci/**`, `package.json`, `.github/**`, `tests/fixtures/**`, `README.md` | Specification amendments, the contract commit, the lane-check update, merges, deployment |
| Agent A — data ("B data" in the SPEC) | `agent/a-tiles` | `scripts/data/**`, `config/city.json`, `public/data/**`, `docs/progress/A-TILES.md` | The tile build, the transit build, the shopping index, metadata, removal of the old CBD tiles, data tests |
| Agent B — map layers ("C map") | `agent/b-map-layers` | `src/map/**`, `src/layers/**`, `docs/progress/B-MAP-LAYERS.md` | Sources, protocol handler, the road hierarchy, transit lines and stops, taxi ranks, shopping pins, small parks, native labels, unit tests |
| Agent C — interface ("D interface") | `agent/c-ui-shell` | `src/design/**`, `src/features/**`, `src/i18n/**`, `src/app/**`, `docs/progress/C-UI-SHELL.md` | Interactive overlay layer control (tick-untick rows with icons, persistence), credits, colour variables, panel behaviour over the busier map |
| Agent E — QA | `agent/e-qa` | `tests/**`, `playwright.config.ts`, `scripts/e2e/**`, `docs/QA-REPORT.md`, `docs/qa/**`, `docs/progress/E-QA.md` | Asset-budget test, detail-zoom and transit browser tests, visual captures, QA report |

Agent D (context and content) has no tasks in this round. Dependency order for merges: **A → B → C → E**. A and B start in parallel because B builds against the fixture.

## 5. Sessions

Seven sessions (one more than the first draft, for the transit build). Each ends with the repository's session report (done or blocked, files, commands run with results, evidence paths, REQUESTs, the ready-to-paste prompt for the next session).

### Session 0 — Orchestrator setup

1. Record the baseline: `git status`, `main` commit, that the live site serves `main`, today's gate results.
2. Amend the specification with the owner's approval (feasibility study, section 8, items 1–6).
3. Commit the contracts of section 3: `src/core/contracts.ts` gains the `detail.json`, `transit.json` and `shopping.json` paths with Zod schemas; `orchestrator/CONTRACTS-DETAIL.md` holds sections 3.1–3.7.
4. Add `pmtiles@4.5.0` (BSD-3, build-time only) to `devDependencies`.
5. Extend `scripts/ci/lane-check.mjs` for the five lanes above, including `public/data/transit/` and `public/data/shopping.json`.
6. Commit the fixture (3.8) from the proof-of-concept build delivered with the feasibility study.
7. Create the four worktrees and branches from the contract commit.

### Session 1 — Parallel foundations

| Lane | Must | Stretch |
|---|---|---|
| A — data | `scripts/data/build-detail-tiles.mjs` (tiles per 3.1–3.2; knobs in a new `detail` block of `config/city.json`). `scripts/data/build-transit.mjs`: download the GTFS archive, read the metropolitan train, tram and bus feeds, drop rail-replacement bus routes, de-duplicate and simplify the route shapes, write the three line files and `transit.json` (knobs in a `transit` block). | The planetiler route documented in `scripts/data/README.md`. |
| B — map layers | Protocol handler; the `detail` source; the road hierarchy (freeway, arterial, street, lane, footpath, railway, tram track); water and small parks; the three transit sources with lazy loading by zoom; station, tram-stop and bus-stop dots; all against the fixture. | Taxi ranks and shopping pins. |
| C — interface | The overlay control — one tick-untick row per group with its icon ("Public transport": train line, tram line, the bus sub-toggle, station, tram stop, bus stop, taxi rank; "Roads": freeway, arterial road, street, lane or footpath; "Places": park, landmark, market, fruit and vegetable shop, discount chain, supermarket, op shop). Credits naming the Department of Transport and Planning (GTFS, CC BY 4.0) and OpenStreetMap contributors (ODbL). Colour variables from 3.7. The overlay rows persist per device. | Methodology paragraph. |
| E — QA | `tests/assets-budget.test.ts` (3.6). Playwright: at zoom 15 and 16 in the fixture area the road-hierarchy layers, a station label and a tram-stop dot are rendered with no console error; at zoom 12 the train lines are drawn and the opening view is unchanged. | A label-overlap measurement helper. |

### Session 2 — Parallel implementation

| Lane | Must | Stretch |
|---|---|---|
| A — data | Run both builds; commit `public/data/detail/**`, `detail.json`, `public/data/transit/**`, `shopping.json`. Tests: tile content per contract; transit counts (18 train lines, 24 tram routes, at least 500 bus routes; every geometry inside the metropolitan box); stops in the tiles within 10 % of the GTFS stop count per mode; each owner-named place and pinned market present in `shopping.json`; the shopping categories total at least 1,800 places; budgets. Update `public/data/SOURCES.md`. Remove `public/data/streets/**` and the old CBD config blocks once B's source switch is merged. | Pinned-branch coordinates verified against each chain's store page, with URL and date in `config/city.json`. A per-council size table. |
| B — map layers | Full set: taxi ranks, shopping pins from `shopping.json`, station and tram-stop labels, the real data in place of the fixture, the overlay-group toggles wired to each group's layers' visibility. Calibrate thresholds with screenshots at 1280×800 and 390×844 at zoom 11, 12.5, 14, 15 and 16 at the six test places. | A "reduce clutter" mode on phones that hides civic landmarks and other shopping below zoom 16. |
| C — interface | Panels, sheets, search and header over the busier map at both sizes; every toggle is a labelled checkbox, keyboard-operable and 44 px; the legend stays within its current phone height. | Headliner places of the selected suburb in the preview panel. |
| E — QA | Six-place detail scenarios; the bus switch on and off; Costco and Panda Mart pins at their branch locations; a freeway visibly wider than a lane at zoom 15; small parks drawn; the Lighthouse check on the opening view; visual captures under `docs/qa/`. | Reduced-motion captures. |

### Session 3 — Integration

Orchestrator merges in order A → B → C → E, running lint, tests, build and the Playwright suite after each merge group. Then B and C tune label placement, line colours and the legend on the integrated branch; E measures label overlaps at zoom 15 and 16 on desktop and phone at the six places; the orchestrator records the owner's decisions in `docs/DECISIONS.md`.

### Session 4 — Verification

E runs the full suites (unit, data, e2e on Chromium, WebKit and Firefox at phone and desktop sizes, accessibility, reduced motion, the new tests) and updates `docs/QA-REPORT.md`; A confirms the published data matches its metadata and budgets; B confirms the zoom hierarchy from the network view (zoom 11) to the detail band; C confirms legend, switch and credits.

### Sessions 5 and 6 — Release and closeout

1. Merge to `main` through the normal pull request; the site deploys from `main` as today.
2. Verify live with `curl`: `detail.json`, `transit.json`, `shopping.json` and ten sample tiles answer 200 with a byte length and no `text/html`.
3. Run the Playwright detail and transit scenarios against the live site once.
4. Update `README.md`, `docs/PROGRESS.md`, `docs/13-data-sources.md`; keep the previous deployment as the rollback.

## 6. Acceptance criteria (the round's done test)

1. Zooming into any suburb in the 31 councils shows freeways, arterial roads, streets, lanes and alleys, footpaths, railways and tram tracks, each kind recognisable; streets carry names.
2. Every railway station, tram stop and bus stop in the metropolis is on the map at its zoom; train lines are visible from zoom 11 and tram lines from zoom 12.5; bus routes appear when the public-transport overlay's bus sub-toggle is on.
3. Taxi ranks, rivers, small parks and landmarks are shown; the branches of Costco and Panda Mart (and the other chains in the configuration) are shown with names.
4. The opening view is unchanged and still passes the 6-second budget; the locality band stays calm with only train lines added.
5. No runtime dependency outside the site: the browser fetches tiles, lines, fonts and data from the Urbanica domain only.
6. `public/data/` stays under 15,000 files, the tile set under 70 MB, the transit files under 3 MB, and no file exceeds 1 MB.
7. No console errors at the six test places; a missing tile never draws and never logs an error.
8. Credits name the Department of Transport and Planning (GTFS, CC BY 4.0) and OpenStreetMap contributors (ODbL); the overlay control explains every new symbol; every group can be switched on and off and the choice persists per device.
9. Desktop and phone screenshots at zoom 11, 12.5, 14, 15 and 16 for the six places are filed under `docs/qa/`, with the overlay control open.
10. Supermarkets and chains draw with their own brand logos (never a label "affordable") and appear only while the shopping overlay is on; independents use class dots.

## 7. New gates

| Gate | Where | Fails when |
|---|---|---|
| Asset budget | `tests/assets-budget.test.ts` (vitest, CI) | Any limit of section 3.6 is exceeded, or a zoom other than 14 or 15 exists under `public/data/detail/` |
| Tile content | `scripts/data/data.test.mjs` | A layer, property or kind outside the contract; a point of interest of a landmark kind without a name; metadata that disagrees with the files |
| Transit data | `scripts/data/data.test.mjs` | Fewer than 18 train lines, 24 tram routes or 500 bus routes; a rail-replacement bus route in the train file; geometry outside the metropolitan box; a stop count in the tiles more than 10 % away from GTFS per mode |
| Shopping index | `scripts/data/data.test.mjs` | An owner-named place or pinned market missing; fewer than 1,800 places; a place outside the metropolitan box; a place not present in the tiles unless it is a pinned entry |
| Protocol handler | unit test in `src/map/` | An HTML or 404 response is not turned into an empty tile |
| Road hierarchy | `tests/e2e/detail.e2e.ts` | At zoom 15 in the fixture area a freeway layer is not wider than a street layer, or a street layer not wider than a lane layer |
| Transit rendering | `tests/e2e/detail.e2e.ts` | No train line at zoom 12; no station label, tram-stop dot or bus-stop dot at the contract zooms; bus routes drawn while the bus sub-toggle is off; a group's layers still drawn after its overlay is switched off; any console error |
| Shops and taxi ranks | `tests/e2e/detail.e2e.ts` | No Costco or Panda Mart pin and no market pin within 300 m of their coordinates in `shopping.json`; no fruit and vegetable shop and no supermarket dot at zoom 16 in the fixture area; no taxi rank at zoom 16 in the fixture area |
| Coast behaviour | `tests/e2e/detail.e2e.ts` | A screen over the bay logs an error or draws geometry |
| Labels | Playwright measurement | A landmark, station or shopping label overlaps an HTML overlay label; street names overlap overlay labels more than twice per screen |
| Overlay control | `tests/e2e/detail.e2e.ts` | A group's layers stay drawn after its toggle is switched off; the choices do not survive a reload; a chain branch draws a text label "affordable" instead of its logo |

## 8. Rollback and refresh

- **Rollback:** revert the round's merge commit. The previous CBD tiles and layers are in git history; nothing outside the repository changed.
- **Refresh:** about quarterly, Agent A reruns both builds and opens a pull request. The GTFS archive is published daily; the build records its release date in `transit.json`. The tiles' folder name is stable; repeat visits revalidate tiles with 304 responses.
- **Independent route:** if the Protomaps public build is unavailable, generate an archive with planetiler from the BBBike Melbourne extract and run the same curation step.

## 9. Decisions for the owner before Session 0

1. Approve the specification changes in the feasibility study, section 8 (items 1–6).
2. Decided this session: Coles, Woolworths and the other chains are shown with their **own brand logos**, never labelled "affordable"; they appear only while the shopping overlay is on. The pinned markets are Footscray Market and Prahran Market. The lists live in `config/city.json`, so they change without a code change.json`, so they change without a code change.
3. Decided: bus routes are a sub-toggle of the public-transport overlay, on for desktop and off for phones.
4. Train lines from zoom 11 in the locality band (recommended), or only from zoom 14 with the rest of the detail.
5. V/Line regional lines drawn dashed inside the metropolis (recommended) or omitted; SkyBus is omitted either way.
6. Remove the 102 CBD-only tiles once the new set is live (recommended); labels in the system font stack (recommended); maximum zoom stays 16 (recommended).
7. Decided this session: every new layer group is an **interactive overlay** — a tick-untick row in the legend with an icon, above the unchanged base map — and the choice persists per device.
8. Decided: supermarkets and chains draw with their own brand logos (self-hosted sprite), not labelled "affordable".


## 10. Effort

Seven coordinator sessions of about an hour each; Agent A three sessions (tiles, transit, publish), Agent B three (foundations, hierarchy and transit, labels and calibration), Agent C two, Agent E two. Both data builds together take under ten minutes; most of the work is cartography and tests.
