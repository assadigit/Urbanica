# Data pipeline (Agent B)

Builds the files served from `public/data/`: suburb boundaries, water, parks,
CBD+Southbank street tiles, CBD+Southbank railway stations, and
CBD+Southbank landmarks. Repeatable —
every knob lives in
[`config/city.json`](../../config/city.json) (described by
[`config/city.schema.json`](../../config/city.schema.json)); the scripts only
contain pipeline logic. All source URLs and licences are also in the config,
and summarised in `public/data/SOURCES.md` (shown to users as credits).

## Run

```bash
npm install                      # mapshaper, geojson-vt, vt-pbf (all in devDependencies)
node scripts/data/build-suburbs.mjs    # boundaries first: others depend on these
node scripts/data/build-water.mjs
node scripts/data/build-parks.mjs
node scripts/data/build-streets.mjs     # OSM grid fetch; ~40 s; be gentle, it sleeps
node scripts/data/build-stations.mjs   # same OSM grid, railway stations only
node scripts/data/build-landmarks.mjs  # same OSM grid, landmark points only
# or all at once:
node scripts/data/build-all.mjs
```

Total runtime ~4 minutes. Raw downloads are re-fetched each run; intermediates
go to `/tmp`, nothing large lands in the repo.

## Outputs

| File | Content | Size when built (28 Dec 2026) |
|---|---|---|
| `public/data/suburbs.geojson` | 489 metro localities: `suburbId`, `name`, `inner` (35 inner) | 429 KB |
| `public/data/water.geojson` | 932 polygons: bays, rivers, lakes | 817 KB |
| `public/data/parks.geojson` | 2450 park polygons | 787 KB |
| `public/data/streets/{z}/{x}/{y}.pbf` | 102 MVT tiles, zooms 13–16, layer `streets` | 1.1 MB total, max tile 113 KB |
| `public/data/streets/metadata.json` | bounds, zooms, tile count, bytes, date | — |
| `public/data/stations.geojson` | 9 railway stations (Point, properties `{name, class}`): the five CBD classics plus the Metro Tunnel stations (State Library, Town Hall, Anzac, North Melbourne) | 1.4 KB |
| `public/data/landmarks.geojson` | 80 landmark points (Point, properties `{name, class, wikidata?}`): the best-known attractions, museums, galleries, markets, monuments and places of worship in the box | 13 KB raw / 2.2 KB gzipped |

## How the metro area is defined

31 metropolitan LGAs (list in the config) plus the part of Mitchell Shire inside
the urban growth boundary, taken as the Mitchell part of the GAIC growth
corridor polygons (Vicmap Planning PLAN_UGA, `zone_code='GAIC'` — GAIC land is
by definition inside the Melbourne UGB). Localities are clipped to that area;
the northernmost surviving suburb is Whittlesea; Beveridge is in, Kilmore,
Seymour and Wallan are out.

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
- **Stations**: same OSM fetch as streets (same grid, same licence). Only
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
- **Landmarks**: same OSM fetch as streets and stations (same grid, same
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
- **Shared borders**: all suburbs are simplified in one mapshaper pass, so
  adjacent suburbs share identical border vertices (verified for
  melbourne/carlton, carlton/parkville, richmond/abbotsford,
  southbank/south-wharf).

## Tile consumption (for Agent C)

```js
new maplibregl.VectorTileSource({
  tiles: ["/data/streets/{z}/{x}/{y}.pbf"],
  minzoom: 13, maxzoom: 16, // overzoom above 16
  // source-layer: "streets"; feature properties: { name: string, class: string }
});
```

**Set `bounds` from `metadata.json`** (same directory). On the deployed site
the SPA fallback (`not_found_handling: single-page-application`) answers every
unknown path — including a missing `.pbf` — with **200 HTML**, not 404, which
MapLibre cannot parse. Inside bounds × zooms every tile therefore exists by
construction: the build script writes all of them, empty ones included.
`npm test` pins that to the committed files (see below). Local `vite preview`
differs: it answers 404 for missing files, so test serving on the deployed
site or with the SPA fallback enabled.

## Station consumption (for Agent C)

`public/data/stations.geojson` is a plain GeoJSON FeatureCollection of
Points: properties `{name, class}` (class is always `"station"` today —
`config.stations.railwayValues` drives it). Fetch it from
`/data/stations.geojson`; every point sits inside the streets
`metadata.json` bounds box, so it can ride the same zoom visibility window
as the street layer.

## Landmark consumption (for a later round; no map layer uses it yet)

`public/data/landmarks.geojson` is a plain GeoJSON FeatureCollection of
Points: properties `{name, class, wikidata?}` — `class` is one of
`attraction`, `museum`, `gallery`, `market`, `monument`, `place-of-worship`
(driven by `config.landmarks.classRules`), and `wikidata` is present only
where OSM carries one. Fetch it from `/data/landmarks.geojson`; every point
sits inside the streets `metadata.json` bounds box (the same CBD and
Southbank detail area), and there are at most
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

## Tests

Data gates are split by lane, both run with `npm test` (vitest; no network,
no build):

- `tests/data.test.ts` (Agent A) — the product gates on the shipped files:
  suburbs carry the `SuburbProps` contract with unique ids and
  `melbourne`/`carlton` present, water/parks are polygon collections, every
  street tile decodes with the `streets` source layer, metadata matches the
  tiles on disk, each file under 25 MiB.
- `scripts/data/data.test.mjs` (this lane) — what the build owns:
  - `config/city.json` validates against `config/city.schema.json`
    (validator included, no extra dependency) and satisfies semantic
    invariants JSON Schema cannot express (bbox ordering, zoom ordering,
    31 metro LGAs + Mitchell, inner LGAs ⊆ metro LGAs);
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
  - **streets serving: every tile within `metadata.json` bounds × zooms
    exists** — a missing tile would get the SPA fallback's 200 HTML, which
    MapLibre cannot parse. A's decode test only sees tiles that exist, so
    this coverage check is the guard against the builder ever skipping one.

Tile decode verification offline (not part of `npm test`): the devDependencies
`pbf` and `@mapbox/vector-tile` decode any `.pbf` directly.
