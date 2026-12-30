# Data sources for current and future layers

Checked December 2026. "Confirmed" means a search or earlier inspection showed the publisher page. The Vicmap Admin rows were built and measured by `scripts/data/build-geography.mjs` on 2026-12-28 (provenance in `public/data/metadata.json`).

Trust order: 1 government, 2 research or foundation, 3 community. Commercial scraped data is not used.

## MVP
| Data | Source | Licence | Refresh | Trust | Status and caveat |
|---|---|---|---|---|---|
| Locality boundaries (`suburbs.geojson`) | [Vicmap Admin — Locality Polygon aligned to Property](https://discover.data.vic.gov.au/dataset/vicmap-admin-locality-polygon-aligned-to-property), LOCALITY_POLYGON (layer 11 of the Vicmap Admin REST API), Department of Transport and Planning | CC BY 4.0 | ongoing (layer `lastEditDate` 2026-12-18) | 1 | built 2026-12-28: 752 candidates in the coverage bbox, 546 published, 21 numerical slivers logged; bounded localities only (no unbounded neighbourhoods) |
| LGA boundaries, metropolitan perimeter, regional context (`lgas.geojson`, `metro-boundary.geojson`, `regional-context-lgas.geojson`) | [Vicmap Admin — LGA Polygon aligned to Property](https://discover.data.vic.gov.au/dataset/vicmap-admin-local-government-area-lga-polygon-aligned-to-property), LGA_POLYGON (layer 9), Department of Transport and Planning | CC BY 4.0 | ongoing (layer `lastEditDate` 2026-12-18) | 1 | built 2026-12-28: 31 metro LGAs, 17 regional context LGAs; the perimeter is Urbanica's dissolve of the 31 polygons, a derived product — see `docs/GEOGRAPHIC-SCOPE.md` |
| Which 31 councils are metropolitan | [Victorian Government — Metropolitan Melbourne](https://liveinmelbourne.vic.gov.au/discover/melbourne/metropolitan-melbourne) | — | — | 1 | verified 2026-12-28: 31 names, same as `config/city.json` |
| Timetables | Transport Victoria GTFS Schedule | CC BY 4.0 | weekly | 1 | confirmed; covers a limited period |
| Roads | OpenStreetMap | ODbL | continuous | 3 | share-alike applies to derived data |
| Facts, landmarks, photos | Wikipedia, Wikidata, Wikimedia Commons | per item | continuous | 3 | check each credit |
| Address search | Photon | OSM data | live | 3 | no guarantee |

The search box's `public/data/search-index.json` is a derived product, not a new
source: `scripts/data/build-search-index.mjs` builds it from the files above —
the detail tiles (OpenStreetMap via the Protomaps daily build, ODbL 1.0), the
Vicmap parks and water polygons and the locality boundaries (CC BY 4.0) — so
its source block credits both. Only the labelled street kinds (freeway,
arterial, street) are indexed: lanes and footpaths are never labelled on the
map, so their names are not visibly present to search.

## Later layers
| Layer | Source | Licence | Refresh | Trust | Caveat |
|---|---|---|---|---|---|
| Rent | [Homes Victoria Rental Report: rents by suburb](https://discover.data.vic.gov.au/dataset/rental-report-quarterly-moving-annual-rents-by-suburb-and-town) | CC BY 4.0 | quarterly | 1 | from rental bonds; June 2026 released Nov 2026; match area names |
| House prices | [Valuer-General sales statistics](https://www.land.vic.gov.au/valuations/resources-and-reports/property-sales-statistics/) | check per file | quarterly | 1 | medians; some suburbs have too few sales |
| Census (people, income, travel to work) | ABS 2021 now; [2026 releases](https://www.abs.gov.au/census/guide-census-data/2026-census-product-guide/2026) | ABS terms | five-yearly | 1 | 2026: June 2027, October 2027, early to mid 2028 |
| School zones | [Victorian Government School Zones 2027](https://discover.data.vic.gov.au/dataset/victorian-government-school-zones-2027) | CC BY 4.0 | yearly | 1 | for enrolment; not for property decisions; government schools only |
| Planning zones and overlays | [Vicmap Planning](https://discover.data.vic.gov.au/dataset/vicmap-planning) | CC BY 4.0 | ongoing | 1 | very large; needs tiling |
| Activity centres | [Plan Melbourne map files](https://www.planning.vic.gov.au/guides-and-resources/strategies-and-initiatives/melbournes-strategic-planning-history/plan-melbourne/the-map-room) | check | irregular | 1 | newer centre plans were in draft in 2026; confirm current boundaries |
| Public open space | MVP uses Vicmap Features of Interest reserves (park, gardens, city square, conservation park, zoo), data.vic, CC BY 4.0. [VEAC Open Space Inventory](https://discover.data.vic.gov.au/en_AU/dataset/veac-metropolitan-melbourne-open-space-inventory) was the first choice but its files only come through the DEECA Datashare order cart, which needs an account login (checked December 2026) | CC BY 4.0 | irregular | 1 | VEAC covers the 31 councils and excludes schools and cemeteries; the FOI stand-in has no such guarantee, so re-check park coverage if the map ever shows gaps |
| Heat and vegetation | [Urban Heat Islands and Vegetation 2018](https://discover.data.vic.gov.au/dataset/metropolitan-melbourne-urban-heat-islands-and-urban-vegetation-2018) | CC BY 4.0 | unknown | 1 | dated: 2018 |
| Tree canopy | City of Melbourne open data | check per set | irregular | 1 | one council only |
| Crime | [Crime Statistics Agency](https://www.crimestatistics.vic.gov.au/crime-statistics) | CC BY | quarterly | 1 | reporting bias; no safety scores |
| Cafés, shops, services | [Overture Places](https://docs.overturemaps.org/guides/places/) and OpenStreetMap | CDLA-Permissive and others; ODbL | monthly; continuous | 2; 3 | Overture schema changes, so pin a release |
| Café accuracy check | City of Melbourne CLUE seating data | check | yearly | 1 | one council only |
| Liveability | Australian Urban Observatory | terms not confirmed | 2024 latest seen | 2 | ask before reusing |

## Not yet researched
Hospitals, libraries and community services; station patronage; building approvals and population projections; flood and bushfire overlays in detail.

## Rules for every layer
1. Record publisher, licence, data date and download address beside the file.
2. Use the data.vic.gov.au or publisher page over mirrors; mirrors may show an older licence version.
3. Keep one suburb-name matching table, because publishers group and spell areas differently.
4. Never present a missing value as zero.
5. Show the data date to users.
