# Agent A — Data: tiles, transit lines and the shopping index

**Role:** data engineer. **Owns:** `scripts/data/**`, `config/city.json`, `public/data/**`, `docs/progress/A-TILES.md`.

## Read first

`spec-map-detail.md`, `orchestrator/CONTRACTS-DETAIL.md` (sections 1, 2, 3, 6), `orchestrator/AGENT-RULES.md`, `scripts/data/README.md`, the existing `scripts/data/build-streets.mjs` and `scripts/data/data.test.mjs`.

## Mission

Produce three things with repeatable commands and within the budgets: the zoom 14–15 tile set for the 31 metropolitan councils (roads with sub-kinds, landmarks, every transit stop, taxi ranks, shops, water, small parks), the three transit line files from Victoria's official GTFS data, and the shopping index with the owner's chains pinned. Then remove the CBD-only data the new set replaces.

## Parallel-safe work

You need no other lane. Agents B and E test against the fixture; your pull request is merged first. Do not edit map code, tests under `tests/`, or `package.json`; the orchestrator has added `pmtiles@4.5.0` as a dev dependency and `@mapbox/vector-tile`, `pbf` and `vt-pbf` are already there. The GTFS archive is about 293 MB: download it once into a cache folder and read only the feeds and files you need.

## Required work

1. **Tile build.** `scripts/data/build-detail-tiles.mjs`, knobs in a new `detail` block of `config/city.json` (region file, zooms, layers, property lists, landmark, stop and shop kinds, land-use kinds, budgets, Protomaps build date). Steps: `pmtiles extract` with `--region=public/data/metro-boundary.geojson --minzoom=12 --maxzoom=15`; read the archive with the `pmtiles` package through an in-memory byte source; keep the contract layers, features and properties (including `kind_detail` on roads, the stop and taxi kinds, the shop kinds with a name, and the small-park land-use kinds); write MVT version 2; write `detail.json` and `shopping.json` — the affordable-shopping index (markets, fruit and vegetable shops, discount chains, supermarkets, op shops and chemists, matched by the rules in `config/city.json`; the prototype `spike/spike-shopping-index.cjs` found 1,886 places). A proof of concept that produced 12,446 files in about 20 seconds is delivered with the feasibility study (`spike/spike-curate-tiles.cjs`, run with `EXPAND=1`).
2. **Transit build.** `scripts/data/build-transit.mjs`, knobs in a `transit` block: download the GTFS Schedule archive (URL in the contract), read `routes.txt`, `trips.txt` and `shapes.txt` of the metropolitan train feed (route type 400, routes named "Replacement Bus" removed), the tram feed (type 0) and the bus feed (type 3 only); group shapes by route; de-duplicate segments on a 10-metre grid; simplify; write one feature per line or route with the contract properties, plus `transit.json` with the release date. Measured result on the 26 December 2026 data: 18 train lines, 24 tram routes, 540 bus routes; about 0.09, 0.04 and 0.91 MB.
3. **Tests** in `scripts/data/data.test.mjs`: tile content per contract (layers, properties, kinds, names); transit counts, no rail-replacement route, geometry inside the metropolitan box; stop counts in the tiles within 10 % of the GTFS counts per mode; every owner-named place and pinned market present in `shopping.json` (Footscray Market and Prahran Market are not recorded as markets in OpenStreetMap and must be pinned with checked coordinates), at least 1,800 places, no place outside the box; `detail.json`, `transit.json` and `shopping.json` agree with the files; budgets hold.
4. **Publish.** Run both builds, commit `public/data/detail/**`, `detail.json`, `public/data/transit/**`, `shopping.json`; update `public/data/SOURCES.md` (tiles, transit with the GTFS release date and licence, shopping index). Report counts and bytes by zoom and by kind in your progress file.
5. **Sprite.** `scripts/data/build-shopping-sprite.mjs`: pack `assets/shopping-logos/<chainId>.svg|png` (one per chain id in `config/city.json`, logos unaltered, identification only) into `public/sprites/shopping.{json,png}` and `shopping@2x.{json,png}`, budget 150 KB. Chains without a logo file fall back to the class dot.
6. **Retire the old set.** When the orchestrator confirms Agent B's source switch is on the integration branch, delete `public/data/streets/**`, the `streets`, `stations` and `landmarks` blocks of `config/city.json`, and `stations.geojson` and `landmarks.geojson`, with the tests that reference them.
7. **Stretch.** Pinned coordinates for further markets and for Costco and Panda Mart branches verified against each chain's store page, with URL and date in `config/city.json`. The planetiler route documented in `scripts/data/README.md`.

## Ownership boundary

Only the paths listed for Agent A in `orchestrator/OWNERSHIP-MANIFEST-DETAIL.md`. A change to `package.json` or to the contract is a `REQUEST:`.

## Definition of done

Both builds are one command each and run in under fifteen minutes on the CI runner; all data files are committed; the data tests and the asset-budget test pass; `SOURCES.md` names OpenStreetMap contributors (ODbL) and the Department of Transport and Planning (GTFS, CC BY 4.0); the old CBD tiles are gone once B has switched. End with `AGENT A — DONE` or `AGENT A — BLOCKED` and the full session report.
