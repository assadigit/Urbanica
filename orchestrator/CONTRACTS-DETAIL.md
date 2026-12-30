# Contracts — Map detail everywhere (Round 3)

**Contract version:** `map-detail/1.0` — committed on `integration/map-detail` before Sessions 1–2 start.
**Scope:** the round specification (29 December 2026, revision 2). This file is binding for Agents A, B, C and E; `orchestrator/CONTRACTS.md` (`geo-map/1.0`) stays in force for everything it already covers. Where the two disagree on streets, public transport and landmarks, this file wins.

A lane that needs a change writes `REQUEST:` in its progress file (exact path, reason, proposed diff) and carries on with a stand-in inside its own paths. The orchestrator decides.

## 1. Files

| Path | Owner | What |
|---|---|---|
| `public/data/detail/{z}/{x}/{y}.pbf` | A | Mapbox Vector Tiles, zooms **14 and 15 only** (zoom 16 overzooms the zoom-15 tiles). Only tiles with at least one feature are written. |
| `public/data/detail.json` | A | Metadata the map reads before adding the source (§1.1). |
| `public/data/transit/train-lines.geojson`, `tram-lines.geojson`, `bus-lines.geojson` | A | One GeoJSON `FeatureCollection` per mode (§3). |
| `public/data/transit/transit.json` | A | Provenance and counts of the three line files (§3.3). |
| `public/data/shopping.json` | A | The index of every named affordable place (§4). |
| `public/data/services.json` | A | The index of every named service place (§4) — Round 4. |
| `public/data/search-index.json` | A | The searchable index of every named feature on the map — streets, shops, stops, landmarks, parks and water (§14). |
| `config/city.json` → `detail`, `transit`, `shopping`, `services`, `facilities`, `sources.detail`, `sources.gtfs` | A | Every knob of the builds (`scripts/data/build-detail-tiles.mjs`, `scripts/data/build-transit.mjs`). |
| `scripts/data/lib/detail-kinds.mjs` | A | The classification tables; `data.test.mjs` imports them. |
| `src/map/protocol.ts` | B | The `urbanica-tiles` protocol handler (§9). |
| `src/layers/detail/**` | B | Road hierarchy, rail, water, parks, stops, landmarks, shopping layers. |
| `src/layers/transit/**` | B | Train, tram and bus line layers and the lazy loading of their sources. |
| `src/core/contracts.ts` → `DetailTiles`, `TransitLines`, `ShoppingPlace`, `DATA.detail`, `DATA.transit*`, `DATA.shopping` | Orchestrator | Types (§10). |
| `src/core/store.ts` → `useTransit.busRoutes` | Orchestrator | The bus-route switch state (§8). |
| `src/design/tokens.css` | C | CSS variables mirroring the map colours (§7). |
| `src/i18n/en.ts` | C | Every new English string, including the credits (§11). |
| `tests/assets-budget.test.ts`, `tests/e2e/detail.e2e.ts` | E | The gates (§12). |

`public/data/streets/` (102 CBD-only street tiles and `metadata.json`) is **retired** by Agent A in Session 2 once the detail set is published; `src/map/data.ts` stops reading `DATA.streets` at the same time (Agent B). `public/data/stations.geojson` and `public/data/landmarks.geojson` stay on disk, unreferenced by the map.

### 1.1 `public/data/detail.json`

```json
{
  "bounds": [144.53, -38.35, 145.55, -37.3],
  "minzoom": 14, "maxzoom": 15,
  "layers": ["water", "parks", "waterway", "roads", "rail", "stops", "landmarks", "shopping", "services", "facilities"],
  "tiles": 6210, "bytes": 41800000, "largestTileBytes": 77000,
  "counts": { "roads": 1, "roads.freeway": 1, "stops.station": 1, "shopping.market": 1 },
  "generated": "2026-12-29T05:00:00.000Z",
  "source": { "id": "protomaps-daily-build", "publisher": "OpenStreetMap contributors", "licence": "ODbL 1.0", "…": "…" },
  "fixture": false
}
```

- `bounds` is `[west, south, east, north]` in WGS84 degrees: the metropolitan bbox for the published set, or the union of the written tiles for the fixture.
- `counts` is keyed by layer (`roads`, `stops`, …) and by `layer.kind` (or `layer.class` for landmarks).
- `fixture` is `true` while the repository carries the thirteen committed fixture tiles (§13); the browser code must not depend on it.

## 2. Tile layers

Source layers, in drawing order from the bottom. Every property is a string; a property that a feature does not have is omitted, never empty.

### 2.1 Which zoom carries what

| Zoom | Source layers present |
|---|---|
| 14 | `water`, `parks` (incl. `beach` from Round 4), `waterway`, `roads`, `rail`, `stops` (stations only), `landmarks` |
| 15 | all ten |

The browser draws stops other than stations, and the whole `shopping`, `services` and `facilities` layers, from zoom 15 only (§6), so zoom-14 tiles never carry them.

### 2.2 Layers and kinds

| Layer | Geometry | Properties | `kind` values |
|---|---|---|---|
| `roads` | LineString | `kind`, `name`? | `freeway` · `arterial` · `street` · `lane` · `footpath` |
| `rail` | LineString | `kind` | `railway` · `tram` |
| `water` | Polygon | `kind`, `name`? | `water` · `river` · `lake` · `pond` · `reservoir` · `basin` · `canal` |
| `waterway` | LineString | `kind`, `name`? | `river` · `stream` · `canal` · `drain` |
| `parks` | Polygon | `kind`, `name`? | `park` · `garden` · `playground` · `recreation_ground` · `golf_course` · `nature_reserve` · `wood` · **Round 4:** `beach` |
| `stops` | Point | `kind`, `name`? | `station` · `tram_stop` · `bus_stop` · `taxi_rank` |
| `landmarks` | Point | `class`, `name` | `museum` · `stadium` · `gallery` · `attraction` · `arts_centre` · `monument` · `university` · `hospital` · `library` · `zoo` |
| `shopping` | Point | `kind`, `name`, `brand`?, `pinned`? | `market` · `fruit_veg` · `discount_chain` · `op_shop` · `chemist` · `supermarket` · **Round 4:** `cheap_eats` · `budget_supermarket` · `discount_chemist` · `middle_east_grocer` · `iranian_grocer` · `printing` · `bicycle_shop` |
| `services` | Point | `kind`, `name`, `pinned`? | **Round 4:** `medical_centre` · `bank` · `community_centre` · `budget_gym` · `aquatic_centre` · `government_service` (curated only, §2.7) |
| `facilities` | Point | `kind`, `name`? | **Round 4:** `bbq` · `outdoor_gym` · `bicycle_repair` · `picnic_site` |

Rules the data gate enforces (`scripts/data/data.test.mjs`):

- A feature with a layer, property or kind outside the tables above fails the gate. The tables live in `scripts/data/lib/detail-kinds.mjs`; this document and that file are changed together.
- A `landmarks` feature without a non-empty `name` fails the gate. A `shopping` feature without a `name` fails the gate. Stops may be nameless (most bus stops are); a `station` always has a name.
- `shopping.brand` is present on a `discount_chain` feature only when a configured chain (`config.city.json` → `shopping.chains`) matched by name (§2.8), and then equals the chain name; a variety store or wholesaler that matched no chain is a `discount_chain` without `brand`. **Round 4:** a `budget_supermarket` carries the matched `budgetSupermarkets` brand and a `discount_chemist` the matched `discountChemists` brand; every other kind is brandless. `shopping.pinned` is `"true"` on the injected places of §2.7.
- Road kinds come from OpenStreetMap's `highway` value through `ROAD_KIND_BY_HIGHWAY`: motorway and its links are `freeway`; trunk, primary, secondary, tertiary and their links are `arterial` (in Australian tagging `trunk` marks major arterials such as King Street and Kings Way, not freeways); residential, unclassified, living_street, pedestrian and road are `street`; service roads and alleys are `lane`; footway, cycleway, path, sidewalk, steps, crossing, track, corridor, pier and bridleway are `footpath`.
- Rail yards are not drawn: a rail feature with a `service` value (spur, siding, crossover, yard) is dropped.
- Water polygons keep `water`, `river`, `lake`, `pond`, `reservoir`, `basin` and `canal`; swimming pools are dropped.

### 2.3 Identifiers inside tiles

Tile features carry no ids. The map identifies a feature by `kind` (or `class`) and `name`; the shopping index (§4) carries the stable ids.

### 2.4 Stations

Every `railway=station` point OpenStreetMap carries, deduplicated by name within 120 tile units (about 30 m at zoom 15). Platforms and `public_transport=stop_position` points are not stops.

### 2.5 Tram stops and bus stops

`railway=tram_stop` → `tram_stop`; `highway=bus_stop` and `bus_station` → `bus_stop`. Both come from the zoom-15 tiles only.

### 2.6 Taxi ranks

`amenity=taxi` → `taxi_rank`.

### 2.7 Pinned places

OpenStreetMap does not carry every owner-named place as a point: Footscray Market is a bare building, Prahran Market is an attraction, Costco is a `shop=wholesale` polygon. `config/city.json` → `shopping.pinned` lists them with a `kind` (`market`, `discount_chain` or — Round 4 — `iranian_grocer`, the curated Iranian directory of workstream C), coordinates and the source of the coordinates. The build injects each pinned place into its zoom-15 tile and removes the OpenStreetMap feature of the same name within 300 m, so a pinned place appears once. The gate fails when a pinned place is missing from `shopping.json` within 300 m of its coordinates, and when any name in `shopping.required` (Costco, Panda Mart, Kmart) has no place in the index.

### 2.8 Chain matching and the Round 4 retail kinds

A shopping point whose `name` equals a configured chain name (case-insensitive), or starts with the chain name followed by a qualifier (`Kmart Chadstone`), is a `discount_chain` with that `brand`, whatever its shop tag — Panda Mart is tagged as a hardware store and Kmart as a department store. A chain's fuel, pharmacy, optical or hearing outlet (`Costco Gasoline`) is not shopping. An op-shop chain (`shopping.opShopChains`: Vinnies, St Vincent de Paul, Salvos, Salvation Army, Savers, Red Cross, Australian Red Cross, RSPCA, Uniquely) matched the same way is an `op_shop` — the round's fix for the Vinnies and Salvos outlets the `variety_store` tag read as discount chains.

The Round 4 retail kinds are matched in `shoppingKind()` in this order, before the table below:

1. `iranian_grocer` — a poi of a grocer kind (`shopping.meGrocers.poiKinds`) whose name matches an `shopping.iranian.keywords` word with boundaries (`\b(persian|iranian|iran|tehran|…)\b`, case-insensitive; "Saffron" is deliberately absent — Thai Saffron and Golden Saffron Indian are real shops — and lives only in the curated list of §2.7). Wins over the Middle-Eastern rule.
2. `middle_east_grocer` — a poi of a grocer kind whose name contains a `shopping.meGrocers.keywords` word (`middle east`, `halal`, `arab`, `lebanese`, …, `kebab`) and no `negatives` word (`kosher`, `indian`, …, `liquor`). A review pass over the matches is recorded in the round's progress file.
3. `budget_supermarket` — a `supermarket` named for `shopping.budgetSupermarkets` (ALDI, Foodworks); carries that brand.
4. `discount_chemist` — a `pharmacy` named for `shopping.discountChemists` (Chemist Warehouse, PharmaSave, Direct Chemist Outlet, Pharmacy 4 Less, Discount Drug Stores, My Chemist); carries that brand.
5. `cheap_eats` — a poi of kind `fast_food` or `food_court` (named only, like every shopping feature).
6. `printing` — a poi of kind `copyshop` or `print_shop`, or any poi named for `shopping.printing.brands` (Officeworks).
7. `bicycle_shop` — a poi of kind `bicycle`.

Without a name or kind match: `marketplace` → `market`, `greengrocer` → `fruit_veg`, `variety_store` and `wholesale` → `discount_chain`, `charity` and `second_hand` → `op_shop`, `pharmacy` → `chemist`, `supermarket` → `supermarket`. Department stores that are not a configured chain are not affordable shopping and are dropped.

## 3. Transit line files

### 3.1 Source and modes

Victoria's GTFS Schedule (Department of Transport and Planning, CC BY 4.0; the feed of 14 November 2026 at the time of this contract). The build reads three feeds of the zip and no others: folders 1 and 2 for trains (V/Line and metropolitan), folder 3 for trams, folder 4 for metropolitan buses. SkyBus is folder 11 and is never read. A route whose name mentions a replacement is dropped; the train file keeps only railway route types.

### 3.2 Geometry and properties

One feature per line. Geometry is a `MultiLineString` in WGS84 degrees, simplified (Douglas-Peucker, `transit.simplifyM`) and clipped to `transit.bboxWgs84`, with the segments shared by a route's shapes drawn once. A route with no geometry inside the bbox is left out.

```json
{ "type": "Feature", "properties": { "id": "tram-96", "name": "96", "mode": "tram", "operator": "ptv", "routes": ["14-096-aus-1"] },
  "geometry": { "type": "MultiLineString", "coordinates": [[[144.95, -37.81], [144.96, -37.82]]] } }
```

- `id` is `<mode>-<slug>`: `train-belgrave-line`, `train-vline-geelong`, `tram-96`, `bus-200`.
- `name`: the GTFS `route_long_name` for trains (`Belgrave Line`, `Geelong`), the `route_short_name` for trams and buses.
- `operator`: `metro` (metropolitan trains), `vline` (V/Line trains, **drawn dashed**) or `ptv` (trams and buses).
- `routes`: the GTFS route ids merged into the line. Metropolitan train routes that share a long name are one line (`Belgrave Line`).

### 3.3 `public/data/transit/transit.json`

```json
{ "generated": "…", "source": { "id": "gtfs-schedule", "publisher": "Department of Transport and Planning, Victoria", "licence": "CC BY 4.0", "…": "…" },
  "feedDate": "14 November 2026", "bounds": [144.53, -38.35, 145.55, -37.3],
  "lines": { "train": 31, "tram": 24, "bus": 560 }, "stops": { "train": 320, "tram": 1431, "bus": 22589 },
  "files": { "train": { "path": "/data/transit/train-lines.geojson", "bytes": 91247, "features": 31 }, "…": "…" } }
```

The gate fails when the train file has fewer than 18 lines, the tram file fewer than 24 routes or the bus file fewer than 500; when the train file contains a rail-replacement route (name matching `replacement|replace|rail bus|coach`, or a non-railway route type); when any coordinate lies outside `bounds`; or when a file's `bytes` disagrees with the file on disk.

## 4. Shopping index — `public/data/shopping.json`

```json
{ "generated": "…", "source": { "…": "same object as detail.json" },
  "places": [ { "id": "shop-market-footscray-market-144.902--37.801", "kind": "market", "name": "Footscray Market", "brand": null, "lng": 144.90208, "lat": -37.80059, "pinned": true } ] }
```

One entry per named `shopping` feature across the zoom-15 tiles (supermarkets included; they are dots on the map but still places). `id` is `shop-<kind>-<slug of name>-<lng to 3 decimals>-<lat to 3 decimals>`. The gate fails when fewer than 1,800 places are listed for the metropolitan build, when a place lies outside the metropolis, or on the pinned-place rules of §2.7.

### 4.1 Services index — `public/data/services.json` (Round 4)

```json
{ "generated": "…", "source": { "…": "same object as detail.json" },
  "places": [ { "id": "svc-medical-centre-prahran-market-place-clinic-144.992--37.830", "kind": "medical_centre", "name": "Prahran Place Clinic", "lng": 144.99208, "lat": -37.80059, "pinned": false } ] }
```

One entry per named `services` feature across the zoom-15 tiles, plus the curated `government_service` sites of `services.pinned` (§2.7). `id` is `svc-<kind>-<slug of name>-<lng to 3 decimals>-<lat to 3 decimals>`, with the same uniqueness suffix as the shopping index. The browser does not fetch it (labels read the rendered tile features); it exists for the gate, the credits and later rounds — same standing as `shopping.json` before it. The gate fails when a pinned service is missing within 300 m of its coordinates, when fewer than the §12 minimums are listed for the metropolitan build, or when a place lies outside the metropolis.

## 5. Provenance and refresh

`detail.json.source` and `transit.json.source` are copied from `config/city.json` → `sources.detail` and `sources.gtfs`. The Protomaps build date (`detail.protomapsBuild`) and the GTFS feed date are recorded. Refresh about quarterly: rerun both builds, open a pull request, update `public/data/SOURCES.md` (orchestrator) if a date changed.

## 6. Zoom thresholds (what draws when)

Thresholds are lower bounds, inclusive. Fractional zooms are allowed (`minzoom` on a MapLibre layer).

| Draws | From zoom | Notes |
|---|---|---|
| Train lines (GTFS) | **11** | network view; V/Line dashed |
| Tram lines (GTFS) | **12.5** | network view |
| Bus lines (GTFS) | **14.5** | only while the switch is on (§8) |
| — train and tram lines fade out | 13.5 → 15 | opacity 1 up to 13.5, 0 at 15: the network view yields to the tile tracks. Bus lines do not fade — no tile layer shows bus routes — and keep their opacity from 14.5 up |
| `water`, `parks`, `waterway` | 14 | tile scenery complements the Vicmap water and parks |
| `roads` freeway, arterial, street, lane | 14 | widths: freeway > arterial > street > lane (§7.2) |
| `roads` footpath | 15 | dashed |
| `rail` railway, tram | 14 | |
| `stops` station | 14 | dot; **name label from 15.5** (as today) |
| `stops` tram_stop, bus_stop | 15 | dots, no labels |
| `stops` taxi_rank | 16 | |
| `landmarks` | 14 | dot; name label from 15.5 |
| `shopping` market, discount_chain, op_shop, chemist | 15 | pins with names from 15.5 |
| `shopping` fruit_veg, supermarket | 16 | fruit and vegetable shops are named dots; supermarkets are **plain dots, never named** |
| `shopping` discount_chemist, middle_east_grocer, iranian_grocer, printing, bicycle_shop | 15 | **Round 4:** pins with names from 15.5 — the curated, low-count, high-value kinds |
| `shopping` cheap_eats, budget_supermarket | **15.5** | **Round 4:** named dots (the fruit_veg pattern, never pins — 2,800 cheap eats as pins would end the calm map) |
| `services` medical_centre, bank, community_centre, budget_gym, aquatic_centre | 15 | **Round 4:** named dots (services are looked up, not browsed; 1,000 medical centres at the metro overview would be noise); names from 15.5 |
| `services` government_service | 15 | **Round 4:** pins (curated, §2.7), names from 15.5 |
| `facilities` bbq, outdoor_gym, bicycle_repair, picnic_site | 15 | **Round 4:** small nameless dots, never named |
| `parks` beach | 14 | **Round 4:** polygons in a sand fill; the only non-green parks kind |

Zoom 16 is overzoom: the zoom-15 tiles are scaled up, nothing else is fetched.

From zoom 15 only the tile `rail` layer (railway, tram) and the stop dots are drawn; the GTFS lines are a network view and never draw beside the tracks they approximate (Session 3 decision: at zoom 16 the stacked train and tram lines buried the road hierarchy, and at zoom 14 they read as arterial roads).

### 6.1 Layer and source ids (Agent B's implementation; the gates address layers by these ids)

| Source | id | Layers |
|---|---|---|
| detail tiles | `detail` | `detail-freeway-casing` / `-fill`, `detail-arterial-casing` / `-fill`, `detail-street-casing` / `-fill`, `detail-lane-casing` / `-fill`, `detail-footpath-line`, `detail-railway-line`, `detail-railway-break`, `detail-tram-line`, `detail-water-fill`, `detail-waterway-line`, `detail-parks-fill`, `detail-station-dot`, `detail-tram-stop-dot`, `detail-bus-stop-dot`, `detail-taxi-rank-dot`, `detail-landmark-dot`, `detail-shopping-pin`, `detail-shopping-pin-core`, `detail-fruit-veg-dot`, `detail-supermarket-dot`, `detail-cheap-eats-dot`, `detail-budget-supermarket-dot`, `detail-service-dot`, `detail-government-pin`, `detail-government-pin-core`, `detail-bbq-dot`, `detail-outdoor-gym-dot`, `detail-bicycle-repair-dot`, `detail-picnic-site-dot` |
| train lines | `transit-train` | `transit-train-metro`, `transit-train-vline` (dashed) |
| tram lines | `transit-tram` | `transit-tram-line` |
| bus lines | `transit-bus` | `transit-bus-line` (only while the switch is on) |

Overlay label classes: `.station-label`, `.landmark-label`, `.shopping-label`, `.service-label`, `.street-label` (a label is shown when its `style.display` is not `none`).

### 6.2 Test hook

`MapView` assigns the MapLibre instance to `window.__urbanicaMap` once the map has loaded (Agent B; declared in `src/map/globals.d.ts` as `interface Window { __urbanicaMap?: maplibregl.Map }`). The browser gates use it for `queryRenderedFeatures`, the current zoom and paint properties; nothing in the app reads it. The hook's id and the switch's `data-testid="bus-routes-switch"` are contract.

## 7. Colours

These tokens live in `src/map/theme.ts` (committed with this contract). C's legend swatches import them from there, as the existing `Swatch` does; C mirrors the ones the shell itself paints as CSS variables in `src/design/tokens.css`. Values are the contract's starting points and are already in `src/map/theme.ts`; B may calibrate them in Session 3 and records the final values here.

### 7.1 Lines and points

| Token | Value | Used for |
|---|---|---|
| `freeway` | `#e3b04b` | freeway fill, with a white casing |
| `freewayCasing` | `#c9952f` | freeway edge at zoom ≥ 15 |
| `arterial` | `#ffffff` | arterial fill with a grey casing |
| `arterialCasing` | `#a9b2bf` | |
| `street`, `streetCasing` | existing | street fill and casing |
| `lane` | `#d5dbe4` | lanes and alleys |
| `footpath` | `#b8c1cc` | footpaths, dashed |
| `railway` | `#6f7683` | railway, with white dash breaks |
| `tramTrack` | `#8f7a63` | tram track |
| `trainLine` | `#1f3a5f` | Metro train lines (V/Line dashed in the same colour) |
| `tramLine` | `#a35a2a` | tram lines |
| `busLine` | `#6f8aa8` | bus lines |
| `tramStopDot` | `#a35a2a` | tram stop dot, white halo |
| `busStopDot` | `#6f8aa8` | bus stop dot, white halo |
| `taxiRankDot` | `#8a6d1f` | taxi rank dot |
| `landmarkDot` | `#1f3a5f` | landmark dot, white halo |
| `marketPin` | `#2f7d4f` | market pin |
| `discountPin` | `#b45309` | discount chain pin |
| `opShopPin` | `#5b6b7f` | op shop pin |
| `chemistPin` | `#0e7490` | chemist pin |
| `fruitVegDot` | `#5c8f3e` | fruit and vegetable shop dot |
| `supermarketDot` | `#585e6a` | supermarket plain dot |
| `cheapEatsDot` | `#d97706` | **Round 4** cheap eats dot (fast food, food courts), named from 15.5 |
| `budgetSupermarketDot` | `#3a6b9c` | **Round 4** budget supermarket dot (ALDI, Foodworks), named from 15.5 |
| `discountChemistPin` | `#6b4fa0` | **Round 4** discount chemist pin |
| `middleEastGrocerPin` | `#9f3b3b` | **Round 4** Middle-Eastern grocer pin |
| `iranianGrocerPin` | `#c79127` | **Round 4** Iranian grocer pin (saffron) |
| `printingPin` | `#756a58` | **Round 4** printing / Officeworks pin |
| `bicycleShopPin` | `#3d7a68` | **Round 4** bicycle shop pin |
| `medicalCentreDot` | `#3d6b8f` | **Round 4** medical centre dot (steel blue) |
| `bankDot` | `#6a7f3f` | **Round 4** bank dot (olive) |
| `communityCentreDot` | `#7a5c8f` | **Round 4** community centre dot (violet) |
| `budgetGymDot` | `#8f4a5f` | **Round 4** budget gym dot (wine) |
| `aquaticCentreDot` | `#3a8fa8` | **Round 4** aquatic centre dot (pool teal) |
| `governmentServicePin` | `#1d2f4e` | **Round 4** government service pin (navy) |
| `serviceLabel` | `#1f4e5f` | **Round 4** service name text (deep teal) |
| `bbqDot` | `#bf5b2b` | **Round 4** free BBQ dot |
| `outdoorGymDot` | `#7d8a4a` | **Round 4** outdoor gym dot |
| `bicycleRepairDot` | `#4a8a6f` | **Round 4** bicycle repair stand dot |
| `picnicSiteDot` | `#8a6f9e` | **Round 4** picnic site dot |
| `beachFill` | `#ece0c4` | **Round 4** beach polygon fill (sand) |

Line opacities: train 0.55, tram 0.6, bus 0.45; the train and tram opacities are multiplied by a fade that is 1 up to zoom 13.5 and 0 at 15 (§6), the bus opacity is not. Line widths at zoom 12 → 14: train 1.5 → 3, tram 1 → 2, bus 0.8 → 1.5.

### 7.2 Road widths (line width in px, zoom 14 → 15.5)

| Kind | Casing | Fill |
|---|---|---|
| freeway | 5 → 10 | 3.5 → 8 |
| arterial | 4 → 7.5 | 2.5 → 6 |
| street | 2.5 → 7 | 1 → 4.5 (existing streets values) |
| lane | 1.2 → 3 | 0.5 → 1.8 |
| footpath | — | 0.6 → 1.2, dashed |
| railway | — | 1.5 → 2.5 |
| tram | — | 1 → 1.5 |

At zoom 15 a freeway must be wider than a street and a street wider than a lane (gate, `tests/e2e/detail.e2e.ts`).

## 8. The bus-route switch

- State: `useTransit` (Zustand, `src/core/store.ts`) with `busRoutes: boolean` and `setBusRoutes(on)`. Initial value: **on when the viewport is at least 768 px wide, off on phones** (owner decision), evaluated once at start.
- Control: a checkbox in the legend (Agent C), `data-testid="bus-routes-switch"`, label from `i18n` key `legend.busRoutes`. The switch is shown at every zoom; from zoom 14.5 the bus lines draw when it is on.
- Agent B reads `useTransit((s) => s.busRoutes)` and adds or removes the bus layers and source accordingly (§10: lazy).

## 9. Protocol handler — `urbanica-tiles`

The `detail` source is `{"type": "vector", "tiles": ["urbanica-tiles://detail/{z}/{x}/{y}.pbf"], "minzoom": 14, "maxzoom": 15, "bounds": detail.json.bounds}`. The handler `src/map/protocol.ts`:

1. receives `params.url` of the form `urbanica-tiles://detail/<z>/<x>/<y>.pbf` and fetches `/data/detail/<z>/<x>/<y>.pbf` with `credentials: "same-origin"`;
2. when the answer is not `200`, or its `Content-Type` is not a vector-tile type (`application/x-protobuf`, `application/octet-stream`, `application/vnd.mapbox-vector-tile`) and the body does not decode as a tile, it resolves with an **empty tile** (`new ArrayBuffer(0)`) — the SPA fallback answers a missing tile with `200 text/html`, and that must never draw or throw;
3. resolves with `{ data: ArrayBuffer }` otherwise; it never rejects for a missing tile (only for an aborted request).

Registration: `maplibregl.addProtocol("urbanica-tiles", handler)` once, before the map is created (`src/map/mapLib.ts`). MapLibre 6 asks the main thread for protocols the worker does not know; B verifies this in the installed source and covers it with a unit test (`src/map/protocol.test.ts`): an HTML answer and a 404 both become an empty tile, a tile passes through unchanged.

## 10. Types (src/core/contracts.ts) and loading

```ts
export type DetailTiles = { template: string; bounds: [number, number, number, number]; minzoom: number; maxzoom: number; layers: string[] };
export type TransitMode = "train" | "tram" | "bus";
export type TransitLineProps = { id: string; name: string; mode: TransitMode; operator: "metro" | "vline" | "ptv"; routes: string[] };
export type ShoppingPlace = { id: string; kind: "market" | "fruit_veg" | "discount_chain" | "op_shop" | "chemist" | "supermarket"; name: string; brand: string | null; lng: number; lat: number; pinned: boolean };
```

`DATA` gains `detail: "/data/detail"`, `detailMeta: "/data/detail.json"`, `transit: "/data/transit"`, `transitMeta: "/data/transit/transit.json"`, `shopping: "/data/shopping.json"`.

Loading (Agent B, `src/map/data.ts`):

- `detail.json` is fetched in phase 3 (`loadDetail`) with the scenery. The `detail` source and its layers are added only once it arrives; a missing or malformed file omits them (fail-closed, as every other dataset). The opening view fetches **no tiles and no line files**.
- `train-lines.geojson` and `tram-lines.geojson` are fetched lazily the first time the camera reaches zoom ≥ 11 respectively ≥ 12.5 — never on the opening view (zoom ≈ 9.6).
- `bus-lines.geojson` is fetched lazily the first time the camera reaches zoom ≥ 14.5 **with the switch on**.
- `transit.json` is not fetched by the browser; it exists for the gate and the credits.
- `shopping.json` is not fetched by the browser in this round (labels read the rendered tile features); it exists for the gate and later rounds.

## 11. Credits (wording fixed; Agent C applies it to `src/i18n/en.ts`, orchestrator to `public/data/SOURCES.md`)

- `credits.summary`: `"Vicmap (CC BY 4.0) · © OpenStreetMap contributors (ODbL) · GTFS: Department of Transport and Planning (CC BY 4.0)"`
- `credits.osm`: `"Map detail, public-transport stop locations and affordable shopping: © OpenStreetMap contributors, ODbL"`
- new `credits.gtfs`: `"Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning, Victoria (CC BY 4.0)"`
- **Round 4** `credits.curated`: `"Curated places (government service centres, the Iranian grocery directory): verified from OpenStreetMap office data, the businesses' own websites and community directories; each place records its source"`
- The compact attribution line on the map and the full credits list both name the Department of Transport and Planning and OpenStreetMap contributors.

## 12. Gates

| Gate | Where | Fails when |
|---|---|---|
| Asset budget | `tests/assets-budget.test.ts` | more than 15,000 files under `public/data/`; `public/data/detail/**` over 70 MB or any file over 1 MB; `public/data/transit/**` over 3 MB or any file over 1 MB; a zoom outside 14–15 under `public/data/detail/`; `detail.json.tiles` or `.bytes` disagreeing with the files |
| Tile content | `scripts/data/data.test.mjs` | a layer, property or kind outside §2; a landmark, shopping or services feature without a name; a `services` or `facilities` layer on a zoom-14 tile; metadata disagreeing with the files |
| Services & facilities | `scripts/data/data.test.mjs` | **Round 4 (metropolitan only, service places on the index and facility features on the tiles):** fewer than 800 `medical_centre`, 350 `bank`, 400 `community_centre`, 100 `budget_gym` or 80 `aquatic_centre` service places; fewer than 700 `bbq`, 150 `outdoor_gym`, 140 `bicycle_repair` or 300 `picnic_site` facility features; fewer than 50 `beach` park polygons; a pinned service missing from `services.json` (§2.7). The floors sit under the measured 30 December 2026 yields (1,128 · 436 · 477 · 134 · 100 · 924 · 180 · 183 · 332 · 463) — which sit below the recon's raw Overpass counts for the usual reason: a POI mapped as both node and way counts twice there and once here |
| Transit data | `scripts/data/data.test.mjs` | fewer than 18 train lines, 24 tram routes or 500 bus routes; a rail-replacement route in the train file; geometry outside `transit.json.bounds`; stop counts more than 10 % away from the GTFS feed |
| Shopping index | `scripts/data/data.test.mjs` | a pinned place or a name in `shopping.required` missing (§2.7); fewer than 1,800 places for the metropolitan build; a place outside the metropolis; **Round 4 (metropolitan only, counted on the index's unique places):** fewer than 2,700 `cheap_eats`, 150 `budget_supermarket`, 190 `discount_chemist`, 35 `middle_east_grocer`, 25 `iranian_grocer` (the pipeline's own plus the curated directory of the curation PR), 100 `printing`, 150 `bicycle_shop` or 250 `op_shop` places — floors under the measured 30 December 2026 yields (2,819 · 165 · 213 · 39 · 31 · 111 · 166 · 275), which sit below the recon's raw Overpass element counts because a POI mapped as both node and way counts twice there and once here |
| Protocol handler | `src/map/protocol.test.ts` | an HTML or 404 answer is not turned into an empty tile |
| Road hierarchy | `tests/e2e/detail.e2e.ts` | at zoom 15 a freeway is not wider than a street, or a street not wider than a lane |
| Transit rendering | `tests/e2e/detail.e2e.ts` | no train line at zoom 12; a missing station label, tram-stop or bus-stop dot at the contract zooms; bus routes drawn with the switch off; any console error |
| Shops and taxi ranks | `tests/e2e/detail.e2e.ts` | no Costco or Panda Mart pin and no market pin within 300 m of their coordinates (§2.7); no fruit and vegetable shop or supermarket dot at zoom 16 in the fixture area; no taxi rank at zoom 16 in the fixture area |
| Coast behaviour | `tests/e2e/detail.e2e.ts` | a screen over the bay logs an error or draws geometry |
| Labels | Playwright measurement | a landmark, station or shopping label overlaps an HTML overlay label; street names overlap overlay labels more than twice per screen |

The three metropolitan gates (shopping count, pinned places, stop counts) read the **published** files; while the fixture is committed (§13) they check the fixture's own expectations instead, so every lane's pull request stays green before Agent A publishes.

## 13. Fixture (committed by the orchestrator)

Thirteen real tiles produced by `build-detail-tiles.mjs` from the Protomaps build of 28 December 2026, written with `--tiles` so that `detail.json.fixture` is `true`:

| Zoom | Tiles | Covers |
|---|---|---|
| 14 | `14788/10053`, `14786/10052`, `14790/10055`, `14792/10049`, `14781/10050` | CBD and Docklands, Footscray, South Yarra, Preston, Ardeer |
| 15 | `29576/20106`, `29577/20106`, `29577/20107`, `29578/20106`, `29573/20105`, `29581/20110`, `29585/20098`, `29563/20101` | Southern Cross and its taxi ranks, Queen Victoria Market, Footscray Market (pinned), Prahran Market (pinned), Panda Mart Preston (pinned), Costco Ardeer (pinned) |

`public/data/shopping.json` beside it holds the fixture's 95 places. The three transit files are the full metropolitan build (≈ 1 MB), so Agent B develops the line layers against real geometry from the start. Agent A replaces all of it with the metropolitan set in Session 2.

Fixture facts the lanes may test against: Southern Cross Station (`station`, named) at about 144.9525, −37.8184; Footscray station; taxi ranks within 300 m of Southern Cross; a fruit and vegetable shop and supermarkets in Footscray (`15/29573/20105`); Queen Victoria Market as a `market`.

## 14. Search index — `public/data/search-index.json`

The search-everything round: the search box offers every named feature on the map, not just suburbs. `scripts/data/build-search-index.mjs` derives the index from the files on disk — the detail tile set of §2, `parks.geojson`, `water.geojson` and `suburbs.geojson` — so it runs after the detail build (`build-all.mjs` orders it there) and needs no network. Its knob is `config/city.json` → `search` (`includeBusStops`, off by default; the `--bus-stops` flag turns bus stops on for one run). The browser fetches it through `fetchDataJson(DATA.searchIndex)` on the **first search focus only** — never on the opening view, which the budget and e2e gates hold to no extra requests — and fails closed to suburb-only search when the file is missing or malformed.

```json
{"v":2,"generated":"<iso>","source":{"id":"urbanica-search-index","title":"Searchable index of every named feature on the Urbanica map — streets, shops, stops, landmarks, parks and water — derived from the detail tile set, parks and water geography products","derivedFrom":["public/data/detail","public/data/parks.geojson","public/data/water.geojson","public/data/suburbs.geojson"],"licence":"ODbL 1.0 (OpenStreetMap contributors) and Vicmap (parks, water, localities)"},"kinds":["freeway","arterial","street","station","tram_stop","taxi_rank","supermarket","discount_chain","market","op_shop","chemist","fruit_veg","cheap_eats","budget_supermarket","discount_chemist","middle_east_grocer","iranian_grocer","printing","bicycle_shop","hospital","library","stadium","museum","zoo","monument","attraction","university","arts_centre","gallery","park","river","canal","basin","water"],"near":["Ardeer","Epping",…],"streets":["Esmond Street","Flinders Street",…],"entries":[["Collins Street",2,144.9612,-37.8167,195],["Costco",7,144.799,-37.7697,284,0,"Costco"]]}
```

- An entry is `[name, kindIndex, lng, lat, nearIndex]` for streets, `[name, kindIndex, lng, lat, nearIndex, streetIndex]` for places, and one field longer (`brand`) for shopping places that carry one: `kinds[kindIndex]` is the entry's kind (the 40 listed — 27 plus the seven Round 4 retail kinds `cheap_eats`, `budget_supermarket`, `discount_chemist`, `middle_east_grocer`, `iranian_grocer`, `printing`, `bicycle_shop` after `fruit_veg`, and the six service kinds `medical_centre`, `bank`, `community_centre`, `budget_gym`, `aquatic_centre`, `government_service` after `bicycle_shop`; 41 with `bus_stop` after `taxi_rank` when the build includes them), `lng`/`lat` the anchor rounded to 4 decimals, `near[nearIndex]` the suburb the anchor lies in (`-1` outside every suburb), `streets[streetIndex]` the nearest labelled street within 500 m of the anchor (`-1` when none — the address line falls back to the suburb alone), and `brand` present only on shopping entries that carry one. Entries sort by `kindIndex`, then `name`.
- Every labelled street segment goes into a 0.01° grid (about 1.1 km); a place's `streetIndex` is the nearest segment's street within 500 m — the address line reads in the Australian form, "shop, street, suburb VIC" (Flinders Street station sits on Flinders Street; Royal Botanic Gardens on Alexandra Avenue).
- Streets are the labelled road kinds only — `freeway`, `arterial`, `street` (lanes and footpaths are never labelled on the map, so their names are not visibly present and not searchable). A street name, normalized for case, hyphen spacing and runs of spaces, is one entry: every tile contributes the midpoint of the longest way of that name weighted by its in-tile metres, the points are greedily clustered at 2 km, and the heaviest cluster's weighted centroid is the anchor (so "Collins Street" lands in the CBD, not beside a namesake lane in a suburb).
- Places (stops, landmarks, shopping) deduplicate by kind, normalized name and a 3-decimal cell, so a feature drawn at zooms 14 and 15 is one entry — the index counts therefore sit below `detail.json`'s raw feature counts (246 stations, 1,120 landmarks, 2,456 shopping places against 341, 1,783 and 2,775 on 30 December 2026). Water and parks keep one entry per name — a river spans hundreds of tiles — with the largest polygon carrying the anchor, and `water.geojson` fills only the names absent from the tile water (Port Phillip Bay and Western Port Bay come from there).

The gate (`scripts/data/data.test.mjs`) fails when:

- `v` is not 2, `streets` is not a distinct array of non-empty names, or `kinds` is not exactly the list above (40 kinds, 41 with `bus_stop` in the stops group when the build includes them);
- an entry is not 5, 6 or 7 fields with the shape above: a non-string name, a `kindIndex` outside `kinds`, coordinates finer than 4 decimals, coordinates outside the detail bbox plus one fringe tile or outside the metropolitan coverage (the Vicmap parks reach beyond the bbox into the Yarra Ranges), a `nearIndex` that is neither `-1` nor an index into `near`, a `streetIndex` on a street entry, a `streetIndex` that is neither `-1` nor an index into `streets` on a place entry, or an empty `brand` or a `brand` on a non-shopping kind;
- a `near` name is not a locality of `suburbs.geojson`, or a name appears twice in `near`;
- a labelled street name the tiles carry is missing from the index, a street name appears twice (streets are deduplicated by name globally), or a water name appears twice;
- a bus stop is listed while `search.includeBusStops` is false;
- the entries are not sorted by `kindIndex`, then `name`;
- for the metropolitan build: fewer than 55,000 entries; fewer than 45,000 streets, 240 stations, 1,100 tram stops, 2,400 shopping places, 1,100 landmarks, 2,000 parks or 700 water entries; fewer than 3,000 street names or 5,000 places with an address street; "Collins Street" outside the CBD box (144.93–144.98 lng, −37.83–−37.80 lat); "Port Phillip Bay" not exactly once; "Flinders Street" not a station at about 144.9665, −37.8184 (±0.001); or fewer than five Costco entries at distinct coordinates, fewer than three of them with an address street; or "Flinders Street" station not on Flinders Street.

While the fixture of §13 is committed, the count and anchor gates are skipped and only the structural gates run (the fixture tiles yield about 3,000 entries; the build's 10,000-entry floor does not apply to a fixture either).
