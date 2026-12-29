# Proof-of-concept scripts (from the feasibility study)

These scripts produced the numbers in `01-feasibility-study.md`. They are starting points for Agent A's `scripts/data/build-detail-tiles.mjs`, not finished build tools.

## `count-metro-tiles.mjs`

Counts the Web-Mercator tiles that touch the metropolitan boundary, per zoom.

    node count-metro-tiles.mjs <path/to>/public/data/metro-boundary.geojson 12 17

Result on 29 December 2026: zoom 14 → 2,575 tiles, zoom 15 → 9,919, zoom 16 → 38,858, zoom 17 → 153,621.

## `spike-curate-tiles.cjs`

Turns a Protomaps extract into the curated tile set (roads, landmarks, water; zooms 14 and 15) and reports sizes and inventories. Needs a scratch install of `pmtiles`, `@mapbox/vector-tile`, `pbf` and `vt-pbf`:

    mkdir -p /tmp/pmtiles-cli && cd /tmp/pmtiles-cli && npm init -y && npm install pmtiles@4.5.0 @mapbox/vector-tile@3.0.0 pbf@3.2.1 vt-pbf@3.1.3

Get the PMTiles command-line tool (https://github.com/protomaps/go-pmtiles/releases) and cut the region out of the daily build (about 108 MB, 44 requests, 7 seconds):

    ./pmtiles extract https://build.protomaps.com/20261228.pmtiles /tmp/metro-z12-15.pmtiles \
        --region=<repo>/public/data/metro-boundary.geojson --minzoom=12 --maxzoom=15 --download-threads=16

Curate:

    ZOOMS=14,15 KEEP=roads,pois,water NODE_PATH=/tmp/pmtiles-cli/node_modules \
        node spike-curate-tiles.cjs /tmp/metro-z12-15.pmtiles /tmp/spike-curated

Result on 29 December 2026: 12,380 files, 36.70 MB, largest 70,456 bytes, in 17 seconds.

With `EXPAND=1` the script also keeps every train, tram and bus stop, taxi ranks, the road sub-kind (`kind_detail`) and small parks from the land-use layer:

    EXPAND=1 ZOOMS=14,15 NODE_PATH=/tmp/pmtiles-cli/node_modules \
        node spike-curate-tiles.cjs /tmp/metro-z12-15.pmtiles /tmp/spike-expanded

Result: 12,446 files, 42.68 MB, largest 76,786 bytes.

Notes for the production version: read the landmark kinds and property lists from `config/city.json` instead of the constants at the top of the script; write `detail.json`; skip empty tiles (done); keep MVT version 2 (done). The script reads the whole archive into memory (about 110 MB), which is fine for this region.

## `spike-inventory.cjs`

Counts what the extract holds at one zoom: points of interest by kind (stations, tram stops, bus stops, taxi ranks, shops), the bytes the stops would add, road sub-kinds, and land-use kinds.

    ZOOM=15 NODE_PATH=/tmp/pmtiles-cli/node_modules node spike-inventory.cjs /tmp/metro-z12-15.pmtiles

## Transit line sizes (GTFS)

The three line-file sizes in the study (train ≈ 0.09 MB, tram ≈ 0.04 MB, bus ≈ 0.91 MB) came from a one-off Python pass over the GTFS Schedule archive: for each route, collect the shapes of its trips, simplify each to about 8–15 metres, keep each 10–11 metre segment once, and count the remaining points at about 19 bytes each. Agent A's `build-transit.mjs` implements the same steps.

## `spike-shopping-index.cjs` — prototype of the affordable-shopping index

Scans the points of interest at one zoom, matches names and shop kinds to categories and chains (supermarkets, fruit and vegetable shops, markets, discount stores, op shops, chemists), adds the suburb from the Vicmap locality file, and writes the index delivered as `affordable-shopping-index.json` (1,886 places, 361 KB).

    NODE_PATH=/tmp/pmtiles-cli/node_modules node spike-shopping-index.cjs \
        /tmp/metro-z12-15.pmtiles <repo>/public/data/suburbs.geojson /tmp/affordable-shopping-index.json

Note for the production version: the matching rules move to `config/city.json`, and Footscray Market and Prahran Market (not recorded as markets in OpenStreetMap) are pinned with checked coordinates.

## `build-fixture.cjs` — assembles the round's committed fixture

Turns the curated set into `tests/fixtures/detail-tiles/` (24 tiles, `detail.json`, transit cut-outs, `shopping.json`, the stub shopping sprite). See `tests/fixtures/detail-tiles/README.md` for the full provenance and rebuild commands.

    NODE_PATH=/tmp/pmtiles-cli/node_modules node build-fixture.cjs \
        --curated /tmp/spike-expanded --transit <dir-with-§3-line-files> --out tests/fixtures/detail-tiles
