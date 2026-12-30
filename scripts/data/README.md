# Data pipeline

Builds the files served from `public/data/`: the geographic products (locality
boundaries, the 31 LGA polygons, the derived metropolitan perimeter, regional
context LGAs, build metadata and the QA report), water, parks, the
map-detail round's metropolitan sets: OpenStreetMap detail tiles with the
affordable-shopping index, the searchable index of every named map feature
(`orchestrator/CONTRACTS-DETAIL.md`), the GTFS train, tram and bus lines and
the brand-logo sprite. (The CBD-only street tiles, railway stations and
landmarks of the MVP are retired — brief item 6 of the map-detail round:
the metropolitan detail set carries every station and landmark.)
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
| `public/data/detail/{z}/{x}/{y}.pbf` | 12,446 MVT version 2 tiles at zooms 14 and 15, layers `roads` (with `kind_detail`), `pois` (26 landmark kinds, `station`/`tram_stop`/`bus_stop`/`taxi`, 16 shop kinds), `water`, `landuse` — every tile whose square touches the 31-council perimeter | 42.2 MB total, largest 75,823 B |
| `public/data/detail.json` | tile-set metadata (bounds, zooms, layers, tiles, bytes, largestTileBytes, source, stop counts) in the `detailTilesMeta` shape (`src/core/contracts.ts`) | 2.6 KB |
| `public/data/shopping.json` | the affordable-shopping index: `{generated, categories, stores: [{category, chain, name, kind, lng, lat, suburb, pinned}]}` — 1,889 places matched by the rules in `config/city.json` → `shopping`, plus the pinned markets and owner-named chain safeguards; `pinned` is an explicit boolean on every store, `true` exactly on the owner-pinned places (the config pins without a chain: Footscray Market, Prahran Market, any the owner adds — chain safeguards like Costco and Panda Mart stay ordinary entries, owner-named via `chain`) | 400 KB |
| `public/data/search-index.json` | the searchable index of every named map feature (CONTRACTS-DETAIL §14): `{v, generated, source, kinds, near, streets, entries}` — one entry per street name and per deduplicated place, each place with its suburb and nearest labelled street as the address line; derived from the detail tiles plus the parks, water and suburbs products (rebuilt 30 December 2026: 57,592 entries) | 2.6 MB |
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

## Stations and landmarks — retired with the CBD street tiles

The CBD-only `public/data/stations.geojson` and `public/data/landmarks.geojson`
are **deleted** too (brief item 6, second half): Agent B's native station
labels are merged (the station names come from the detail tiles' `pois` layer
— 279 stations across the metropolis, with the landmark kinds beside them), so
`src/map` fetches neither file and no test gates them. `build-stations.mjs`,
`build-landmarks.mjs`, the `stations`/`landmarks` blocks of
`config/city.json` and their schema entries are gone with them; a config
carrying either block is rejected.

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
   `suburbs.geojson`. Every store carries `pinned` (an explicit boolean):
   `true` exactly on the owner-pinned places — the config pins without a
   chain (the pinned markets: Footscray Market, Prahran Market, any the owner
   adds); the chain-safeguard pins (Costco, Panda Mart) are ordinary entries
   whose owner-naming flows through `chain`, so every branch of the chain is
   treated alike. The build fails if a required place or chain is missing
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

## Walkability

`node scripts/data/build-walkability.mjs` builds
`public/data/walkability.json` — the Urbanica Walkability 2026 index
(Urbanica's own measure from open data; not Walk Score or Australian
Urban Observatory data). ABS SA1 sample points (2021 Census
population) are snapped to the OpenStreetMap pedestrian network from
a pinned Protomaps daily build (zoom-15 extract, metropolitan bbox
plus buffer; bump `PROTOMAPS_BUILD` in the script to refresh), with
daily destinations from OSM plus Vicmap Features of Interest,
public-transport frequency from the DTP GTFS Schedule, and
components destinations 45 / connectivity 20 / transport 15 /
density 10 / park 10 under absolute bands (80/65/50/35). Vector-tile
simplification drops junction vertices from straight through-roads,
so the build conflates T-junctions and at-grade crossings back into
the graph (never across bridges or tunnels) before measuring network
distances. Downloads cache in
`node_modules/.cache/urbanica-walkability/` (`--use-cache` reuses the
Vicmap/ABS tables too; `--report` prints the calibration
distribution, extremes and spot checks without writing). A full run
takes a few minutes. Scoring units are pinned in
`scripts/data/walkability.test.mjs`; the shipped file's contract,
coverage and grade/star consistency in
`src/features/walkability.test.tsx`.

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
    `streets` block, `sources.streets`, `simplify.streetsPercent`, the
    `stations` and `landmarks` blocks, `sources.stations`,
    `sources.landmarks`) and a 32nd LGA are rejected by the schema;
  - `scripts/data/geography.test.mjs` — the geographic gates of spec §6.1–§6.3
    on the shipped files: 31 LGAs with the canonical names, the perimeter equals
    the LGA union and is derived from `LGA_POLYGON`, Mitchell and every other
    regional LGA outside active coverage (Wallan outside every polygon;
    Beveridge keeps only its Whittlesea part), every locality centroid inside
    the perimeter, candidate-versus-clip accounting (published + logged slivers
    = intersecting), no blanket minimum area, unique ids, the fringe localities
    present and the regional ones absent, provenance and the independent
    dissolve within tolerance, size budgets, content ids and the 35 inner flags.
  - `parseOsmXml` (the shared OSM XML parser, kept as a tested utility now
    that its builders are retired) pins the shape that displaced a station
    in the first stations build: a self-closing `<node/>` directly before a
    paired `<node>…</node>` must not steal the paired node's tags;
  - the `inner` flags match the SPEC's inner set (the four extra inner
    suburbs present and inner, `suburbId` format, flagship parks present);
  - `shopping.json` carries `pinned` (an explicit boolean on every store):
    exactly the owner-pinned places — the config pins without a chain
    (Footscray Market, Prahran Market, any the owner adds) — are
    `pinned === true`, each exactly once at its checked coordinate;
  - sizes: the map-detail contract §6 budgets — every file under 1 MB, at
    most 15,000 files under `public/data/`, the detail set under 70 MB,
    transit under 3 MB, `shopping.json` under 500 KB, zooms 14–15 only under
    `public/data/detail/`.

Tile decode verification offline (not part of `npm test`): the devDependencies
`pbf` and `@mapbox/vector-tile` decode any `.pbf` directly.
