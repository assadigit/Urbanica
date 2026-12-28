# Data sources for the files in this directory

Data date: 28 December 2026 (all files fetched and built on this date).
Licence summaries; the licence text governs.

| File | Publisher | Dataset | Licence | Download |
|---|---|---|---|---|
| suburbs.geojson | Department of Energy, Environment and Climate Action (Vicmap), Victoria | Vicmap Admin — Locality Boundaries (aligned to Property), LOCALITY_POLYGON; LGA_POLYGON; Vicmap Planning — PLAN_UGA (GAIC corridors) | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api, https://discover.data.vic.gov.au/dataset/vicmap-planning-api |
| water.geojson | DEECA (Vicmap), Victoria; OpenStreetMap contributors | Vicmap Hydro — Water Area, HY_WATER_AREA_POLYGON; OSM natural=bay relations for Port Phillip and Western Port | CC BY 4.0; ODbL 1.0 | https://discover.data.vic.gov.au/dataset/vicmap-hydro-rest-api, https://nominatim.openstreetmap.org |
| parks.geojson | DEECA (Vicmap), Victoria | Vicmap Features of Interest — Polygon, FOI_POLYGON (reserve: park, gardens, city square, conservation park, zoo) | CC BY 4.0 | https://discover.data.vic.gov.au/dataset/vicmap-features-of-interest-rest-api |
| streets/ | OpenStreetMap contributors | Ways with a highway tag in the CBD and Southbank | ODbL 1.0 | https://api.openstreetmap.org/api/0.6/map |
| stations.geojson | OpenStreetMap contributors | Railway stations in the CBD and Southbank (railway=station nodes and ways) | ODbL 1.0 | https://api.openstreetmap.org/api/0.6/map |

Attribution requested by the licences, shown in the app footer:

- "Suburb boundaries, water and parks: Vicmap (© The State of Victoria, Department of Energy, Environment and Climate Action 2026), CC BY 4.0"
- "Streets, stations and bays: © OpenStreetMap contributors, ODbL"

Built by `scripts/data/` from these sources; knobs in `config/city.json`.
