# Data pipeline (Agent B)

Builds the files served from `public/data/`: suburb boundaries, water, parks,
and CBD+Southbank street tiles. Repeatable — every knob lives in
[`config/city.json`](../../config/city.json); the scripts only contain pipeline
logic. All source URLs and licences are also in the config, and summarised in
`public/data/SOURCES.md` (shown to users as credits).

## Run

```bash
npm install                      # mapshaper (already in devDependencies)
npm install --no-save geojson-vt@5.0.4 vt-pbf@3.1.3   # until Agent A adds them (REQUEST logged)
node scripts/data/build-suburbs.mjs    # boundaries first: others depend on these
node scripts/data/build-water.mjs
node scripts/data/build-parks.mjs
node scripts/data/build-streets.mjs     # OSM grid fetch; ~40 s; be gentle, it sleeps
# or all at once:
node scripts/data/build-all.mjs
```

Total runtime ~3 minutes. Raw downloads are re-fetched each run; intermediates
go to `/tmp`, nothing large lands in the repo.

## Outputs

| File | Content | Size when built (28 Dec 2026) |
|---|---|---|
| `public/data/suburbs.geojson` | 489 metro localities: `suburbId`, `name`, `inner` (35 inner) | 429 KB |
| `public/data/water.geojson` | 932 polygons: bays, rivers, lakes | 817 KB |
| `public/data/parks.geojson` | 2450 park polygons | 787 KB |
| `public/data/streets/{z}/{x}/{y}.pbf` | 102 MVT tiles, zooms 13–16, layer `streets` | 1.1 MB total, max tile 113 KB |
| `public/data/streets/metadata.json` | bounds, zooms, tile count, bytes, date | — |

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

Missing tiles return 404 — that is expected outside the CBD box; MapLibre
tolerates it. `metadata.json` in the same directory carries the bounds.
