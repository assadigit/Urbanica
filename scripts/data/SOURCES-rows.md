# Credit and table rows for the geographic products (spliced into public/data/SOURCES.md by the orchestrator)

## Table rows

| File | Publisher | Dataset | Licence | Download |
|---|---|---|---|---|
| suburbs.geojson | Department of Transport and Planning (Vicmap), Victoria | Vicmap Admin — Locality Boundaries (aligned to Property), LOCALITY_POLYGON; clipped to the 31-LGA coverage, simplified for display | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api, https://discover.data.vic.gov.au/dataset/vicmap-admin-locality-polygon-aligned-to-property |
| lgas.geojson, metro-boundary.geojson, regional-context-lgas.geojson | Department of Transport and Planning (Vicmap), Victoria | Vicmap Admin — Local Government Area Boundaries (aligned to Property), LGA_POLYGON; the metropolitan perimeter is Urbanica's dissolve of the 31 metropolitan LGA polygons (derived, not a gazetted boundary); regional context LGAs are context only | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api, https://discover.data.vic.gov.au/dataset/vicmap-admin-local-government-area-lga-polygon-aligned-to-property |
| metadata.json, qa-report.json | Urbanica | Build provenance and geographic QA of the files above | — | built by scripts/data/build-geography.mjs |
| search-index.json | Urbanica | Searchable index of every named map feature — streets, shops, stops, landmarks, parks and water, each with the suburb its anchor lies in — derived from the detail tiles and the Vicmap parks, water and locality products above | — | built by scripts/data/build-search-index.mjs |
| detail/{z}/{x}/{y}.pbf, detail.json, shopping.json | OpenStreetMap contributors | OpenStreetMap roads, rail, water, parks, public-transport stops, landmarks and affordable shopping in metropolitan Melbourne at zooms 14 and 15, extracted from the Protomaps daily build of 28 December 2026 | ODbL 1.0 | https://build.protomaps.com/20261228.pmtiles, https://protomaps.com/docs/public-builds, https://www.openstreetmap.org/copyright |
| transit/train-lines.geojson, tram-lines.geojson, bus-lines.geojson, transit.json | Department of Transport and Planning, Victoria | GTFS Schedule (feed of 14 November 2026): metropolitan train, tram and bus lines and V/Line train lines, simplified and clipped to metropolitan Melbourne | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/gtfs-schedule |

## Attribution line (add to the footer credits)

- "Locality, council and metropolitan perimeter boundaries: Vicmap (© The State of Victoria, Department of Transport and Planning 2026), CC BY 4.0. The metropolitan perimeter is derived by dissolving the boundaries of the 31 metropolitan councils."
- "Map detail, public-transport stop locations and affordable shopping: © OpenStreetMap contributors, ODbL 1.0 (Protomaps daily build of 28 December 2026)."
- "Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning, Victoria 2026, CC BY 4.0."

## Notes for the credits / methodology copy

- The CBD-only `streets/` tiles are retired by the map-detail round: remove their row from `public/data/SOURCES.md`; the `detail/` row above replaces it.
- Say "Metropolitan Melbourne — 31 local government areas" and "coverage perimeter derived from the official boundaries of the 31 metropolitan LGAs". Never call the perimeter a gazetted metropolitan boundary, the Urban Growth Boundary or the ABS Greater Melbourne GCCSA.
- "Locality" in methodology and attribution; "suburb" is acceptable in search copy.
- The locality layer contains bounded localities only; unbounded neighbourhoods are not in the source.
