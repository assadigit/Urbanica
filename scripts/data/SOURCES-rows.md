# Credit and table rows for the geographic products (spliced into public/data/SOURCES.md by the orchestrator)

## Table rows

| File | Publisher | Dataset | Licence | Download |
|---|---|---|---|---|
| suburbs.geojson | Department of Transport and Planning (Vicmap), Victoria | Vicmap Admin — Locality Boundaries (aligned to Property), LOCALITY_POLYGON; clipped to the 31-LGA coverage, simplified for display | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api, https://discover.data.vic.gov.au/dataset/vicmap-admin-locality-polygon-aligned-to-property |
| lgas.geojson, metro-boundary.geojson, regional-context-lgas.geojson | Department of Transport and Planning (Vicmap), Victoria | Vicmap Admin — Local Government Area Boundaries (aligned to Property), LGA_POLYGON; the metropolitan perimeter is Urbanica's dissolve of the 31 metropolitan LGA polygons (derived, not a gazetted boundary); regional context LGAs are context only | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api, https://discover.data.vic.gov.au/dataset/vicmap-admin-local-government-area-lga-polygon-aligned-to-property |
| metadata.json, qa-report.json | Urbanica | Build provenance and geographic QA of the files above | — | built by scripts/data/build-geography.mjs |
| detail/, detail.json | OpenStreetMap contributors | Roads with sub-kinds, rail and tram tracks, water, small parks, landmarks, every railway station, tram stop and bus stop, taxi ranks and affordable-shopping points of interest across the 31 councils at zooms 14 and 15, curated from the Protomaps daily build of 28 December 2026 | ODbL 1.0 | https://build.protomaps.com/20261228.pmtiles, https://protomaps.com/docs/public-builds |
| shopping.json | OpenStreetMap contributors; Urbanica (derived) | The affordable-shopping index: supermarkets, fruit and vegetable shops, markets (the pinned Footscray and Prahran markets carry coordinates checked against each market's own site), discount chains, op shops and discount chemists, matched by name and shop kind from the detail tiles; suburbs from Vicmap localities | ODbL 1.0 | https://build.protomaps.com/20261228.pmtiles, https://nominatim.openstreetmap.org |
| transit/ (train-, tram- and bus-lines.geojson, transit.json) | Department of Transport and Planning, Victoria | GTFS Schedule, feed of 26 December 2026: metropolitan train lines (with the PTV line colours) and V/Line routes inside the metropolis, tram routes and metropolitan bus routes, de-duplicated per route from the official route shapes | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/gtfs-schedule |
| sprites/shopping{,@2x}.{json,png} | The chain owners' logo files (assets/shopping-logos/, to be supplied by the owner) | Brand logos packed unaltered into a MapLibre sprite, for identification at their real locations only (nominative use; no endorsement implied); placeholder squares until the logo files arrive | — | built by scripts/data/build-shopping-sprite.mjs |
| search-index.json | Urbanica | Searchable index of every named map feature — streets, shops, stops, landmarks, parks and water, each with the suburb its anchor lies in — derived from the detail tiles and the Vicmap parks, water and locality products above | — | built by scripts/data/build-search-index.mjs |

## Attribution line (add to the footer credits)

- "Locality, council and metropolitan perimeter boundaries: Vicmap (© The State of Victoria, Department of Transport and Planning 2026), CC BY 4.0. The metropolitan perimeter is derived by dissolving the boundaries of the 31 metropolitan councils."
- "Detail map (roads, rail, stops, landmarks, shops, water and parks): © OpenStreetMap contributors, ODbL, via the Protomaps daily build"
- "Public transport lines: Department of Transport and Planning (GTFS Schedule), CC BY 4.0"

## Notes for the credits / methodology copy

- Say "Metropolitan Melbourne — 31 local government areas" and "coverage perimeter derived from the official boundaries of the 31 metropolitan LGAs". Never call the perimeter a gazetted metropolitan boundary, the Urban Growth Boundary or the ABS Greater Melbourne GCCSA.
- "Locality" in methodology and attribution; "suburb" is acceptable in search copy.
- The locality layer contains bounded localities only; unbounded neighbourhoods are not in the source.
- Chain logos are used unaltered to identify each chain at its real locations; they are not an endorsement and never a label "affordable".
