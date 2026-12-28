# Geographic scope — Metropolitan Melbourne, 31 local government areas

Status: Phase 0 audit complete and Phase 1 certified build applied (Agent A, geographic-integrity pack). This document is the single statement of what Urbanica's active coverage is, where the perimeter comes from, what is deliberately excluded, and what the data cannot show. It implements `spec.md` §2–§6 and `docs/GEOGRAPHIC-BOUNDARIES.md`; `orchestrator/CONTRACTS.md` fixes the file interfaces.

All timestamps below are UTC as recorded by the build host clock (`date -u`). The build ran on 2026-12-28 between 19:58 and 20:12 UTC, which is 2026-12-29 local time (UTC+8).

## 1. The decision

**Active coverage is Metropolitan Melbourne represented by the complete boundaries of the 31 metropolitan local government areas named by the Victorian Government's public-facing Metropolitan Melbourne page.** The perimeter shown on the map is a dissolve of the current Vicmap Admin property-aligned polygons of those 31 LGAs. Nothing else is in active coverage: no part of any other LGA, no partial shire, no growth-corridor land.

The canonical list is maintained once, in `config/city.json` → `metro.lgaNames` (Vicmap `lga_name`, upper case). The schema `config/city.schema.json` pins exactly those 31 values and rejects every other key under `metro`; the builder, the regression tests and `public/data/metadata.json` all read the list from there.

Verification of the list (live, 2026-12-28): <https://liveinmelbourne.vic.gov.au/discover/melbourne/metropolitan-melbourne> states that Victoria has 79 local government areas, 31 of them in metropolitan Melbourne, and names Banyule, Bayside, Boroondara, Brimbank, Cardinia, Casey, Darebin, Frankston, Glen Eira, Greater Dandenong, Hobsons Bay, Hume, Kingston, Knox, Manningham, Maribyrnong, Maroondah, Melbourne, Melton, Merri-bek, Monash, Moonee Valley, Mornington Peninsula, Nillumbik, Port Phillip, Stonnington, Whitehorse, Whittlesea, Wyndham, Yarra and Yarra Ranges — the same 31 names as `spec.md` §2.1, with the same spelling (`Merri-bek`). The page does not mention Mitchell Shire or the Urban Growth Boundary. It also uses "Greater Melbourne" as an alternative name for the area; Urbanica does **not** use that phrase for the 31 LGAs (see §4).

Each of the 31 names matches exactly one feature of the live Vicmap Admin `LGA_POLYGON` layer (87 features state-wide on 2026-12-28); the build fails if any name matches zero or more than one feature.

## 2. Terminology

| Say | Do not say |
|---|---|
| **Metropolitan Melbourne — 31 local government areas** (the coverage label) | "the gazetted metropolitan boundary" |
| "Coverage perimeter derived from the official boundaries of the 31 metropolitan LGAs" (methodology) | "the Urban Growth Boundary", "the Melbourne boundary" |
| "locality" (methodology and attribution); "suburb" is acceptable in search copy | "suburb" in attribution or methodology |
| "Outside MVP coverage" for adjoining regional LGAs | "locked", "Greater Melbourne" for regional context |
| "bounded locality" for a Vicmap Admin locality polygon | "neighbourhood" for the same thing |

The perimeter is a **derived** product (`public/data/metro-boundary.geojson`, one feature with `id: "metro-31-lga"`, `label`, `derivedFrom: "Vicmap Admin — LGA_POLYGON (aligned to Property), dissolved"` and `lgaCount: 31`). No Victorian agency publishes a "Metropolitan Melbourne boundary polygon"; the government source identifies the 31 councils, and Urbanica dissolves their official LGA polygons. The source LGA polygons and the derived perimeter are separate data products and are never merged.

## 3. Source hierarchy

1. **Victorian Government, Metropolitan Melbourne** (<https://liveinmelbourne.vic.gov.au/discover/melbourne/metropolitan-melbourne>) — the authority for *which* 31 councils.
2. **Vicmap Admin — Local Government Area Polygon aligned to Property** (`LGA_POLYGON`, layer 9 of <https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Admin/FeatureServer>; catalogue <https://discover.data.vic.gov.au/dataset/vicmap-admin-local-government-area-lga-polygon-aligned-to-property>) — the authority for the LGA geometry. Catalogue organisation: Department of Transport and Planning. Licence CC BY 4.0. "LGA's are as defined by Local Government Victoria". Aligned to Vicmap Property.
3. **Vicmap Admin — Locality Polygon aligned to Property** (`LOCALITY_POLYGON`, layer 11 of the same service; catalogue <https://discover.data.vic.gov.au/dataset/vicmap-admin-locality-polygon-aligned-to-property>) — the authority for locality geometry. Same organisation and licence. "Locality Boundaries are as defined by Local Governments and registered by the Registrar of Geographic Names (GeoNames). The Vicmap Admin Locality data only contains Bounded Localities (LOCB) … unbounded localities/neighbourhoods (LOCU or NBHD) … are NOT contained."
4. **Planning Practice Note 82** (<https://www.planning.vic.gov.au/guides-and-resources/guides/planning-practice-notes/applying-the-metropolitan-planning-levy>) — context only, for §4.
5. **ABS Greater Capital City Statistical Areas** — a separate statistical geography (§4). The ABS site returned an outage notice on 2026-12-28 ("The ABS website is currently unavailable … service expected to resume from 9am 4 January 2027 AEDT"), so the GCCSA distinction below rests on `spec.md` §2.4 and the ABS definition quoted there, not on a live check.

Only the property-aligned layers are used for analysis. The topographically aligned layers in the same service (`AD_LGA_AREA_POLYGON`, layer 10; `AD_LOCALITY_AREA_POLYGON`, layer 12) are never mixed with them.

Live layer metadata on 2026-12-28 (saved under `docs/progress/evidence/A-GEOGRAPHY/vicmap-admin-*.json`): service `Vicmap_Admin`, ArcGIS version 12, source spatial reference Web Mercator (102100), `maxRecordCount` 2000, `supportsPagination: true`. Layer 9 `lastEditDate` 2026-12-18T22:50:54Z, 87 features; layer 11 `lastEditDate` 2026-12-18T22:53:08Z, 2,973 features. Fields are listed in `public/data/metadata.json`.

## 4. Exclusions and distinctions

**Mitchell Shire is excluded from active coverage.** The retired build included the part of Mitchell inside the GAIC growth corridors (Vicmap Planning `PLAN_UGA`, `zone_code='GAIC'`): 7 polygons, 36.96 km², measured on 2026-12-28. That logic, its config keys (`metro.extraLgasInsideUrbanGrowthBoundary`, `metro.bboxWgs84`, `dropBelowAreaM2`, `sources.urbanGrowthArea`) and the Vicmap Planning dependency are gone from the pipeline.

Why PPN82 does not change this: Planning Practice Note 82 (*Applying the metropolitan planning levy*, page updated 13/03/26) describes a levy under section 96P of the *Planning and Environment Act 1987* on planning-permit applications for development in the Melbourne metropolitan area above a value threshold ($1,311,000 for 2025-26). Its table of levy-affected areas lists "Mitchell (inside the Urban Growth Boundary)" as one row. That row defines a **levy jurisdiction**: land in Mitchell Shire inside the UGB pays the levy. It says nothing about which councils make up Metropolitan Melbourne, it does not define a polygon for general use, and it is not a statement that Mitchell is a metropolitan council. The 31-LGA definition comes from the Victorian Government's metropolitan Melbourne page, which Mitchell is not on. If the levy area or the UGB is ever shown, it must be a separate, explicitly named planning overlay with its own source, effective date and legend entry.

| Geography | What it is | Urbanica use |
|---|---|---|
| Metropolitan Melbourne, 31 LGAs | the Victorian Government's public-facing grouping of 31 councils | **active coverage** and the derived perimeter |
| Urban Growth Boundary (UGB) | statutory boundary for urban development (Vicmap Planning) | not used; optional future overlay |
| Metropolitan Planning Levy affected area | levy jurisdiction under s 96P incl. Mitchell inside the UGB | not used; never a coverage definition |
| ABS Greater Melbourne GCCSA | statistical geography for the capital city's functional area/labour market | not used; a separate future statistical layer |
| continuous built-up urban area | morphological footprint | not used; rural fringes inside the 31 LGAs are in coverage |

The liveinmelbourne page calls the area "Also known as Greater Melbourne". Urbanica reserves "Greater Melbourne" for the ABS GCCSA and never uses it for the 31 LGAs or for regional context, so the administrative and statistical geographies are never conflated in the interface.

## 5. Localities: naming and identity

Localities come from `LOCALITY_POLYGON` clipped to the 31-LGA coverage. Every feature carries the Vicmap identifiers: `localityName` (as published), `gazettedName`, `vicnamesId`, `pfi`, `ufi`. The app's `suburbId` rule is unchanged (`locality_name` lower-cased, non-alphanumerics to `-`; duplicates get `-2`, `-3`… in `pfi` order), so content files and rent keys keep working.

Vicmap disambiguates some names with a suffix — `BELLFIELD (GREATER MELBOURNE)`, `HILLSIDE (GREATER MELBOURNE)`, `SPRINGFIELD (ROMSEY)`, `THOMSON (GEELONG)` — with the plain name in `gazetted_locality_name`. The `name` and `suburbId` rules follow `locality_name`, as before; `gazettedName` exposes the plain name.

A locality that straddles the perimeter is kept as a clipped part, never dropped for being small. The parts are real: on 2026-12-28 the largest are Little River (37.4 % of the locality inside, its Wyndham part), Beveridge (34.3 %, its City of Whittlesea part), Kinglake West (41.0 %), Parwan (34.6 %), Kinglake (33.7 %) and Clarkefield (16.0 %). The clipped parts are reported in `public/data/qa-report.json` with their full and clipped areas.

## 6. Limitations

- **Bounded localities only.** Vicmap Admin Locality Polygon contains bounded localities (LOCB). Unbounded localities and neighbourhoods (LOCU/NBHD — for example most inner-city neighbourhood names) are not in the source and cannot appear. The map must not imply that every Melbourne neighbourhood name is a polygon.
- **Localities do not tile the LGAs.** The union of locality polygons is not required to cover every hectare of the 31 LGAs (roads, water, unlocalised land). Gaps are source coverage, not build errors, and are not filled.
- **Two layers, one alignment.** LGA and locality polygons are both aligned to Vicmap Property, but where a locality boundary runs along an LGA boundary the two edges can differ by a sub-metre hairline. The build treats clipped parts narrower than 1 m as numerical slivers and lists each one in the QA report; it never drops a positive-area part wider than that.
- **Derived perimeter.** The perimeter is a derived product of the LGA polygons; it inherits their currency (`lastEditDate` 2026-12-18) and is not an official boundary dataset in its own right.
- **Display geometry is simplified.** Published polygons are simplified for the web and measured against the analytical geometry (maximum boundary displacement and relative area change are in `metadata.json`; localities 40 m, LGAs and perimeter 25 m); they must not be described as unmodified source geometry.
- **Positional precision.** Source coordinates are served in WGS84 (GDA2020/GDA94 treated as equivalent by the service) and published rounded to 1e-5° (about 1 m). Nothing in Urbanica should be read as survey or cadastral precision.

## 7. Phase 0 data audit of the retired build

Measured on 2026-12-28 with `scripts/data/audit-legacy-coverage.mjs` against the shipped `public/data/suburbs.geojson` (sha256 `ff43fb25…d12f995`, 489 features, 35 inner, extent 144.4441 / −38.3927 / 145.7650 / −37.4022) and the live source (1,021 localities fetched in the 31-LGA bounding box expanded by 0.25°). Evidence: `docs/progress/evidence/A-GEOGRAPHY/legacy-coverage-audit.json`. Areas in EPSG:7855 (GDA2020 / MGA zone 55).

| Finding | Number |
|---|---|
| 31-LGA coverage area (dissolve) | 8,824.648 km², one part, no holes |
| Sum of the 31 LGA polygons | 8,824.648 km² (no overlaps between LGAs) |
| Legacy coverage area (31 LGAs + Mitchell ∩ GAIC) | 8,861.609 km² |
| Localities with any area inside the 31-LGA coverage | 557 by rounded area; the certified build counts 567 clipped features, 21 of them hairline slivers below 0.5 m² that round to 0 |
| Localities inside the legacy coverage | 557 by rounded area |
| Shipped localities (kept) | 489 |
| Published by the certified build (2026-12-28) | 546 (567 touching the coverage − 21 logged slivers; 24 partial) |
| Localities dropped by the fixed envelope `[144.53, −38.35, 145.55, −37.3]` | 69 |
| Localities dropped by the blanket 50,000 m² rule | 9 |
| Localities present only through Mitchell ∩ GAIC | 0 (Beveridge was also inside the City of Whittlesea) |

The fixed envelope dropped every locality that lay wholly outside it even though it intersects the coverage: on the Mornington Peninsula, **Flinders, Cape Schanck, Rye, Blairgowrie, St Andrews Beach, Tootgarook, Main Ridge, Red Hill South, Shoreham, Somers, Merricks, Point Leo, Boneo, Fingal, Balnarring Beach, Merricks Beach and Capel Sound**; in the Yarra Ranges, **Warburton, East Warburton, Wesburn, Millgrove, Yarra Junction, Powelltown, Gladysdale, Three Bridges, McMahons Creek, Big Pats Creek, Reefton, Narbethong, Marysville, Cambarville, Gilderoy, Fernshaw, Don Valley and Toorongo**; and around Cardinia, Baw Baw, Moorabool and Melton, **Bunyip, Bunyip North, Garfield, Garfield North, Longwarry, Longwarry North, Heath Hill, Maryknoll, Catani, Iona, Lang Lang East, Nyora, Modella, Yannathan, Tonimbuk, Labertouche, Loch Valley, Balliang, Balliang East, Parwan, Long Forest and Hopetoun Park** (several of these are regional localities of which only a small part lies inside the coverage; the audit lists the exact area for each). The envelope's south edge (−38.35) sat inside the Mornington Peninsula and its east edge (145.55) inside the Yarra Ranges.

The 50,000 m² rule dropped nine localities: Gisborne (15,221 m² inside the coverage, four real parts along its boundary with Hume and Melton), Clonbinane (42 m²), Wallan (37 m²), Gisborne South (35 m²), Castella (20 m²), Pheasant Creek (7 m²), Coimadai, Riddells Creek and Point Wilson (all below 1 m² — hairlines along shared borders). Only Gisborne is a real area; the rest are numerical slivers.

Mitchell: Beveridge (vicnames 100375) was shipped as a metro locality. The live source shows the **Beveridge locality polygon straddles the Mitchell/Whittlesea boundary: 38.3 km² (34.3 %) lies inside the City of Whittlesea and 73.4 km² (65.7 %) inside Mitchell Shire**. Under the 31-LGA rule its Whittlesea part remains in coverage and its Mitchell part is clipped away; the brief's expectation that Beveridge disappears entirely was not supported by the source and the tests assert the source truth (no Mitchell geometry inside active coverage). Wallan, Kilmore, Seymour and Wandong are outside the coverage (Wallan's 37 m² "inside" is a hairline sliver, logged).
