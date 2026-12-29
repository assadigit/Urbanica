# Contracts — map-detail round (v2)

Orchestrator-owned, revision 2 of 29 December 2026. Binding for every lane from the contract commit of Session 0. A lane that needs a change writes `REQUEST:` in its progress file with the path, the reason and the proposed text, and carries on with a stand-in.

## 1. Tile set `public/data/detail/`

| Item | Value |
|---|---|
| Path | `public/data/detail/{z}/{x}/{y}.pbf` — Web-Mercator XYZ, one file per tile that has content |
| Zooms | 14 and 15 only |
| Bounds | `[144.444, -38.5, 146.193, -37.402]` — the bounding box of `metro-boundary.geojson`; also the `bounds` of the map source |
| Region | every tile whose square touches the dissolved 31-council boundary |
| Format | Mapbox Vector Tile version 2, extent 4096, uncompressed |
| Layers | `roads`, `pois`, `water`, `landuse` — nothing else is written |
| `roads` properties | `kind` ∈ {`highway`, `major_road`, `minor_road`, `path`, `rail`}; `kind_detail` (the OpenStreetMap value: `motorway`, `trunk`, `primary`, `secondary`, `tertiary`, `residential`, `unclassified`, `service`, `alley`, `laneway`, `footway`, `path`, `rail`, `tram`, …); optional `name`, `ref`, `min_zoom`, `is_bridge`, `is_tunnel` |
| `pois` properties | `name` (optional for `bus_stop` and `taxi`), `kind`, `min_zoom` |
| Kinds written to `pois` | the landmark kinds of section 2; `station`, `tram_stop`, `bus_stop`, `taxi`; the shop kinds `supermarket`, `grocery`, `convenience`, `greengrocer`, `farm`, `marketplace`, `market`, `department_store`, `variety_store`, `wholesale`, `second_hand`, `charity`, `pharmacy`, `chemist`, `doityourself`, `houseware` (shop kinds always with a name) |
| `water` properties | `kind`, `name`, `min_zoom` |
| `landuse` properties | `kind` ∈ {`park`, `garden`, `playground`, `nature_reserve`, `zoo`}; optional `name`, `min_zoom` |
| Metadata | `public/data/detail.json`: `{ bounds, minzoom, maxzoom, layers, tiles, bytes, largestTileBytes, generated, source: { name, url, dataDate, licence }, buildScript }` — validated by a Zod schema in `src/core/contracts.ts` |

Source of the tile data: OpenStreetMap through the Protomaps basemap build of the day (`https://build.protomaps.com/YYYYMMDD.pmtiles`, zooms 0–15), cut with `pmtiles extract --region=<metro-boundary.geojson> --minzoom=12 --maxzoom=15`. Licence: Open Database Licence 1.0; attribution "© OpenStreetMap contributors". Measured on the 28 December 2026 build: 12,446 files, 42.7 MB.

## 2. Landmarks, stops and shops

| Class | Kinds or match | Dot from zoom | Label from zoom |
|---|---|---|---|
| Headliner landmark | `stadium`, `museum`, `arts_centre`, `casino`, `conference_centre`, `exhibition_centre`, `market`, `zoo`, `aquarium`; plus `attraction` and `station` with `min_zoom` ≤ 14 | 14.6 | 15.0 |
| Civic landmark | `gallery`, `theatre`, `monument`, `memorial`, `library`, `university`, `college`, `hospital`, `townhall`, `bus_station`, `ferry_terminal`, `aerodrome`, `winery`, `landmark`, `lighthouse`, `botanical_garden` | 15.6 | 15.6 |
| Railway station | `station` | 14.6 | 15.0; from zoom 12.0 as a label on the network view when `min_zoom` ≤ 13 |
| Tram stop | `tram_stop` | 15.0 | 15.6 |
| Bus stop | `bus_stop` | 16.0 | never |
| Taxi rank | `taxi` | 15.6 | 15.6 when a name exists |
| Owner-named place | Costco, Panda Mart, and the pinned markets (Footscray Market, Prahran Market, any the owner adds) | 14.6 | 15.0 |
| Market | every `marketplace` point of interest (40) | 14.6 | 15.0 |
| Fruit and vegetable shop | every `greengrocer` and `farm` shop (218) | 15.0 | 15.6 |
| Discount chain | Aldi, Kmart, Big W, Target, The Reject Shop, Daiso, Savers, Chemist Warehouse | 15.0 | 15.6 |
| Supermarket | Woolworths, Coles, IGA, Foodworks, independent and ethnic supermarkets; chains drawn with their **brand logo** (sprite `shopping`), never labelled "affordable"; independents with the class dot | 15.6 | 15.6 |
| Op shop | every `second_hand` and `charity` shop (201) | 15.6 | 15.6 |

Measured counts in the 28 December 2026 data: 279 stations, 1,825 tram stops, 19,589 named bus stops, 73 taxi ranks (21 named), 131 Aldi, 53 Kmart, 49 The Reject Shop, 172 Chemist Warehouse, 24 Target, 21 Big W, 12 Daiso, 7 Costco features, 2 Panda Mart.

**Stop-count tolerance (amended 2026-12-30, A's REQUEST §7.2):** the data gate compares the stops in the tiles with the GTFS stop count per mode within 10 % — except tram, whose tolerance is 20 %: GTFS counts each platform separately (the feasibility study measured 1,825 OpenStreetMap tram stops against 2,535 official stop entries), and Agent A measured +11.9 % on the 26 December 2026 feed with the comparison done on unique stop locations.

`public/data/shopping.json` is written by the tile build: `{ generated, categories: [...], stores: [{ category, chain, name, kind, lng, lat, suburb }] }` — 1,886 places in the prototype, 361 KB (`spike/affordable-shopping-index.json` delivered with the feasibility study; the matching rules are in `spike/spike-shopping-index.cjs`). Places are matched by name and shop kind against the tile points of interest with the rules in `config/city.json` → `shopping`. Entries in `config/city.json` → `shopping.pinned` carry a name, coordinates and a source URL with the date checked; the build fails if a pinned place is missing. OpenStreetMap records Footscray Market only as a greengrocer and does not record Prahran Market as a market, which is why pinned markets exist.

## 3. Transit line files `public/data/transit/`

| File | One feature per | Properties | Content |
|---|---|---|---|
| `train-lines.geojson` | train line | `id`, `name`, `colour` (PTV line colour, `#rrggbb`), `operator` (`Metro` or `V/Line`) | the 18 metropolitan train lines (rail-replacement bus routes removed) and the V/Line routes inside the metropolis |
| `tram-lines.geojson` | tram route | `id`, `name`, `colour` | the 24 tram routes |
| `bus-lines.geojson` | metropolitan bus route | `id`, `name`, `colour` | the metropolitan bus routes (540 in the 26 December 2026 data) |
| `transit.json` | — | `{ generated, gtfsRelease, licence, counts: { train, tram, bus } }` | build record |

Geometry: the route shapes of GTFS de-duplicated per route, simplified to about 10 metres, coordinates at five decimals, every point inside the metropolitan box. (Amended 2026-12-30, A's REQUEST §7.3: four decimals where the §6 size budget requires it — the bus file is written at four.) Source: Department of Transport and Planning, GTFS Schedule (`https://discover.data.vic.gov.au/dataset/gtfs-schedule`), Creative Commons Attribution 4.0; the feeds used are the metropolitan train feed (route type 400 without routes named "Replacement Bus"), the tram feed (type 0) and the metropolitan bus routes (type 3) of the bus feed. Target sizes: train ≤ 150 KB, tram ≤ 80 KB, bus ≤ 1.2 MB.

## 4. Identifiers and draw order

- Sources: `detail` (tiles), `transit-train`, `transit-tram`, `transit-bus`, `shopping`.
- Protocol `urbanica-tiles` registered once per page in `src/map/mapLib.ts`; the `detail` source uses `tiles: ["urbanica-tiles://{z}/{x}/{y}"]`. The handler fetches `/data/detail/{z}/{x}/{y}.pbf` and returns an empty tile (a zero-byte buffer) for any non-2xx answer or any `text/html` content type.
- Layer ids, bottom-up: `detail-park`, `detail-water`, `detail-highway-casing`, `detail-highway`, `detail-major-casing`, `detail-major`, `detail-minor-casing`, `detail-minor`, `detail-lane`, `detail-path`, `detail-rail`, `detail-tram-track`, `transit-bus-line`, `transit-tram-line`, `transit-train-casing`, `transit-train-line`, `transit-train-line-vline`, `detail-road-name-major`, `detail-road-name-minor`, `detail-stop-bus`, `detail-stop-tram`, `detail-taxi`, `detail-taxi-label`, `detail-stop-tram-label`, `detail-stop-station`, `transit-station-label`, `detail-landmark-dot`, `detail-landmark-label`, `detail-shopping-dot`, `detail-shopping-label`. (`transit-train-line-vline`, added 2026-12-30 answering B's REQUEST §7.1: MapLibre's `line-dasharray` cannot be data-driven, so the V/Line dashed 4 / 3 rule of §7 is its own layer — `transit-train-line` filters `operator ≠ "V/Line"`, `transit-train-line-vline` filters `operator = "V/Line"`. `detail-taxi-label`, added 2026-12-30 answering B's Session-2 REQUEST: a circle layer cannot carry the taxi rank's name, so the label is its own layer beside `detail-taxi`.)
- In `src/map/style.ts`: parks and water above the background and below the existing Vicmap parks; road layers where `streets-casing` and `streets-line` are today (above precincts and the central-city layers); transit lines above the roads and below the metropolitan perimeter; stops, landmarks and shopping above the perimeter and below the selected outline.
- Road layer filters: highway = `kind` `highway`; arterial = `major_road`; street = `minor_road` with `kind_detail` other than `service`, `alley`, `laneway`, `parking_aisle`, `driveway`; lane = `minor_road` with one of those `kind_detail` values; footpath = `path`; railway = `rail` with `kind_detail` `rail`; tram track = `rail` with `kind_detail` `tram`.
- Native labels: road names, landmark names, station and tram-stop names, shopping names. HTML overlays keep suburb, council and water names.

## 5. Zoom thresholds

Starting values; Agent B calibrates them against screenshots at 1280×800 and 390×844 and reports the final values.

| What | From zoom |
|---|---|
| Train lines; labels of stations with `min_zoom` ≤ 13 | 11.0; labels 12.0 |
| Tram lines | 12.5 |
| Parks, water, roads, railways, tram tracks | 14.0 |
| Bus routes (only while the switch is on) | 14.5 |
| Headliner dots, station dots, owner-named shopping dots | 14.6 |
| Major road names, headliner labels, footpaths, tram-stop dots, lanes and alleys | 15.0 |
| Minor road names, civic landmarks, tram-stop names, taxi ranks, other shopping chains | 15.6 |
| Bus-stop dots | 16.0 |

## 6. Budgets (CI test `tests/assets-budget.test.ts`)

| Budget | Limit |
|---|---|
| Files under `public/data/` | 15,000 |
| Bytes under `public/data/detail/` | 70 MB |
| Bytes under `public/data/transit/` | 3 MB |
| `public/data/shopping.json` | 500 KB |
| `public/sprites/shopping.*` | 150 KB |
| Largest file under `public/data/` | 1 MB |
| Zooms under `public/data/detail/` | 14 and 15 only |

## 7. Colours and type

Reuse `theme.street`, `theme.streetCasing`, the water colour and the Vicmap park green (small parks one step lighter). New values, promoted to CSS variables by Agent C in this round:

| Token | Value |
|---|---|
| Freeway casing / line | `#d9d4c9` / `#ffffff`, 5–9 px |
| Arterial road casing / line | `#dedad2` / `#ffffff`, 3–6 px |
| Street casing / line | `#e3e1dc` / `#ffffff`, 2–4 px |
| Lane or alley | `#e8e6e2`, 1–1.5 px |
| Footpath | `#d8d6d2`, 1 px, dashed 2 / 1.5 |
| Railway | `#9a968f`, 1.5–2.5 px |
| Tram track | `#c47a5a` with a white dash, 1.5 px |
| Train line | PTV line colour from GTFS, 2 px, white casing |
| V/Line train line | the line's PTV colour, 2 px, **dashed 4 / 3**, white casing — every feature with `operator: "V/Line"` (owner decision, docs/DECISIONS.md "Map detail everywhere", item 4; added by the orchestrator when committing this contract) |
| Tram line | `#00754a`, 1.5 px |
| Bus route | `#e87722`, 1.25 px, 55 % opacity |
| Station | `#1d1d1f` dot 5 px, white ring; label 12 px bold |
| Tram stop | `#00754a` dot 3 px; label 10.5 px |
| Bus stop | `#e87722` dot 2 px |
| Taxi rank | `#f2b705` dot 4 px, dark outline |
| Shopping, owner-named / other | `#7a3ea1` dot 4 px, white ring / `#b58ac9` dot 3 px; label 11 px |
| Landmark dot / label | `#5b6b7a` 2.5 px / `#3f4247` 11–12 px, white halo |
| Road name | `#7a7a78` major / `#8b8b89` minor, 11 / 10 px, white halo, along the line |

`text-font` is the project stack as a fallback list: `-apple-system`, `BlinkMacSystemFont`, `Inter`, `sans-serif`. The style has no `glyphs` URL and no `font-faces`.

## 8. Fixture

`tests/fixtures/detail-tiles/` (orchestrator-owned): 24 real tiles from the first build — the CBD at zoom 14 and 15, Footscray at zoom 15, one coastal tile with no content — plus `detail.json`, cut-outs of the three transit line files covering the fixture area, and `shopping.json`. About 400 KB. Agents B and E test against the fixture, never against the full set.

## 9. Overlay layer control (the legend)

The detail layers are overlays above the unchanged base map (suburbs, councils, metropolitan perimeter, regional context, Vicmap parks, `detail-water`). The legend becomes a layer control: one row per group, each with an icon and a tick-untick checkbox that sets the group's layers' MapLibre `visibility`. Choices persist per device (`localStorage`, key `urbanica.overlays.v1`).

| Group id | Label | Icon (20×20 inline SVG, Agent C) | Layers | Default |
|---|---|---|---|---|
| `streets` | Streets & roads | road | `detail-highway-casing`, `detail-highway`, `detail-major-casing`, `detail-major`, `detail-minor-casing`, `detail-minor`, `detail-lane`, `detail-path`, `detail-road-name-major`, `detail-road-name-minor` | on |
| `transit` | Public transport | train | `detail-rail`, `detail-tram-track`, `transit-tram-line`, `transit-train-casing`, `transit-train-line`, `transit-train-line-vline`, `detail-stop-tram`, `detail-stop-tram-label`, `detail-stop-station`, `transit-station-label` | on |
| `bus` (sub-toggle of `transit`) | Bus routes | bus | `transit-bus-line`, `detail-stop-bus` | on desktop, off phone |
| `shopping` | Affordable shopping | shopping bag | `detail-shopping-dot`, `detail-shopping-label` | on |
| `landmarks` | Landmarks | star | `detail-landmark-dot`, `detail-landmark-label` | on |
| `parks` | Parks | tree | `detail-park` | on |
| `taxi` | Taxi ranks | taxi | `detail-taxi`, `detail-taxi-label` | on |

Store (`src/core/store.ts`, orchestrator-owned, Session 0): `overlays: { streets, transit, bus, shopping, landmarks, parks, taxi }` (booleans). Agent C's rows write the flags; Agent B applies them to the group's layers' MapLibre `visibility` — baked into the rebuilt style, which the diffed `setStyle` applies atomically (reworded 2026-12-30 answering B's REQUEST §7.2: a diffed `setStyle` between toggles would revert imperative `setLayoutProperty` changes) — and lazy-loads the transit line files only when `transit` is on (`bus-lines.geojson` only when `bus` is on). Each row is a real `input[type=checkbox]` with a label, 44 px target, keyboard-operable, reduced-motion respected for the fade.

**Brand logos (owner decision, 29 December 2026).** Supermarket and chain branches are drawn with the chain's own logo, never a text label "affordable", and only while the `shopping` overlay is on. Logo files live in `assets/shopping-logos/<chainId>.svg|png` (one per chain id in `config/city.json`), used unaltered and only to identify the chain at its real locations (trademark nominative use; no endorsement implied). Agent A's `scripts/data/build-shopping-sprite.mjs` packs them into `public/sprites/shopping.{json,png}` and `shopping@2x.{json,png}` (budget 150 KB); the style declares the sprite alongside any existing one (MapLibre accepts a sprite array). Chains without a logo file fall back to the class dot.
