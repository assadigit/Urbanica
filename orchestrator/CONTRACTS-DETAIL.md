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
| `pois` properties | `name` (optional for `bus_stop`, `taxi` and the facility kinds below), `kind`, `min_zoom` |
| Kinds written to `pois` | the landmark kinds of section 2; `station`, `tram_stop`, `bus_stop`, `taxi`; the shop kinds `supermarket`, `grocery`, `convenience`, `greengrocer`, `farm`, `marketplace`, `market`, `department_store`, `variety_store`, `wholesale`, `second_hand`, `charity`, `pharmacy`, `chemist`, `doityourself`, `houseware` (shop kinds always with a name). **Amended 31 December 2026, REQUEST 1 ruled YES by the owner** (the Round 4 port, docs/ROUND-4-NEWCOMER-PLACES.md §7): the service kinds `fast_food`, `clinic`, `doctors`, `bank`, `community_centre`, `social_centre`, `fitness_centre`, `sports_centre`, `bicycle` (named); the facility kinds `bicycle_repair_station`, `fitness_station`, `bbq`, `picnic_site` (name optional — most BBQs and outdoor gyms are nameless); and the Round 4 rule kinds `food_court`, `copyshop`, `print_shop`, `deli`, `butcher`, `bakery`, `seafood`, `frozen_food`, `clothes`, `stationery`, `furniture`, `op_shop` (named; the round doc §7 rules need them — cheap eats' food courts, printing's copy shops, the grocer and op-shop matching). The classification rules, their guards and the measured gate calibrations live in the round doc §7 and the preserved branches (`feature/round4-a-retail` #101, `-b-services` #105, `-c-curated` #106). |
| `water` properties | `kind`, `name`, `min_zoom` |
| `landuse` properties | `kind` ∈ {`park`, `garden`, `playground`, `nature_reserve`, `zoo`, `beach`}; optional `name`, `min_zoom`. **Amended 31 December 2026 (REQUEST 1):** `beach` joins the list — the nameless `natural=beach` polygons drawn with a sand fill from zoom 14 (scenery, not points of interest) |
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

`public/data/shopping.json` is written by the tile build: `{ generated, categories: [...], stores: [{ category, chain, name, kind, lng, lat, suburb, pinned }] }` — 1,889 places in the published set, 400 KB; `pinned` (boolean, Agent A's REQUEST 1) marks the owner-pinned markets, and B's layer reads it (REQUEST 2). Amended at the release merge (`spike/affordable-shopping-index.json` delivered with the feasibility study; the matching rules are in `spike/spike-shopping-index.cjs`). Places are matched by name and shop kind against the tile points of interest with the rules in `config/city.json` → `shopping`. Entries in `config/city.json` → `shopping.pinned` carry a name, coordinates and a source URL with the date checked; the build fails if a pinned place is missing. OpenStreetMap records Footscray Market only as a greengrocer and does not record Prahran Market as a market, which is why pinned markets exist.

**Amended 31 December 2026 (REQUEST 1 ruled YES, the Round 4 port):** the shopping index gains the newcomer retail categories of round doc §7 — `cheap eats` (fast food and food courts), `middle eastern grocer` and `iranian grocer` (name-keyword matching on the grocer kinds, Iranian word-boundary-safe, never bare `ir[ao]n`, "saffron" curated-only), `printing` (copy shops, print shops, Officeworks), `bicycle shop` — the op-shop chain list with the church/school guard (`notName` on the recovery rules), the discount chains Best & Less, Cheap as Chips, Dimmeys, Miniso, Typo, and the discount-chemist brands PharmaSave and Discount Drug Stores. The curated Iranian groceries (27) join the index as `pinned: true` entries injected from the SAME config array `newcomer.json` publishes from (integrate, don't duplicate): the index counts the full category (31 places), and the shopping layer skips pinned Iranian grocers because the newcomer layer already draws them — every place draws once. ALDI and Foodworks stay in their established categories (`discount supermarket`, `other supermarket chain`): the §7 budget-supermarket floor (165) is their combined count.

`public/data/services.json` (added 31 December 2026, REQUEST 1): the everyday-services index, written by the tile build beside shopping.json from a source-side scan (the classification reads `kind_detail` on `sports_centre` — a source property the published pois layer does not carry): `{ generated, categories: [...], places: [{ category, chain, kind, name, lng, lat, suburb, pinned }] }` — the shopping store's shape exactly, `chain` null and `pinned` false throughout (the curated government service sites stay in `newcomer.json`, drawn by the newcomer layer). Kinds: `medical_centre` (pois `clinic` + `doctors`, named), `bank`, `community_centre` (`community_centre` + `social_centre`), `budget_gym` (`fitness_centre` named for a budget-gym chain: Anytime, Jetts, Snap, F45, Zap, Revo, Club Lime), `aquatic_centre` (`sports_centre` with `kind_detail` swimming). The label says "medical centre", never "bulk billing" (round doc §5). Knobs in `config/city.json` → `services`.
| `public/data/search-index.json` | A | The searchable index of every named feature on the map — streets, shops, stops, landmarks, parks and water (§14). |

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
- Layer ids, bottom-up: `detail-park`, `detail-water`, `detail-highway-casing`, `detail-highway`, `detail-major-casing`, `detail-major`, `detail-minor-casing`, `detail-minor`, `detail-lane`, `detail-path`, `detail-rail`, `detail-tram-track`, `transit-bus-line`, `transit-tram-line`, `transit-train-casing`, `transit-train-line`, `transit-train-line-vline`, `detail-road-name-major`, `detail-road-name-minor`, `detail-stop-bus`, `detail-stop-tram`, `detail-taxi`, `detail-taxi-label`, `detail-stop-tram-label`, `detail-stop-station`, `transit-station-label`, `detail-landmark-dot`, `detail-landmark-label`, `detail-shopping-dot`, `detail-shopping-label`. (`transit-train-line-vline`, added 2026-12-30 answering B's REQUEST §7.1: MapLibre's `line-dasharray` cannot be data-driven, so the V/Line dashed 4 / 3 rule of §7 is its own layer — `transit-train-line` filters `operator ≠ "V/Line"`, `transit-train-line-vline` filters `operator = "V/Line"`. `detail-taxi-label`, added 2026-12-30 answering B's Session-2 REQUEST: a circle layer cannot carry the taxi rank's name, so the label is its own layer beside `detail-taxi`. **Amended 31 December 2026, REQUEST 1:** `detail-beach` joins the surface fills (`detail-park`, `detail-beach`, `detail-water` — sand beside the park green, from zoom 14); `detail-newcomer-dot`/`-label` (the curated pins, PR #116) and then `detail-services-dot`/`detail-services-label` (the services index, zoom 15.0/15.6) follow the shopping pair, and the nameless facility dots `detail-bbq-dot`, `detail-outdoor-gym-dot`, `detail-bicycle-repair-dot`, `detail-picnic-site-dot` (from zoom 15) sit on top of the detail overlays, under the boundary outlines.)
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
| `public/data/shopping.json` | 1.5 MB (amendment of 31 December 2026, the REQUEST-1 port: the owner's ruling lands the Round 4 newcomer retail kinds in the index, growing it from 1,889 to ~5,200 places; still one lazy fetch off the opening view, gzipped on the wire) |
| `public/data/services.json` | 600 KB (added 31 December 2026, REQUEST 1) |
| `public/sprites/shopping.*` | 150 KB |
| Largest file under `public/data/` | 1 MB — `search-index.json` (§14, one generated file) excepted at 3 MB and `shopping.json` at 1.5 MB (amendments of the round's release merge and the REQUEST-1 port; the 1 MB row was written for the many small tile files) |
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
| `services` (added 31 December 2026, REQUEST 1) | Essential services | services | `detail-services-dot`, `detail-services-label` | on |
| `facilities` (added 31 December 2026, REQUEST 1) | Free facilities | facilities | `detail-bbq-dot`, `detail-outdoor-gym-dot`, `detail-bicycle-repair-dot`, `detail-picnic-site-dot` | on |

Store (`src/core/store.ts`, orchestrator-owned, Session 0): `overlays: { streets, transit, bus, shopping, landmarks, parks, taxi }` (booleans). Agent C's rows write the flags; Agent B applies them to the group's layers' MapLibre `visibility` — baked into the rebuilt style, which the diffed `setStyle` applies atomically (reworded 2026-12-30 answering B's REQUEST §7.2: a diffed `setStyle` between toggles would revert imperative `setLayoutProperty` changes) — and lazy-loads the transit line files only when `transit` is on (`bus-lines.geojson` only when `bus` is on). Each row is a real `input[type=checkbox]` with a label, 44 px target, keyboard-operable, reduced-motion respected for the fade.

**Brand logos (owner decision, 29 December 2026).** Supermarket and chain branches are drawn with the chain's own logo, never a text label "affordable", and only while the `shopping` overlay is on. Logo files live in `assets/shopping-logos/<chainId>.svg|png` (one per chain id in `config/city.json`), used unaltered and only to identify the chain at its real locations (trademark nominative use; no endorsement implied). Agent A's `scripts/data/build-shopping-sprite.mjs` packs them into `public/sprites/shopping.{json,png}` and `shopping@2x.{json,png}` (budget 150 KB); the style declares the sprite alongside any existing one (MapLibre accepts a sprite array). Chains without a logo file fall back to the class dot.

## 14. Search index — `public/data/search-index.json`

*(Added in the round's release merge: the search-everything round shipped this contract section on `main` while the map-detail round ran in parallel. The section is carried over verbatim below; where it cites the old round's sections, the round's own numbering applies — the detail tile set of §1, the fixture of §8. The index is rebuilt against THIS round's published set (12,446 tiles) before release, and the count floors are recalibrated to it, recorded in the merge commit.)*

The search-everything round: the search box offers every named feature on the map, not just suburbs. `scripts/data/build-search-index.mjs` derives the index from the files on disk — the detail tile set of §1, `shopping.json`, `services.json`, `newcomer.json`, `parks.geojson`, `water.geojson` and `suburbs.geojson` — so it runs after the detail build (`build-all.mjs` orders it there) and needs no network. **Amended 31 December 2026, REQUEST 2 (owner-authorised):** the Round 4 places join the index — the grown shopping index's newcomer retail kinds (`cheap_eats`, `middle_eastern_grocer`, `iranian_grocer`, `printing`, `bicycle_shop`), the everyday services (`medical_centre`, `bank`, `community_centre`, `budget_gym`, `aquatic_centre`) and the curated newcomer directory's `government_service` centres (its Iranian groceries dedup against shopping.json's pinned copies of the same places); an unmapped category in any of the three indexes fails the build loudly. The same amendment heals the metropolitan-floors defect: the gate's `metropolitan` flag read a `fixture` field the release build never writes, so the floors were structurally skipped — it now tests `detail.json`'s tile count (> 1,000), as this file's other full-set gates do, and the floors actually run. The landmarks floor stays 1,100, now counted over the full §2 landmark vocabulary it was calibrated against (measured 1,598; the original ten kinds alone sum to 889). Three vocabulary kinds (`landmark`, `lighthouse`, `botanical_garden`) yield zero entries on the current tile set and are exempt from the every-kind-used gate until a tile build carries them. Its knob is `config/city.json` → `search` (`includeBusStops`, off by default; the `--bus-stops` flag turns bus stops on for one run). The browser fetches it through `fetchDataJson(DATA.searchIndex)` on the **first search focus only** — never on the opening view, which the budget and e2e gates hold to no extra requests — and fails closed to suburb-only search when the file is missing or malformed.

```json
{"v":2,"generated":"<iso>","source":{"id":"urbanica-search-index","title":"Searchable index of every named feature on the Urbanica map — streets, shops, stops, landmarks, parks and water — derived from the detail tile set, parks and water geography products","derivedFrom":["public/data/detail","public/data/shopping.json","public/data/services.json","public/data/newcomer.json","public/data/parks.geojson","public/data/water.geojson","public/data/suburbs.geojson"],"licence":"ODbL 1.0 (OpenStreetMap contributors) and Vicmap (parks, water, localities)"},"kinds":["freeway","arterial","street","station","tram_stop","taxi_rank","supermarket","discount_chain","market","op_shop","chemist","fruit_veg","cheap_eats","middle_eastern_grocer","iranian_grocer","printing","bicycle_shop","medical_centre","bank","community_centre","budget_gym","aquatic_centre","government_service","hospital","library","stadium","museum","zoo","monument","attraction","university","arts_centre","gallery","theatre","memorial","college","townhall","bus_station","ferry_terminal","aerodrome","winery","landmark","lighthouse","botanical_garden","casino","conference_centre","exhibition_centre","aquarium","park","river","canal","basin","water"],"near":["Ardeer","Epping",…],"streets":["Esmond Street","Flinders Street",…],"entries":[["Collins Street",2,144.9612,-37.8167,195],["Costco",7,144.799,-37.7697,284,0,"Costco"]]}
```

- An entry is `[name, kindIndex, lng, lat, nearIndex]` for streets, `[name, kindIndex, lng, lat, nearIndex, streetIndex]` for places, and one field longer (`brand`) for shopping places that carry one: `kinds[kindIndex]` is the entry's kind (the 53 listed; 54 with `bus_stop` after `taxi_rank` when the build includes them), `lng`/`lat` the anchor rounded to 4 decimals, `near[nearIndex]` the suburb the anchor lies in (`-1` outside every suburb), `streets[streetIndex]` the nearest labelled street within 500 m of the anchor (`-1` when none — the address line falls back to the suburb alone), and `brand` present only on shopping entries that carry one. Entries sort by `kindIndex`, then `name`.
- Every labelled street segment goes into a 0.01° grid (about 1.1 km); a place's `streetIndex` is the nearest segment's street within 500 m — the address line reads in the Australian form, "shop, street, suburb VIC" (Flinders Street station sits on Flinders Street; Royal Botanic Gardens on Alexandra Avenue).
- Streets are the labelled road kinds only — `freeway`, `arterial`, `street` (lanes and footpaths are never labelled on the map, so their names are not visibly present and not searchable). A street name, normalized for case, hyphen spacing and runs of spaces, is one entry: every tile contributes the midpoint of the longest way of that name weighted by its in-tile metres, the points are greedily clustered at 2 km, and the heaviest cluster's weighted centroid is the anchor (so "Collins Street" lands in the CBD, not beside a namesake lane in a suburb).
- Places (stops, landmarks, shopping) deduplicate by kind, normalized name and a 3-decimal cell, so a feature drawn at zooms 14 and 15 is one entry — the index counts therefore sit below `detail.json`'s raw feature counts (246 stations, 1,120 landmarks, 2,456 shopping places against 341, 1,783 and 2,775 on 30 December 2026). Water and parks keep one entry per name — a river spans hundreds of tiles — with the largest polygon carrying the anchor, and `water.geojson` fills only the names absent from the tile water (Port Phillip Bay and Western Port Bay come from there).

The gate (`scripts/data/data.test.mjs`) fails when:

- `v` is not 2, `streets` is not a distinct array of non-empty names, or `kinds` is not exactly the list above (54 with `bus_stop` in the stops group when the build includes them);
- an entry is not 5, 6 or 7 fields with the shape above: a non-string name, a `kindIndex` outside `kinds`, coordinates finer than 4 decimals, coordinates outside the detail bbox plus one fringe tile or outside the metropolitan coverage (the Vicmap parks reach beyond the bbox into the Yarra Ranges), a `nearIndex` that is neither `-1` nor an index into `near`, a `streetIndex` on a street entry, a `streetIndex` that is neither `-1` nor an index into `streets` on a place entry, or an empty `brand` or a `brand` on a non-shopping kind;
- a `near` name is not a locality of `suburbs.geojson`, or a name appears twice in `near`;
- a labelled street name the tiles carry is missing from the index, a street name appears twice (streets are deduplicated by name globally), or a water name appears twice;
- a bus stop is listed while `search.includeBusStops` is false;
- the entries are not sorted by `kindIndex`, then `name`;
- for the metropolitan build: fewer than 60,000 entries; fewer than 45,000 streets, 240 stations, 1,100 tram stops, 4,900 shopping places (2,700 of them cheap eats, 28 Iranian grocers), 2,200 everyday services (1,050 of them medical centres), 15 government service centres, 1,100 landmarks (the full §2 vocabulary), 2,000 parks or 700 water entries; fewer than 4,000 street names or 12,000 places with an address street; "Collins Street" outside the CBD box (144.93–144.98 lng, −37.83–−37.80 lat); "Port Phillip Bay" not exactly once; "Flinders Street" not a station at about 144.9665, −37.8184 (±0.001); or fewer than four Costco entries at distinct coordinates, fewer than three of them with an address street; or "Flinders Street" station not on Flinders Street.

While the fixture of contract §8 is committed, the count and anchor gates are skipped and only the structural gates run (the fixture tiles yield about 3,000 entries; the build's 10,000-entry floor does not apply to a fixture either). Floors recalibrated to the round's published set in the release merge — see the header note.
