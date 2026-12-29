# Detail-tiles fixture (map-detail round)

Orchestrator-owned test fixture (contract `orchestrator/CONTRACTS-DETAIL.md` §8). Agents B and E build and test against this directory, never against the full metropolitan set. Committed in Session 0; rebuildable with `docs/map-detail-round/spike/build-fixture.cjs`.

## Contents (measured 29 December 2026)

| Path | What it is |
|---|---|
| `detail/{z}/{x}/{y}.pbf` | 24 real curated tiles: the CBD at zoom 14 (5) and 15 (12), Footscray at zoom 15 (6), and one coastal tile with no content. 657,580 bytes total, largest 76,786 bytes. |
| `detail/15/29580/20120.pbf` | The coastal tile, committed as a **zero-byte file**: that bay tile has no content in the curated set (the curation step never writes empty tiles), and a zero-byte buffer is exactly what the `urbanica-tiles` protocol handler returns for a failed fetch (contract §4). The rest of the map outside these 24 tiles is simply absent, which exercises the missing-tile → SPA-fallback → empty-tile path. |
| `detail.json` | Fixture metadata in the `detailTilesMeta` shape (`src/core/contracts.ts`): bounds `[144.8877, -37.9355, 144.9866, -37.7881]`, zooms 14–15, 24 tiles. |
| `transit/train-lines.geojson` | 30 train features whose geometry intersects the fixture area — real GTFS route shapes (feed of 14 November 2026), properties rewritten to contract §3 (`id`, `name`, `colour`, `operator`). |
| `transit/tram-lines.geojson` | All 24 tram routes, same treatment. |
| `transit/bus-lines.geojson` | 75 bus routes through the fixture area, same treatment. |
| `shopping.json` | 281 stores of the affordable-shopping index (`docs/map-detail-round/spike/affordable-shopping-index.json`) that fall in the fixture area, plus every Costco and Panda Mart branch and the pinned Footscray and Prahran markets. |
| `sprites/shopping{,@2x}.{json,png}` | A **stub** sprite: 14 placeholder square icons keyed by chain slug (lower-cased chain name, non-alphanumerics → hyphens). Not the brand logos — Agent A builds the real sprite from `assets/shopping-logos/` with `scripts/data/build-shopping-sprite.mjs`. |

Total: 954,281 bytes — larger than the contract's "about 400 KB" estimate because the CBD tiles are the densest in the metropolis (the estimate predates the build). No budget applies to the fixture; the budgets of contract §6 bind `public/data/` only.

## Placeholders, disclosed

- **Train `colour` values are placeholders** (`#0b5cab` Metro, `#8d4b9e` V/Line), two values so the solid-versus-dashed distinction stays testable. The real per-line PTV colours come from the GTFS `route_color` field in Agent A's build; tram (`#00754a`) and bus (`#e87722`) already carry their contract §7 values.
- **Transit geometry source**: the pre-v1.3 attempt's published line files (real GTFS-derived geometry, same route-shape de-duplication, feed of 14 November 2026), archived on branch `archive/map-detail-pre-v1.3`. Once Agent A's `public/data/transit/` exists, rebuild the cut-outs from it instead.
- **Pinned coordinates** (Footscray Market 144.90208, −37.80059; Prahran Market 144.99259, −37.84602) were checked against each place's own site in the pre-v1.3 round and reused verbatim.
- The stub sprite icons are generated placeholder squares, not trademarks; the real sprite uses the chain logo files unaltered, for identification only.

## Rebuilding

```bash
# 1. scratch install + PMTiles CLI (once)
mkdir -p /tmp/pmtiles-cli && cd /tmp/pmtiles-cli && npm init -y &&
  npm install pmtiles@4.5.0 @mapbox/vector-tile@3.0.0 pbf@3.2.1 vt-pbf@3.1.3
# go-pmtiles from https://github.com/protomaps/go-pmtiles/releases (linux x86_64 tarball)

# 2. extract the region from the Protomaps daily build (about 108 MB, 44 requests)
/tmp/pmtiles extract https://build.protomaps.com/20261228.pmtiles /tmp/metro-z12-15.pmtiles \
  --region=public/data/metro-boundary.geojson --minzoom=12 --maxzoom=15 --download-threads=16

# 3. curate the full set (12,446 tiles, about 20 seconds)
EXPAND=1 ZOOMS=14,15 NODE_PATH=/tmp/pmtiles-cli/node_modules \
  node docs/map-detail-round/spike/spike-curate-tiles.cjs /tmp/metro-z12-15.pmtiles /tmp/spike-expanded

# 4. assemble the fixture (transit source: Agent A's public/data/transit/ once it
#    exists; the Session 0 build used the archived pre-v1.3 files in /tmp/v12-transit)
NODE_PATH=/tmp/pmtiles-cli/node_modules node docs/map-detail-round/spike/build-fixture.cjs \
  --curated /tmp/spike-expanded --transit /tmp/v12-transit --out tests/fixtures/detail-tiles
```

The build is deterministic apart from the `generated` stamps. Tile choice is anchored on the Hoddle Grid centre (so the CBD tiles cover Southern Cross through Parliament) and Footscray Market; `--protomaps-date` changes the recorded source build.
