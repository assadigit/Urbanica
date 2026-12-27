# Stack audit, 27 December 2026

> Note: SPEC v3 postpones routing and adds self-hosted street tiles. Routing findings apply to the later travel phase.

## Verdict
TypeScript, React, Vite, MapLibre and static hosting on Cloudflare stand. The routing, server, map tile, version and maintenance decisions in v1 did not.

## Errors found in v1
| v1 decision | Problem | v2 |
|---|---|---|
| Write our own routing engine | Highest-risk code for AI-only work; a maintained MIT library exists | minotor |
| "Use latest stable versions" | Many majors are recent; models often write outdated APIs | pinned table, read installed docs |
| Hono server + openrouteservice | A server, secret and quota for one feature | precomputed OSRM matrix |
| OpenFreeMap tiles | External dependency used only to draw water | draw water ourselves |
| PMTiles on R2 | Not needed; R2 may ask for a payment card | removed |
| No timetable refresh | Feed covers a limited period, so data expires | weekly job + warning |
| Manual accuracy check on a website | An agent cannot do it reliably | automated comparison with r5py |
| Python data scripts | minotor's parser is Node-only | TypeScript; Python only for the accuracy test |

## Alternatives rejected
- **Next.js:** server features we do not use.
- **Astro:** worthwhile only if search traffic becomes a goal; React components can move into it later.
- **Svelte:** good, but React has far more examples for AI agents (judgement, not measured).
- **Leaflet:** weaker for large vector overlays. **Mapbox GL and Google Maps:** not free or not open.
- **Hosted routing (Transitous and similar):** best-effort service with conditions.
- **OpenTripPlanner or MOTIS as a live server:** needs hosting we would have to pay for or maintain.

## Related projects (checked 27 December 2026)
| Project | Stack or method | Licence | Take |
|---|---|---|---|
| filippofinke/swissreach | React, MapLibre, H3, minotor, static | MIT | closest template; no tests |
| aubryio/minotor | TypeScript RAPTOR router, GTFS | MIT | routing engine |
| abhilashvenkatesh/melbourne-cartogram | stop graph, browser search, canvas | none found | method, look and feel ideas |
| ClayborneYeounjunLee/tonggeun-mel | Melbourne isochrone, Dijkstra, Leaflet | none found | ideas only |
| FlorentB974/mini-melb | MapLibre, data snapshot scripts | none found | data sources |
| KataLiu/suburban-insight | Melbourne suburb comparison, ABS data | none found | later layers |
| SharlEclair/transit-desert-platform | r5py, H3, DuckDB | MIT | later access layers |
| AhmadAmmar/urban-form-explorer | walkability from OpenStreetMap | MIT | later layers |
| benjamintd/chronotrains | precomputed isochrones | MIT | plan B pattern |
| r5py/r5py, conveyal/r5 | research-grade routing | MIT (r5py also GPL) | accuracy test, plan B |
| donny/ovenbird | old suburb map | none found | nothing |

## Versions seen (npm, 27 December 2026)
minotor 13.0.5 (major since 30 Oct 2026); maplibre-gl 6.23.1 (major since 22 Jul); react 19.3.1; vite 8.4.6; typescript 7.1.2; hono 5.0.6 (major since 8 Dec); vitest 5.1.2; deck.gl 10.0.0 (2 days old, not used); vaul last published Dec 2024 (not used). react-map-gl documents support for MapLibre 4, 5 and 6 from 8.1.

## Remaining risks
1. **minotor** has one maintainer and 13 major versions in under two years. Controls: exact pin, one adapter folder, plan B.
2. **It routes from stops, not map points**, so we add the walking step. Speed is untested: M0 c.
3. **Victorian feed compatibility** is untested: M0 a.
4. **Straight-line walking** ignores rivers and freeways. The r5py comparison shows how much this matters.
5. **Driving** is suburb to suburb, without traffic.
6. **Photon** can throttle or go down. Suburb and station search still work.
7. **Free plans can change.** The output is plain static files, so moving host is cheap.

Nothing here was run against the real Melbourne data. M0 exists to do that.

## Sources
- https://github.com/filippofinke/swissreach and https://github.com/aubryio/minotor
- https://maplibre.org/maplibre-gl-js/docs/guides/v5-to-v6-migration-guide/
- https://opendata.transport.vic.gov.au/dataset/gtfs-schedule
- https://docs.github.com/actions/reference/github-hosted-runners-reference
- https://docs.github.com/actions/managing-workflow-runs/disabling-and-enabling-a-workflow
- https://arxiv.org/abs/2406.09834 and https://arxiv.org/html/2604.09515 (models and changing APIs)
- https://wiki.openstreetmap.org/wiki/Photon
