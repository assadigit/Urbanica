# Data pipeline

Builds the files served from `public/data/`: the geographic products (locality
boundaries, the 31 LGA polygons, the derived metropolitan perimeter, regional
context LGAs, build metadata and the QA report), water, parks, CBD+Southbank
railway stations, CBD+Southbank landmarks, and the map-detail round's
metropolitan sets: OpenStreetMap detail tiles with the shopping index, the
GTFS train, tram and bus lines, the brand-logo sprite and the searchable
index of every named map feature (`orchestrator/CONTRACTS-DETAIL.md`). The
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
node scripts/data/build-detail-tiles.mjs  # detail tiles + shopping index; ~11 s from the cached extract
node scripts/data/build-search-index.mjs  # the detail tiles + geography → search-index.json; ~2 s, after the detail build
node scripts/data/build-transit.mjs       # GTFS line files; ~40 s from the cached zip
node scripts/data/build-shopping-sprite.mjs  # brand-logo sprite from assets/shopping-logos/
# or all at once:
node scripts/data/build-all.mjs
```

Total runtime ~4 minutes. Raw downloads are re-fetched each run; intermediates
go to `/tmp`, nothing large lands in the repo.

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
| `public/data/stations.geojson` | 9 railway stations (Point, properties `{name, class}`): the five CBD classics plus the Metro Tunnel stations (State Library, Town Hall, Anzac, North Melbourne) | 1.4 KB |
| `public/data/landmarks.geojson` | 80 landmark points (Point, properties `{name, class, wikidata?}`): the best-known attractions, museums, galleries, markets, monuments and places of worship in the box | 13 KB raw / 2.2 KB gzipped |
| `public/data/detail/{z}/{x}/{y}.pbf` | 12,446 MVT version 2 tiles at zooms 14 and 15, layers `roads` (with `kind_detail`), `pois` (26 landmark kinds, `station`/`tram_stop`/`bus_stop`/`taxi`, 16 shop kinds), `water`, `landuse` — every tile whose square touches the 31-council perimeter | 42.2 MB total, largest 75,823 B |
| `public/data/detail.json` | tile-set metadata (bounds, zooms, layers, tiles, bytes, largestTileBytes, source, stop counts) in the `detailTilesMeta` shape (`src/core/contracts.ts`) | 2.6 KB |
| `public/data/shopping.json` | the affordable-shopping index: `{generated, categories, stores: [{category, chain, name, kind, lng, lat, suburb}]}` — 1,889 places matched by the rules in `config/city.json` → `shopping`, plus the pinned markets and owner-named chain safeguards | 362 KB |
| `public/data/transit/train-lines.geojson` | 31 train lines: the 18 metropolitan lines (PTV line colours from GTFS `route_color`, operator `Metro`) and the V/Line routes inside the metropolis (operator `V/Line`); properties `{id, name, colour, operator}` | 90 KB |
| `public/data/transit/tram-lines.geojson` | the 24 tram routes, properties `{id, name, colour}` | 47 KB |
| `public/data/transit/bus-lines.geojson` | 540 metropolitan bus routes, properties `{id, name, colour}` | 836 KB |
| `public/data/transit/transit.json` | GTFS build record: release date, licence, line counts, stop counts inside the metropolitan box, file sizes | 1.2 KB |
| `public/sprites/shopping{,@2x}.{json,png}` | the shopping brand-logo sprite (one icon per chain in `config/city.json` → `shopping.chains`, id = the lower-cased chain name with hyphens); placeholder squares until `assets/shopping-logos/<chainId>.png` files arrive | 3.8 KB |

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
- **Streets**: Overpass mirrors were busy/refusing; the pipeline uses the OSM
  main API `/map` endpoint in a 3×4 grid (each cell well under the 50k-node
  limit), 1.2 s sleep between cells.
- **Stations**: the same OSM `/map` grid fetch over the CBD and Southbank box the retired streets build used. Only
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
- **Landmarks**: the same OSM `/map` grid fetch as stations (same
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

## Tile consumption — retired with the CBD street tiles

The CBD-and-Southbank street tiles (`public/data/streets/**`, zooms 13–16)
are **deleted** (brief item 6): the map's street detail comes from the
metropolitan tile set in `public/data/detail/` (see "Detail tiles" below), and
`src/map` no longer reads `/data/streets/*`. `build-streets.mjs` and the
`streets` block of `config/city.json` are gone with them; nothing in the
pipeline references either again.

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
`/data/stations.geojson`; every point sits inside the CBD and Southbank box
(`config.stations.bboxWgs84`, the same box the landmarks cover), so it can
ride the same zoom visibility window the street layer used.

## Landmark consumption (for a later round; no map layer uses it yet)

`public/data/landmarks.geojson` is a plain GeoJSON FeatureCollection of
Points: properties `{name, class, wikidata?}` — `class` is one of
`attraction`, `museum`, `gallery`, `market`, `monument`, `place-of-worship`
(driven by `config.landmarks.classRules`), and `wikidata` is present only
where OSM carries one. Fetch it from `/data/landmarks.geojson`; every point
sits inside the CBD and Southbank box (`config.landmarks.bboxWgs84`, the
same box the stations cover), and there are at most
`config.landmarks.maxFeatures` (80) features.

## Detail tiles, shopping index and transit lines (map-detail round)

`build-detail-tiles.mjs` (knobs: `config/city.json` → `detail` and `shopping`;
contract: `orchestrator/CONTRACTS-DETAIL.md` sections 1–2):

1. Cut the Protomaps daily build (`detail.protomapsBuild`, ODbL) to the
   metropolitan region with `pmtiles extract --region=public/data/metro-boundary.geojson
   --minzoom=12 --maxzoom=15`. The go-pmtiles binary is resolved from
   `$URBANICA_PMTILES_CLI`, the cache dir, `/tmp/pmtiles` or `PATH`, and
   downloaded from the pinned release when none is found; the extract is cached
   under `detail.cacheDir` (`--extract <path>` overrides it). If the Protomaps
   build is unavailable, generate the archive with planetiler from the BBBike
   Melbourne extract instead and pass it with `--extract` — the curation step
   reads any PMTiles archive with the Protomaps `roads`/`pois`/`water`/`landuse`
   layers.
2. Curate each zoom 14–15 tile the extract holds into the contract's four
   layers, keeping only the contract's kinds and properties (roads need
   `kind_detail`; shops and landmarks need a name; bus stops and taxi ranks may
   go unnamed; swimming pools, fountains and reefs are dropped from water).
   Empty tiles are never written — the `urbanica-tiles` protocol handler turns
   the SPA fallback's HTML into an empty tile.
3. Inject the pinned places (`shopping.pinned`) into their zoom-15 tiles,
   replacing same-name points nearby (1300 of 4096 tile units ≈ 325 m).
4. Write `detail.json` (the `detailTilesMeta` shape, plus `counts`, `perZoom`
   and `stopCounts` for the data gates) and `shopping.json` — every named
   affordable place matched by the `shopping.categories` rules from the
   zoom-15 pois, clipped to the metropolitan perimeter, with the locality from
   `suburbs.geojson`. The build fails if a required place or chain is missing
   or below the 1,800 floor.

Measured 29 December 2026 (Protomaps 20261228): 12,446 tiles, 42,154,203
bytes, largest 75,823, in 11 seconds from the cached extract. Stops at zoom
15: 279 stations, 1,825 tram stops, 19,913 bus stops (19,589 named), 73 taxi
ranks.

`build-transit.mjs` (knobs: `transit`; contract section 3): downloads the GTFS
Schedule zip once into `transit.cacheDir`, reads routes/trips/shapes/stops of
the configured feeds (1 V/Line train, 2 metropolitan train, 3 tram, 4
metropolitan bus), drops rail-replacement routes by name, merges metropolitan
train routes that share a long name into one line, keeps every V/Line route
its own feature, simplifies each shape (Douglas-Peucker in metres), clips to
the metropolitan box and de-duplicates segments on a grid of `precision`
decimals. Train colours are the GTFS `route_color` values; tram and bus carry
the contract section 7 tokens. `transit.json` records the GTFS release and the
stop counts the tile gate compares against. Measured 29 December 2026 (feed of
26 December 2026): 31 train / 24 tram / 540 bus lines, 995,561 bytes, 39
seconds.

`build-shopping-sprite.mjs` (contract section 9): packs
`assets/shopping-logos/<chainId>.png` (one per chain, unaltered — placement
and scale only) into `public/sprites/shopping{,@2x}.{json,png}`. Chains
without a logo file get a neutral placeholder square in the chain's stable
slug colour — never a fabricated trademark — and the log names the gap. SVG
logos need a rasteriser dependency that is not approved yet (REQUEST in
`docs/progress/A-TILES.md`); supply PNG files.

## Rent refresh (owner, each quarter — pipeline pending)

The affordability figures are to come from the Homes Victoria "Moving Annual
Rents by Suburb" report (`rent.json`, PLAN section 4.1). The pipeline is not
built yet: the report is an `.xlsx` the owner must download from
https://www.dffh.vic.gov.au/ (the sandbox gets HTTP 403 from that site) and
**attach to an Agent B session**. When the attached report is turned into
`build-rent.mjs`, the tests will pin the file's shape (every key a real
suburb, no zero medians, at least 350 suburbs, five pinned suburbs read
independently) so a bad quarter's file fails `npm test` before it ships.

## Tests

Data gates are split by lane, both run with `npm test` (vitest; no network,
no build):

- `tests/data.test.ts` (Agent E's file; product gates on the shipped files) —
  suburbs carry the `SuburbProps` contract with unique ids and
  `melbourne`/`carlton` present, water/parks are polygon collections; the
  CBD street-tile gates are retired with `public/data/streets/` (REQUEST to
  lane E in docs/progress/A-TILES.md: the `read()` at the describe callback's
  top level runs during collection, so the file fails with ENOENT until its
  "street tiles" describe is deleted).
- `scripts/data/data.test.mjs` (this lane) — what the build owns:
  - `config/city.json` validates against `config/city.schema.json`
    (validator included, no extra dependency) and satisfies semantic
    invariants JSON Schema cannot express (bbox ordering, zoom ordering,
    the canonical 31 metro LGAs and nothing else under `metro`, inner LGAs ⊆
    metro LGAs); the retired knobs (`metro.extraLgasInsideUrbanGrowthBoundary`,
    `metro.bboxWgs84`, `dropBelowAreaM2`, `sources.urbanGrowthArea`, the
    `streets` block, `sources.streets`, `simplify.streetsPercent`) and a 32nd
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
  - sizes: the map-detail contract §6 budgets — every file under 1 MB, at
    most 15,000 files under `public/data/`, the detail set under 70 MB,
    transit under 3 MB, `shopping.json` under 500 KB, zooms 14–15 only under
    `public/data/detail/`.

Tile decode verification offline (not part of `npm test`): the devDependencies
`pbf` and `@mapbox/vector-tile` decode any `.pbf` directly.
