# Detail-tiles fixture (map-detail round)

Orchestrator-owned test fixture (contract `orchestrator/CONTRACTS-DETAIL.md` §8). Agents B and E build and test against this directory, never against the full metropolitan set. Committed in Session 0; rebuilt by the orchestrator in Session 3 from Agent A's published data; rebuildable with `docs/map-detail-round/spike/build-fixture.cjs`.

## Contents (measured 29–30 December 2026)

| Path | What it is |
|---|---|
| `detail/{z}/{x}/{y}.pbf` | 24 real tiles cut from Agent A's published set (Session 3; the Session 0 build used the proof-of-concept curation — 23 of 24 tiles differ, the production build's POI de-duplication): the CBD at zoom 14 (5) and 15 (12), Footscray at zoom 15 (6), and one coastal tile with no content. 658,988 bytes total, largest 75,823 bytes. |
| `detail/15/29580/20120.pbf` | The coastal tile, committed as a **zero-byte file**: that bay tile has no content in the published set (the build never writes empty tiles), and a zero-byte buffer is exactly what the `urbanica-tiles` protocol handler returns for a failed fetch (contract §4). The rest of the map outside these 24 tiles is simply absent, which exercises the missing-tile → SPA-fallback → empty-tile path. |
| `detail.json` | Fixture metadata in the `detailTilesMeta` shape (`src/core/contracts.ts`): bounds `[144.8877, -37.9355, 144.9866, -37.7881]`, zooms 14–15, 24 tiles. |
| `transit/train-lines.geojson` | 30 train features whose geometry intersects the fixture area, cut from Agent A's published line files — **real GTFS route colours** (9 distinct: Belgrave `#152c6b`, Frankston `#028430`, Craigieburn `#ffbe00`, V/Line `#8f1a95`, …) and `operator` `Metro`/`V/Line` as published (17/13 in the fixture area). |
| `transit/tram-lines.geojson` | All 24 tram routes, cut from the published file (`colour` `#00754a`). |
| `transit/bus-lines.geojson` | 75 bus routes through the fixture area (`colour` `#e87722`). |
| `shopping.json` | 281 stores cut from Agent A's published `public/data/shopping.json` (1,889 places) that fall in the fixture area, plus every Costco and Panda Mart branch and the pinned Footscray and Prahran markets. |
| `sprites/shopping{,@2x}.{json,png}` | A **byte copy of the published brand-logo sprite** (Agent A's `public/sprites/`, built from `assets/shopping-logos/` — all 14 chains' official marks — including Panda Mart's, owner-supplied 30 December 2026), refreshed by the orchestrator in Session 4 answering E's PR #81 REQUEST and again at the release merge when the official mark joined the sprite: the committed e2e measures the shipped logos, not the Session-0 stub. The layout JSONs are identical either way (the same 14-slot grid); only the PNGs differ. `build-fixture.cjs --sprites public/sprites` reproduces the copy; without `--sprites` it writes the original stub squares. |

Total: about 955 KB — larger than the contract's "about 400 KB" estimate because the CBD tiles are the densest in the metropolis (the estimate predates the build). No budget applies to the fixture; the budgets of contract §6 bind `public/data/` only.

## Placeholders, disclosed

- **Train and tram/bus colours are the published values** since the Session 3 rebuild (the Session 0 build documented `#0b5cab`/`#8d4b9e` train placeholders; `build-fixture.cjs` now passes the source `colour` through and falls back to those placeholders only when a source line file lacks one).
- **Transit geometry source**: Agent A's published `public/data/transit/` (GTFS Schedule feed of 26 December 2026, route shapes de-duplicated per route). The Session 0 build had used the archived pre-v1.3 attempt's line files (feed of 14 November 2026) because A's build did not exist yet.
- **Pinned coordinates** (Footscray Market 144.90208, −37.80059; Prahran Market 144.99259, −37.84602) were checked against each place's own site in the pre-v1.3 round and re-verified by Agent A via Nominatim (2026-12-30, within ~1 m).
- The sprite was the stub square set until Session 4; since the refresh the PNGs are byte-copies of the published sprite (the logo files unaltered, for identification only; the owner closed the Panda Mart decision on 30 December 2026 — the official mark (assets/shopping-logos/logo-extractpics.svg, rasterised) joined the sprite, and this byte-copy follows it).

## Rebuilding

```bash
# from a checkout that has Agent A's published data (integration branch or later):
node docs/map-detail-round/spike/build-fixture.cjs \
  --curated public/data/detail --transit public/data/transit \
  --shopping public/data/shopping.json --sprites public/sprites \
  --out tests/fixtures/detail-tiles

# Session 0's original build (before A's data existed) used the proof of concept:
#   /tmp/pmtiles extract https://build.protomaps.com/20261228.pmtiles /tmp/metro-z12-15.pmtiles \
#     --region=public/data/metro-boundary.geojson --minzoom=12 --maxzoom=15 --download-threads=16
#   EXPAND=1 ZOOMS=14,15 NODE_PATH=/tmp/pmtiles-cli/node_modules \
#     node docs/map-detail-round/spike/spike-curate-tiles.cjs /tmp/metro-z12-15.pmtiles /tmp/spike-expanded
#   NODE_PATH=/tmp/pmtiles-cli/node_modules node docs/map-detail-round/spike/build-fixture.cjs \
#     --curated /tmp/spike-expanded --transit /tmp/v12-transit \
#     --shopping docs/map-detail-round/spike/affordable-shopping-index.json --out tests/fixtures/detail-tiles
```

The build is deterministic apart from the `generated` stamps. Tile choice is anchored on the Hoddle Grid centre (so the CBD tiles cover Southern Cross through Parliament) and Footscray Market; `--protomaps-date` changes the recorded source build.
