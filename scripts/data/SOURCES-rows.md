# Credit and table rows for the geographic products (spliced into public/data/SOURCES.md by the orchestrator)

## Table rows

| File | Publisher | Dataset | Licence | Download |
|---|---|---|---|---|
| suburbs.geojson | Department of Transport and Planning (Vicmap), Victoria | Vicmap Admin — Locality Boundaries (aligned to Property), LOCALITY_POLYGON; clipped to the 31-LGA coverage, simplified for display | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api, https://discover.data.vic.gov.au/dataset/vicmap-admin-locality-polygon-aligned-to-property |
| lgas.geojson, metro-boundary.geojson, regional-context-lgas.geojson | Department of Transport and Planning (Vicmap), Victoria | Vicmap Admin — Local Government Area Boundaries (aligned to Property), LGA_POLYGON; the metropolitan perimeter is Urbanica's dissolve of the 31 metropolitan LGA polygons (derived, not a gazetted boundary); regional context LGAs are context only | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api, https://discover.data.vic.gov.au/dataset/vicmap-admin-local-government-area-lga-polygon-aligned-to-property |
| metadata.json, qa-report.json | Urbanica | Build provenance and geographic QA of the files above | — | built by scripts/data/build-geography.mjs |

## Attribution line (add to the footer credits)

- "Locality, council and metropolitan perimeter boundaries: Vicmap (© The State of Victoria, Department of Transport and Planning 2026), CC BY 4.0. The metropolitan perimeter is derived by dissolving the boundaries of the 31 metropolitan councils."

## Notes for the credits / methodology copy

- Say "Metropolitan Melbourne — 31 local government areas" and "coverage perimeter derived from the official boundaries of the 31 metropolitan LGAs". Never call the perimeter a gazetted metropolitan boundary, the Urban Growth Boundary or the ABS Greater Melbourne GCCSA.
- "Locality" in methodology and attribution; "suburb" is acceptable in search copy.
- The locality layer contains bounded localities only; unbounded neighbourhoods are not in the source.
