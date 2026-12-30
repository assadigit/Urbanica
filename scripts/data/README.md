# Data pipeline

Builds the files served from `public/data/`: the geographic products (locality
boundaries, the 31 LGA polygons, the derived metropolitan perimeter, regional
context LGAs, build metadata and the QA report), water, parks, CBD+Southbank
railway stations, CBD+Southbank landmarks, and the map-detail round's
metropolitan sets: OpenStreetMap detail tiles with the shopping index, the
GTFS train, tram and bus lines, and the searchable index of every named map
feature (`orchestrator/CONTRACTS-DETAIL.md`). The
CBD-only street tiles are retired.
The geographic step is owned by Agent A (geography) in the geographic-integrity
pack; the scope it implements is `docs/GEOGRAPHIC-SCOPE.md`. Repeatable —
every knob lives in
[`config/city.json`](../../config/city.json) (described by
[`config/city.schema.json`](../../config/city.schema.json)); the scripts only
contain pipeline logic. All source URLs and licences are also in the config,
and summarised in `public/data/SOURCES.md` (shown to users as credits).

## Run

```bash
npm install                      # mapshaper, geojson-vt, vt-pbf (all in devDependencies)
node scripts/data/build-geography.mjs  # geographic products first: parks clips to this coverage
node scripts/data/build-water.mjs
node scripts/data/build-parks.mjs
node scripts/data/build-stations.mjs   # same OSM grid, railway stations only
node scripts/data/build-landmarks.mjs  # same OSM grid, landmark points only
node scripts/data/build-detail-tiles.mjs  # Protomaps → detail tiles + shopping.json; ~8 min, one HTTP range per tile
node scripts/data/build-search-index.mjs # detail tiles + geography → search-index.json; ~2 s, after the detail build
node scripts/data/build-transit.mjs       # GTFS → transit lines; downloads once into node_modules/.cache, then ~30 s
# or all at once:
node scripts/data/build-all.mjs
```

The geography, water, parks, stations and landmarks steps take about 4 minutes;
the detail build 10–25 minutes depending on the network (8,370 tiles at
`detail.concurrency` 8); the search build decodes every tile the detail build
wrote (~2 s, no network). Raw downloads are re-fetched each run, except the GTFS
zip (cached); intermediates go to `/tmp`, nothing large lands in the repo.

## Outputs

| File | Content | Size when built (28 Dec 2026) |
|---|---|---|
| `public/data/suburbs.geojson` | 546 bounded localities clipped to the 31-LGA coverage: `suburbId`, `name`, `inner` (35 inner) plus Vicmap identity (`localityName`, `gazettedName`, `vicnamesId`, `pfi`, `ufi`); simplified for display (DP 40 m) | 655 KB |
| `public/data/lgas.geojson` | the 31 complete LGA polygons: `lgaId`, `lgaCode`, `name`, `officialName`, `sourceName`, `absCode`, `pfi`, `ufi`; shared borders identical (one DP 25 m pass) | 206 KB |
| `public/data/metro-boundary.geojson` | one feature, the derived perimeter (dissolve of the 31 LGAs): `id: metro-31-lga`, `label`, `derivedFrom`, `lgaCount` | 74 KB |
| `public/data/regional-context-lgas.geojson` | 17 adjoining non-metro LGAs (Mitchell included) as context only, same properties as `lgas.geojson` (DP 100 m) | 137 KB |
| `public/data/metadata.json` | build provenance: definition id, commit, script versions, sources (counts, retrieval and edit dates), bbox, counts, processing, QA status | 11 KB |
| `public/data/qa-report.json` | every gate with its numbers, per-source completeness proofs, logged slivers and partial localities, the independent dissolve comparison, fringe results | 23 KB |
| `public/data/water.geojson` | 932 polygons: bays, rivers, lakes | 817 KB |
| `public/data/parks.geojson` | 2450 park polygons | 787 KB |
| `public/data/detail/{z}/{x}/{y}.pbf` | 8,223 MVT tiles, zooms 14–15, the eight contract layers (`water`, `parks`, `waterway`, `roads`, `rail`, `stops`, `landmarks`, `shopping`); only tiles with a feature are written | 20.1 MB total, max tile 33 KB |
| `public/data/detail.json` | bounds, zooms, layers, tile count, bytes, largest tile, feature counts by layer, kind and zoom, source, `fixture` flag | — |
| `public/data/shopping.json` | every named affordable shopping place inside the metropolis (markets, fruit and vegetable shops, discount chains, op shops, chemists, supermarkets) with stable ids | ~600 KB |
| `public/data/search-index.json` | the searchable index of every named map feature — streets, shops, stops, landmarks, parks and water — as `[name, kindIndex, lng, lat, nearIndex, streetIndex?, brand?]` tuples over 27 kinds, with the `near` suburb names, the `streets` names behind every place's address line and a derived-source block (CONTRACTS-DETAIL §14) | 2.52 MB raw / 0.73 MB gzipped |
| `public/data/transit/{train,tram,bus}-lines.geojson` | one MultiLineString per line (`id`, `name`, `mode`, `operator`, `routes`), simplified and clipped to the metropolitan bbox | 1.1 MB total, max file 915 KB |
| `public/data/transit/transit.json` | provenance (feed date), bounds, line and stop counts, file sizes | 1.3 KB |
| `public/data/stations.geojson` | 9 railway stations (Point, properties `{name, class}`): the five CBD classics plus the Metro Tunnel stations (State Library, Town Hall, Anzac, North Melbourne) | 1.4 KB |
| `public/data/landmarks.geojson` | 80 landmark points (Point, properties `{name, class, wikidata?}`): the best-known attractions, museums, galleries, markets, monuments and places of worship in the box | 13 KB raw / 2.2 KB gzipped |

## How the metro area is defined

**Active coverage is the complete Vicmap Admin property-aligned polygons of the
31 metropolitan LGAs** (`metro.lgaNames` in the config — the only list). The
perimeter is a dissolve of those polygons; the bbox for the locality query is
derived from that dissolve at build time. There is no fixed query envelope, no
extra LGA list and no blanket minimum area any more: Mitchell Shire, the Urban
Growth Boundary, the Metropolitan Planning Levy area and the ABS GCCSA are
never part of the coverage (`docs/GEOGRAPHIC-SCOPE.md`).

`build-geography.mjs` (spec §5.1 order):

1. Query `LGA_POLYGON` by `lga_name IN (...)` **without an envelope**; assert
   exactly 31 features, one per name, valid geometry, stable ids.
2. Project to EPSG:7855 (GDA2020 / MGA zone 55) and dissolve with mapshaper
   `-dissolve` (polygon clipping with repair). Gates: one valid feature; its
   area equals the sum of the 31 LGA areas (no overlaps, no gaps); the bbox is
   the dissolve's bbox.
3. Query `LOCALITY_POLYGON` by that bbox with `resultOffset` paging in
   `OBJECTID` order and a completeness proof: the service count
   (`returnCountOnly`) must equal the features received, `OBJECTID`s must be
   unique across pages and the last page must not carry
   `exceededTransferLimit`. 752 candidates on 2026-12-28.
4. Clip the candidates to the exact dissolve (the bbox was only the fetch
   filter). 567 localities touch the coverage; 21 are numerical slivers
   (effective width 2·area÷perimeter below the 1 m tolerance — sub-resolution
   hairlines along shared borders such as Wallan 37 m² / 0.05 m) and are logged
   one by one in `qa-report.json`; 546 are published, 24 of them partial
   (Little River 37 % inside, Beveridge 34 % — its City of Whittlesea part; its
   Mitchell part is clipped away —, Kinglake West 41 %, …). Gisborne appears
   only as the 0.02 % (15,221 m²) of its polygon that the source places inside
   Hume and Melton.
5. Properties per `CONTRACTS.md` §3.1; `suburbId` rule unchanged, duplicate
   names suffixed in `pfi` order (none on 2026-12-28).
6. Display copy: mapshaper `-simplify dp interval=40 keep-shapes` on the
   projected coordinates (LGAs, perimeter and regional context keep their own
   intervals — 25 m for LGAs so the perimeter stays crisp), one pass per layer
   so shared borders stay identical. Douglas-Peucker can collapse a thin spur
   or drop a tiny detached part at a coarser interval, so the build checks every
   feature: dropped parts are added back at analytical resolution (8), features
   whose boundary would still move more than the interval are simplified again
   at half the interval (2), and only a feature that still collapses is published
   at analytical resolution (1). Measured: maximum displacement 39.998 m (the
   interval), area change +0.0099 %, 0 invalid geometries. The retired
   percentage setting displaced boundaries by up to 1,488 m.
7. Independent reference: the same 31 polygons re-fetched as Esri JSON
   (`f=json`), converted by ring containment, dissolved with the legacy
   arc-merge algorithm (`-dissolve no-repair`): symmetric difference 0 m²,
   boundary displacement 0 m, per-LGA deltas 0, one part and no holes on both
   sides.
8. Gates (33), budgets, then an atomic publish: files are written to a temp
   directory and renamed into `public/data/` only after every gate passes; any
   failure exits non-zero and leaves the previous files untouched.
   `URBANICA_FETCH_LIMIT` is a dry-run test hook: refused when `CI` is set,
   honoured only with `URBANICA_ALLOW_TEST_HOOKS=1`, never publishes.

Measurements are in metres (EPSG:7855); published files are WGS84 rounded to
1e-5° (about 1 m). Display locality edges can cross the display perimeter by up
to the locality simplification interval (40 m) where a locality boundary and the LGA boundary
run together — the analytical geometry does not (the residual outside the
coverage is 0 m²).

Regional context: every LGA not in the list that intersects the coverage bbox
expanded by 0.12° / 0.10° (`geography.regionalMarginDeg`) — 17 on 2026-12-28:
Mitchell, Macedon Ranges, Moorabool, Hepburn, Greater Geelong, Queenscliffe,
Surf Coast, Bass Coast, South Gippsland, Wellington, Latrobe, Baw Baw,
Murrindindi, Mansfield, and the three unincorporated alpine-resort / island
areas. They are context only; none has any area inside the coverage.

## Notes and deviations

- **Parks**: SPEC names the VEAC Open Space Inventory, but its files are only
  distributed via the DEECA Datashare order cart (requires an account login),
  which we cannot automate. Stand-in: Vicmap Features of Interest reserves
  (park, gardens, city square, conservation park, zoo; cemetery excluded to
  match VEAC's scope). Same trust tier, same licence (CC BY 4.0). REQUEST
  logged in `docs/progress/B.md`.
- **Bays**: Vicmap Hydro covers rivers and lakes but not open marine water
  (LGA polygons are land-only). Port Phillip and Western Port polygons come
  from OSM `natural=bay` relations via Nominatim (ODbL).
- **Detail tiles**: `build-detail-tiles.mjs` fetches every tile of
  `detail.bboxWgs84` that touches the metropolitan perimeter at zooms 14 and 15
  (one HTTP range per tile from the Protomaps daily build named by
  `detail.protomapsBuild`), curates each into the eight contract layers through
  the tables in `lib/detail-kinds.mjs`, and re-encodes only the contract's
  properties. Zoom-14 tiles carry no shopping and no stops but stations; the
  shopping layer is clipped to the perimeter; pinned places
  (`shopping.pinned`) are injected and replace same-name features nearby; a poi
  and its polygon label within about 35 m are one feature. Counts in
  `detail.json` come from the layers as written. `--tiles z/x/y,…` writes a
  fixture (see the script header); `--out` writes elsewhere.
- **Search index**: `build-search-index.mjs` derives
  `public/data/search-index.json` from the files on disk — the detail tiles,
  `parks.geojson`, `water.geojson` and `suburbs.geojson` — so it runs after the
  detail build (`build-all.mjs` orders it there). Streets are the labelled
  kinds only (`freeway`, `arterial`, `street`): lanes and footpaths are never
  labelled on the map, so their names are not visibly present and not
  searchable. Each street is one entry per name (normalized case and hyphen
  spacing merge "Diggers Rest-Coimadai Road" with "Diggers Rest - Coimadai
  Road"): per tile the longest way of the name contributes a point weighted by
  its in-tile metres, the points are greedily clustered at 2 km, and the
  heaviest cluster's length-weighted centroid is the anchor — so "Collins
  Street" lands in the CBD, not in a suburb where a namesake lane exists.
  Places (stops, landmarks, shopping) deduplicate by kind, normalized name
  and a 3-decimal (about 100 m) cell, so a feature drawn at both zooms and a
  poi beside its polygon label collapse (this is why the index counts sit
  below `detail.json`'s raw feature counts: 246 stations, 1,120 landmarks,
  2,456 shopping places on 30 December 2026). Water keeps one entry per name —
  a river spans hundreds of tiles — with the largest tile polygon carrying the
  anchor, and `water.geojson` fills only the names the tiles lack (Port
  Phillip Bay, Western Port Bay, the Vicmap lakes). Parks are the largest
  polygon per name. Bus stops are off by default (`search.includeBusStops`;
  `--bus-stops` for one run). Anchors are rounded to 4 decimals (about
  10 m) — an anchor only centres a search result. In fixture mode
  (`detail.json.fixture === true`) the 10,000-entry floor does not apply; the
  fixture tiles yield about 3,000 entries.
- **Transit lines**: `build-transit.mjs` reads GTFS folders 1 and 2 (trains),
  3 (trams) and 4 (buses) of the zip cached under
  `node_modules/.cache/urbanica-gtfs/`, drops rail-replacement routes, merges
  metropolitan train routes by long name, keeps V/Line apart (`operator:
  "vline"`), simplifies (`transit.simplifyM`), clips to `transit.bboxWgs84`
  and de-duplicates shared segments.
- **Refresh (about quarterly)**: bump `detail.protomapsBuild` and
  `detail.protomapsUrl` (and `sources.detail`) to the new build date, rerun
  both builds (`node scripts/data/build-all.mjs --only detail`, then
  `--only transit`), check the new `transit.json.feedDate` against
  `sources.gtfs.title`, open a pull request; `npm test` gates the result and
  the orchestrator updates `public/data/SOURCES.md` if a date changed.
- **Streets**: the CBD-only street tiles are retired by the map-detail round;
  roads now come from the detail tiles.
- **Stations**: the OSM `/map` fetch over the CBD box (the same grid and
  licence as landmarks). Only
  `railway=station` features are kept: nodes become points directly, station
  ways (the CBD stations are mapped as building footprints) become polygon
  centroids. `public_transport=station` without a railway tag is excluded —
  that is the Southern Cross Coach Terminal (buses). Coordinates are rounded
  to the same ~1 m precision as the polygon files.
- **Stations parse fix (29 December 2026)**: the first stations build read
  paired `<node>…</node>` tags with a regex that could attach them to a
  preceding self-closing `<node/>`, relocating the feature to that node's
  coordinates. Exactly one station was hit: North Melbourne was shipped
  ~790 m east of the station (144.951, -37.810 instead of 144.942, -37.808).
  Node and way parsing now lives in `parseOsmXml` in `lib/shared.mjs`, with a
  unit test pinning the failing shape; the rebuilt file moves that one point
  and is byte-identical for the other eight.
- **Landmarks**: same OSM fetch as stations (same grid, same
  licence). Nodes and ways only — relations are not parsed, like the stations
  build; the five relation-only candidates in the box (Arts Centre and Royal
  Exhibition Building multipolygons, a fire-show "attraction", two minor
  sites) are all covered by a nearby node or way, or are events rather than
  places. `railway=station` features are excluded — they have their own layer.
  Features are classed by the ordered `classRules` (first rule wins; specific
  classes before the generic `attraction`), so a marketplace that is also an
  attraction is a market. Same-name same-class features within
  `dedupRadiusM` collapse into one (a site mapped as node and way, or a
  market mapped as several sections). For the `maxFeatures` cap, ranking is:
  `promoteNames` first (headliners OSM carries no wikidata tag for — the
  build fails loudly if one disappears from the data), then the ordered
  `rankTags` (wikidata, then wikipedia — a linked article is the same
  notability signal), then name. **Known data gap**: the State Library
  building (way 22820458, "State Library Victoria") carries only
  `amenity=library` — not one of the six landmark classes — so the library
  appears through its La Trobe Reading Room (`tourism=attraction`), the
  attraction OSM actually gives it. REQUEST logged in `docs/progress/B.md`.
- **Shared borders**: suburbs, LGAs and regional LGAs are each simplified in
  one mapshaper pass, so adjacent polygons of the same layer share identical
  border vertices.
- **Parks and water** clip to envelopes and thresholds of their own
  (`water.bboxWgs84`, `water.minAreaM2`, `parks.*`); parks are clipped to the
  31-LGA coverage (dissolved from `LGA_POLYGON`), so the next parks rebuild
  drops only reserves that lay inside the retired Mitchell ∩ GAIC area.

## Detail tile consumption (for Agent B)

```js
maplibregl.addProtocol("urbanica-tiles", handler); // src/map/protocol.ts (CONTRACTS-DETAIL §9)
// source: { type: "vector", tiles: ["urbanica-tiles://detail/{z}/{x}/{y}.pbf"],
//           minzoom: 14, maxzoom: 15, bounds: detail.json.bounds }
```

Read `public/data/detail.json` first and add the source and layers only when it
arrives (fail-closed). Only tiles with a feature exist: on the deployed site the
SPA fallback answers a missing `.pbf` with 200 HTML, so the protocol handler
must turn a non-tile answer into an empty tile. Zoom 16 overzooms the zoom-15
tiles. `npm test` decodes every committed tile against the contract's tables.

## Transit line consumption (for Agent B)

Fetch `/data/transit/train-lines.geojson` and `tram-lines.geojson` lazily
(zoom ≥ 11 and ≥ 12.5), `bus-lines.geojson` from zoom ≥ 14.5 with the legend
switch on; never on the opening view. `transit.json` is not fetched by the
browser; it exists for the gate and the credits.

## search-index.json consumption (for Agent B/C)

`public/data/search-index.json` (CONTRACTS-DETAIL §14) is the
search-everything index: `{v, generated, source, kinds, near, entries}` with
one `[name, kindIndex, lng, lat, nearIndex, brand?]` tuple per named feature
(56,086 entries on 30 December 2026). Fetch it through
`fetchDataJson(DATA.searchIndex)` on the **first search focus only** — never at
page load: the budget and e2e gates assert the opening view requests nothing
extra — and fail closed: a missing or malformed file leaves the search box at
suburb-only search. `kinds[kindIndex]` is the entry's kind, `near[nearIndex]`
the suburb its anchor lies in (`-1` outside every suburb), and the sixth field
is a brand, present on shopping entries only. Coordinates are 4-decimal
degrees.

## Station consumption (for Agent C)

`public/data/stations.geojson` is a plain GeoJSON FeatureCollection of
Points: properties `{name, class}` (class is always `"station"` today —
`config.stations.railwayValues` drives it). Fetch it from
`/data/stations.geojson`; every point sits inside the CBD and Southbank
box (`config.stations.bboxWgs84`).

## Landmark consumption (for a later round; no map layer uses it yet)

`public/data/landmarks.geojson` is a plain GeoJSON FeatureCollection of
Points: properties `{name, class, wikidata?}` — `class` is one of
`attraction`, `museum`, `gallery`, `market`, `monument`, `place-of-worship`
(driven by `config.landmarks.classRules`), and `wikidata` is present only
where OSM carries one. Fetch it from `/data/landmarks.geojson`; every point
sits inside the CBD and Southbank box (`config.landmarks.bboxWgs84`), and
there are at most
`config.landmarks.maxFeatures` (80) features.

## Rent refresh (owner, each quarter — pipeline pending)

The affordability figures are to come from the Homes Victoria "Moving Annual
Rents by Suburb" report (`rent.json`, PLAN section 4.1). The pipeline is not
built yet: the report is an `.xlsx` the owner must download from
https://www.dffh.vic.gov.au/ (the sandbox gets HTTP 403 from that site) and
**attach to an Agent B session**. When the attached report is turned into
`build-rent.mjs`, the tests will pin the file's shape (every key a real
suburb, no zero medians, at least 350 suburbs, five pinned suburbs read
independently) so a bad quarter's file fails `npm test` before it ships.

## Socio-economic profile (SEIFA)

`node scripts/data/build-seifa.mjs` builds `public/data/seifa.json` from the
ABS SEIFA 2021 IRSAD web service (Suburbs and Localities): Victorian SAL rows
joined to suburbIds by normalised name, two council-suffix overrides, suburbs
with no ABS score listed as `missing` (533 of 546 covered at build time).

## Land-use character

`node scripts/data/build-land-use.mjs` builds `public/data/land-use.json`
from Vicmap Planning PLAN_ZONE (CC BY 4.0, weekly): every zone polygon in
the 31 metropolitan LGAs plus the Port of Melbourne scheme is mapped to a
character category (the script fails on an unmapped zone code) and
intersected with `suburbs.geojson` by mapshaper union in EPSG:7855.
Mixed-use/precinct zones split 50/50 residential/commercial; unzoned land
counts as other. The raw download caches in
`node_modules/.cache/urbanica-land-use/` (`--use-cache` reuses it; a plain
run re-downloads). Fetch Esri JSON, not GeoJSON: the service's GeoJSON
conversion turns holes into filled parts for some polygons.

## Tests

Data gates are split by lane, both run with `npm test` (vitest; no network,
no build):

- `tests/data.test.ts` (Agent A) — the product gates on the shipped files:
  suburbs carry the `SuburbProps` contract with unique ids and
  `melbourne`/`carlton` present, water/parks are polygon collections, each
  file under 25 MiB.
- `scripts/data/data.test.mjs` (this lane) — what the build owns:
  - `config/city.json` validates against `config/city.schema.json`
    (validator included, no extra dependency) and satisfies semantic
    invariants JSON Schema cannot express (bbox ordering, zoom ordering,
    the canonical 31 metro LGAs and nothing else under `metro`, inner LGAs ⊆
    metro LGAs); the retired knobs (`metro.extraLgasInsideUrbanGrowthBoundary`,
    `metro.bboxWgs84`, `dropBelowAreaM2`, `sources.urbanGrowthArea`) and a 32nd
    LGA are rejected by the schema;
  - `scripts/data/geography.test.mjs` — the geographic gates of spec §6.1–§6.3
    on the shipped files: 31 LGAs with the canonical names, the perimeter equals
    the LGA union and is derived from `LGA_POLYGON`, Mitchell and every other
    regional LGA outside active coverage (Wallan outside every polygon;
    Beveridge keeps only its Whittlesea part), every locality centroid inside
    the perimeter, candidate-versus-clip accounting (published + logged slivers
    = intersecting), no blanket minimum area, unique ids, the fringe localities
    present and the regional ones absent, provenance and the independent
    dissolve within tolerance, size budgets, content ids and the 35 inner flags.
  - `parseOsmXml` (the shared OSM XML parser) pins the shape that
    displaced a station in the first stations build: a self-closing
    `<node/>` directly before a paired `<node>…</node>` must not steal
    the paired node's tags;
  - the `inner` flags match the SPEC's inner set (the four extra inner
    suburbs present and inner, `suburbId` format, flagship parks present),
    the five CBD railway stations are pinned in `stations.geojson`, and
    the confirmed landmarks (Queen Victoria Market, Royal Exhibition
    Building, La Trobe Reading Room) plus every promoted headliner are
    pinned in `landmarks.geojson`;
  - sizes: every file under 5 MiB and the whole `public/data` directory
    under 25 MiB;
  - **detail tiles (CONTRACTS-DETAIL §2, §12)**: every committed tile decodes;
    only the contract's layers, properties, kinds and geometry types appear,
    as non-empty strings; every landmark, shopping feature and station is
    named; every `discount_chain` carries a configured brand; only zooms 14 and
    15 exist; zoom-14 tiles carry no shopping and no stops but stations;
    `detail.json` tiles, bytes, largest tile and counts equal the files;
    budgets (under 70 MB, no file over 1 MB, under 15,000 data files);
  - **transit lines (§3)**: at least 18 train, 24 tram and 500 bus lines; no
    rail-replacement route or `ptv` operator in the train file; the contract's
    feature shape; every coordinate inside `transit.json.bounds`; file sizes
    and counts equal the files; the station count within 10 % of the GTFS feed;
  - **shopping index (§4)**: every pinned place within 300 m, every required
    name present, every place inside the metropolitan perimeter, and at least
    1,800 places for the metropolitan build (the fixture checks its own
    expectations);
  - **search index (§14)**: the shape (v1, the contract's kinds in order,
    4-decimal anchors inside the detail reach, nearIndex a real locality,
    brand only on shopping kinds, the kind-then-name sort), every labelled
    street name the tiles carry indexed exactly once, water names once, no
    bus stops by default, and for the metropolitan build every class at scale
    (55,000+ entries, 45,000+ streets, 2,000+ parks, five Costcos at distinct
    coordinates, Collins Street in the CBD box, Port Phillip Bay exactly once,
    Flinders Street station at its coordinates).

Tile decode verification offline (not part of `npm test`): the devDependencies
`pbf` and `@mapbox/vector-tile` decode any `.pbf` directly.
