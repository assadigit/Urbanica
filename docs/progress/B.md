# Agent B

## Done (28 December 2026)

- Verified access: clone, push, PR via API (no `gh` CLI in the sandbox; REST API used — https://github.com/assadigit/Urbanica/pull/2, branch `lane/B-data`).
- `public/data/suburbs.geojson`: 489 metro localities from Vicmap Admin LOCALITY_POLYGON (CC BY 4.0), clipped to the 31 metro LGAs plus the Mitchell part of the GAIC corridor (the "Mitchell inside the urban growth boundary" proxy; GAIC land is by definition inside the Melbourne UGB — northernmost suburb kept is Whittlesea; Beveridge in, Kilmore/Seymour/Wallan out). Properties per `src/core/contracts.ts`: `suburbId`, `name`, `inner`. inner = Melbourne/Port Phillip/Yarra LGAs + South Yarra/Prahran/Windsor/Toorak = 35 suburbs. Simplified in one mapshaper pass so shared borders stay identical (verified: melbourne/carlton share 5 vertices, carlton/parkville 3, richmond/abbotsford 3, southbank/south-wharf 4; CBD area 6.57 km²). **Boundaries were committed first so the others can build on them.**
- `public/data/water.geojson`: 932 polygons — Vicmap Hydro water areas (rivers, lakes) plus Port Phillip and Western Port polygons from OSM `natural=bay` relations via Nominatim (Vicmap Hydro has no open marine water).
- `public/data/parks.geojson`: 2450 park polygons from Vicmap FOI reserves (park/gardens/city square/conservation park/zoo; cemetery excluded). Royal Park, Fitzroy Gardens, Kings Domain verified present.
- `public/data/streets/{z}/{x}/{y}.pbf`: 102 MVT tiles, zooms 13–16, source layer `streets`, properties `{name, class}`; from OSM main API `/map` (3×4 grid, under the 50k-node limit). 796 KB total, largest tile 113 KB. A z13 tile decodes cleanly (4227 features, real street names).
- Repeatable pipeline in `scripts/data/` (`build-suburbs|build-water|build-parks|build-streets|build-all.mjs`), every knob in `config/city.json` (sources, licences, thresholds, zooms); `scripts/data/README.md` documents it.
- Size + serving tests: `vite build` copies everything into `dist/data`; served with `vite preview`: tiles 200 (no content type set — served as bytes; fine for MapLibre arraybuffer), suburbs.geojson `application/geo+json`, metadata.json 200, range request works (206). Wire sizes with gzip: suburbs 105 KB, water 201 KB, parks 169 KB, all tiles together 423 KB — far below the 25 MiB limit. Lane check passes.
- `public/data/SOURCES.md`: publisher, dataset, licence, download address for every file (docs/13 rules 1–2), plus footer attribution lines for D.

## REQUESTS (for other agents; stand-ins in place)

- REQUEST Agent A: add `geojson-vt@5.0.4` and `vt-pbf@3.1.3` to devDependencies (street tiling). Stand-in: scripts run after `npm install --no-save geojson-vt@5.0.4 vt-pfb@3.1.3`; documented in scripts/data/README.md. Note: the tile **validation** also needed `pbf@3.2.1` + `@mapbox/vector-tile@3.3.0` (test only, not needed to build).
- REQUEST Agent A (docs): SPEC names VEAC Open Space Inventory for parks; its files are only distributed through the DEECA Datashare order cart, which needs an account login (the browser flow shows no guest download). Vicmap FOI reserves (same trust tier, CC BY 4.0) is the stand-in. Please update SPEC/docs/13 when convenient.
- REQUEST Agent C: consume streets as `VectorTileSource({ tiles: ["/data/streets/{z}/{x}/{y}.pbf"], bounds: <metadata.json bounds>, minzoom: 13, maxzoom: 16 })`, source layer `streets`, properties `name`/`class`. Set `bounds` so missing tiles beyond the CBD box are never requested (the SPA fallback answers 200 HTML for unknown paths). Opening view: fit the bbox of `inner:true` features in suburbs.geojson ≈ [144.897, -37.892, 145.033, -37.765].
- REQUEST Agent D: footer attribution strings are in public/data/SOURCES.md.

## Next

- Nothing blocking the MVP data set. Possible follow-ups: refresh script run in CI (optional, needs network + OSM etiquette), re-run after A merges to confirm the lane check still passes, and a rebuild date bump in SOURCES.md whenever data is refreshed.

## Blockers

- None. (Overpass API mirrors were busy/refusing from this sandbox; the OSM main API `/map` endpoint works and is used instead.)
