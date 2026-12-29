# Data sources for the files in this directory

Data date: 29 December 2026 (geographic products — suburbs, LGAs, metropolitan perimeter, regional context — rebuilt on the 31-LGA coverage and strategic centres built on this date; landmarks built and stations rebuilt on this date; water, parks and street tiles last built 28 December 2026).
Licence summaries; the licence text governs.

| File | Publisher | Dataset | Licence | Download |
|---|---|---|---|---|
| suburbs.geojson | Department of Transport and Planning (Vicmap), Victoria | Vicmap Admin — Locality Boundaries (aligned to Property), LOCALITY_POLYGON; clipped to the 31-LGA coverage, simplified for display | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api, https://discover.data.vic.gov.au/dataset/vicmap-admin-locality-polygon-aligned-to-property |
| lgas.geojson, metro-boundary.geojson, regional-context-lgas.geojson | Department of Transport and Planning (Vicmap), Victoria | Vicmap Admin — Local Government Area Boundaries (aligned to Property), LGA_POLYGON; the metropolitan perimeter is Urbanica's dissolve of the 31 metropolitan LGA polygons (derived, not a gazetted boundary); regional context LGAs are context only | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api, https://discover.data.vic.gov.au/dataset/vicmap-admin-local-government-area-lga-polygon-aligned-to-property |
| strategic-centres.geojson | Department of Transport and Planning (Vicmap Planning); Victorian Government (Plan for Victoria) | Vicmap Planning — Planning Scheme Zone Polygon, PLAN_ZONE (Activity Centre Zone schedules ACZ1/ACZ2 of the Whittlesea, Maribyrnong, Frankston, Casey, Maroondah and Brimbank planning schemes); Vicmap Admin — Locality Polygon aligned to Property, LOCALITY_POLYGON (centre names and status from Plan for Victoria, 2025) | CC BY 4.0 (Vicmap); Plan for Victoria © State of Victoria 2025 | https://discover.data.vic.gov.au/dataset/vicmap-planning-api, https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api, https://www.planning.vic.gov.au/__data/assets/pdf_file/0033/739473/Final-Plan-for-Victoria-For-Web.pdf |
| central-city-context.geojson | Urbanica (derived); OpenStreetMap contributors; Victorian Government (Plan Melbourne, street names only) | The approximate Melbourne CBD — the Hoddle Grid between Spencer, Flinders, Spring and La Trobe Streets; a quadrilateral between OpenStreetMap street junctions (`/api/0.6/map`, ways named for those streets). Indicative and derived, not the Melbourne Planning Scheme Hoddle Grid Plan boundary; see `docs/CONTEXT-SOURCES.md` §4 | ODbL 1.0 (geometry); Plan Melbourne © State of Victoria 2017 | https://api.openstreetmap.org/api/0.6/map, https://www.planning.vic.gov.au/__data/assets/pdf_file/0025/654550/Plan_Melbourne_2017-2050_Strategy_.pdf |
| metadata.json, qa-report.json | Urbanica | Build provenance and geographic QA of the files above | — | built by scripts/data/build-geography.mjs |
| water.geojson | DEECA (Vicmap), Victoria; OpenStreetMap contributors | Vicmap Hydro — Water Area, HY_WATER_AREA_POLYGON; OSM natural=bay relations for Port Phillip and Western Port | CC BY 4.0; ODbL 1.0 | https://discover.data.vic.gov.au/dataset/vicmap-hydro-rest-api, https://nominatim.openstreetmap.org |
| parks.geojson | DEECA (Vicmap), Victoria | Vicmap Features of Interest — Polygon, FOI_POLYGON (reserve: park, gardens, city square, conservation park, zoo) | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-features-of-interest-rest-api |
| streets/ | OpenStreetMap contributors | Ways with a highway tag in the CBD and Southbank | ODbL 1.0 | https://api.openstreetmap.org/api/0.6/map |
| stations.geojson | OpenStreetMap contributors | Railway stations in the CBD and Southbank (railway=station nodes and ways) | ODbL 1.0 | https://api.openstreetmap.org/api/0.6/map |
| landmarks.geojson | OpenStreetMap contributors | Landmarks in the CBD and Southbank (attractions, museums, galleries, markets, monuments, places of worship; up to 80 best-known places) | ODbL 1.0 | https://api.openstreetmap.org/api/0.6/map |

Attribution requested by the licences, shown in the app footer:

- "Locality, council and metropolitan perimeter boundaries: Vicmap (© The State of Victoria, Department of Transport and Planning 2026), CC BY 4.0. The metropolitan perimeter is derived by dissolving the boundaries of the 31 metropolitan councils."
- "Metropolitan Activity Centre markers: © The State of Victoria, Department of Transport and Planning 2026 (Vicmap Planning — activity centre zones), CC BY 4.0; centre names and status from Plan for Victoria (Victorian Government, 2025)"
- "Melbourne central city marker: interior point of the bounded locality Melbourne, © The State of Victoria, Department of Energy, Environment and Climate Action 2026 (Vicmap Admin), CC BY 4.0 — a label anchor, not a central-city boundary"
- "Water and parks: Vicmap (© The State of Victoria, Department of Energy, Environment and Climate Action 2026), CC BY 4.0"
- "Streets, stations, landmarks and bays: © OpenStreetMap contributors, ODbL"
- "CBD extent: derived by Urbanica from OpenStreetMap street centrelines (© OpenStreetMap contributors, ODbL) between the boundary streets named by Plan Melbourne (Victorian Government, 2017) — an indicative extent, not a planning-scheme or gazetted boundary"

Built by `scripts/data/` from these sources; knobs in `config/city.json`.
