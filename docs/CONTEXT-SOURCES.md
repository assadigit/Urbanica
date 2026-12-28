# Context sources — strategic centres published, Hoddle Grid / central-city outline BLOCKED

Agent D (context data). Every statement below was checked against the live source on **2026-12-28 UTC** (2026-12-29 AEDT). `retrievedOn` in the data file is the UTC date of the build. Nothing in these layers alters the 31-LGA coverage.

## 1. Decisions

| Item | Decision | Status |
|---|---|---|
| `strategic-centres.geojson` | 9 existing Metropolitan Activity Centres (6 from activity-centre zones, 3 from gazetted localities), 1 future centre (gazetted locality), Melbourne central city anchor (gazetted locality) | **published, 11 features** |
| Cloverton (future) | named by Plan for Victoria; **not a gazetted bounded locality** (Vicmap Admin `LOCALITY_POLYGON` query at build time returns none) and Map 12 digitisation not performed (§5) | omitted |
| `central-city-context.geojson` (Hoddle Grid outline) | no machine-readable official polygon; **no official text naming the bounding streets could be read** from this environment, so the spec §8.6-A street-centreline derivation was not performed | **BLOCKED — file not written** |
| `central-precincts.geojson` | optional; the named local areas (Docklands, Southbank, …) are plan figures without machine-readable geometry | not written |

## 2. Source log (all fetched 2026-12-28 UTC)

| # | Source | Publisher | Version / date shown | Retrieved (UTC) | What was obtained |
|---|---|---|---|---|---|
| S1 | Planning Schemes Online — page `https://planning-schemes.app.planning.vic.gov.au/Melbourne/ordinance/11.03-1S` and its API `https://api.app.planning.vic.gov.au/planning/v2/...` | Department of Transport and Planning | Melbourne Planning Scheme **GC327, gazetted 21/12/2026** | 19:58–20:23 | Scheme records (`/schemes/`), clause tree (`/ordinance/scheme/melb/nav`), ordinance records 11.03-1S (22784092), 11.03-1R (22784093), 11.03-6L-09 Hoddle Grid (22784107). The API host returns HTTP 403 to the sandbox IP; records were read through the WebFetch tool (model-summarised JSON, identifiers quoted as returned). |
| S2 | `https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets` (full catalogue, 240 datasets) | City of Melbourne | live catalogue | 20:04 | No Hoddle Grid / CBD / central city / activity-centre boundary dataset (only `municipal-boundary`). |
| S3 | Vicmap Planning `PLAN_ZONE` — `https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Planning/FeatureServer/3/query?where=zone_code LIKE 'ACZ%'` (catalogue `https://discover.data.vic.gov.au/dataset/vicmap-planning-api`, CC BY 4.0) | Department of Transport and Planning (Vicmap) | service `lastEditDate` 2026-12-26T01:20:26Z | 20:05, 20:24, 20:35 | 214 Activity Centre Zone polygons (zone_code ACZ/ACZ1/ACZ2/ACZ3; none in Whitehorse, Hume, Greater Dandenong or Melton) with pfi, ufi, lga, zone_code, gaz_begin_date. |
| S4 | Vicmap Admin `LOCALITY_POLYGON` — `https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Admin/FeatureServer/11/query` (catalogue `https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api`, CC BY 4.0) | DEECA (Vicmap) | service edited 2026-12-18 | 20:24, 20:33, 20:35 | Bounded localities MELBOURNE (pfi 205410007), BOX HILL (205410187), BROADMEADOWS (205409926), DANDENONG (205409902), COBBLEBANK (425646095); **CLOVERTON: no feature**. Also the locality cross-check for each activity-centre zone set. |
| S5 | Plan for Victoria written plan — `https://www.planning.vic.gov.au/__data/assets/pdf_file/0033/739473/Final-Plan-for-Victoria-For-Web.pdf` (47 pages, PDF created 2025-03-06) | Victorian Government | 2025 | 20:07 | Legend table "About the legend symbols": *"The metropolitan activity centres are Box Hill (Suburban Rail Loop East Precinct), Broadmeadows, Cloverton (future), Cobblebank (future), Dandenong, Epping, Footscray, Fountain Gate-Narre Warren, Frankston, Ringwood and Sunshine."* and *"Melbourne central city — The state's central location for commercial, retail and entertainment … It will expand into adjacent urban renewal areas."* Excerpt: `docs/progress/evidence/D-CONTEXT-DATA/plan-for-victoria-legend-excerpt.txt`. |
| S6 | Plan for Victoria Map 12 "Melbourne and Geelong in the future" — `https://www.planning.vic.gov.au/__data/assets/image/0022/736042/250220-Melbourne-Framework-Plan-2.jpg` (4961×3508) | Victorian Government | 2025 | 20:07 | Centres are point symbols with labels (scale bar 0–20 km, no graticule); Melbourne central city is a point symbol without a boundary. Downscaled copy (1100 px, 167 KB) in the evidence folder. |
| S7 | `https://www.planning.vic.gov.au/guides-and-resources/guides/all-guides/activity-centres-guidance` | Department of Transport and Planning | live page | ~20:06 | Defines the centre hierarchy; lists Major activity centres only (no MAC list). |
| S8 | `https://discover.data.vic.gov.au/api/3/action/package_search` ("activity centres", "plan for victoria", "hoddle", "structure plan") | data.vic | live catalogue | ~20:10 | No state-wide activity-centre point/boundary dataset (only City of Casey local centres, Plan Melbourne partnership regions, SRL planning area). |
| S9 | City of Melbourne neighbourhood page — `https://participate.melbourne.vic.gov.au/participate-3000/rediscover-our-neighbourhood` (spec §3 item 7) and `https://www.melbourne.vic.gov.au/search?query=Hoddle%20Grid` | City of Melbourne | — | 20:33 | **Not readable from the sandbox**: "Request blocked | Social Point" and CloudFront "403 ERROR — Request blocked" in a real Chromium session; WebFetch/WebSearch returned the tool quota error (429). No bounding-street description was read. |

Notes: (a) The brief's PDF link `…/250227-Final-Digital-Plan-for-Victoria-V.01.pdf` resolves to "Page not found"; the current written plan is the `Final-Plan-for-Victoria-For-Web.pdf` asset (same asset id 0033/739473). (b) planning.vic.gov.au serves a Cloudflare challenge to scripts; S5–S7 were retrieved with a headless Chromium session.

## 3. Strategic centres — published features

**Method A — activity-centre zone (6 centres).** Point-on-surface (interior point farthest from any edge, three-level grid search) of **all polygons of the centre's Activity Centre Zone schedule** in Vicmap Planning `PLAN_ZONE` (Clause 37.08 of the scheme). The zone set is the adopted planning-scheme geography for the centre; the point is a label anchor, not a centre boundary. `positionalUncertaintyM` = half the bounding-box diagonal of the polygon set (rounded up to 50 m) — representative-point uncertainty, not cadastral precision (Vicmap zone polygons are property-aligned, ≈1–2 m).

**Method B — gazetted locality (3 existing + 1 future).** Used only where the centre's planning scheme has no Activity Centre Zone: point-on-surface of the gazetted bounded locality of the same name (Vicmap Admin `LOCALITY_POLYGON`, aligned to Property). The locality is an administrative geography, not an adopted activity-centre boundary; `positionalUncertaintyM` = half the bounding-box diagonal of the locality (1.5–3 km) and is recorded per feature.

| Centre (`centreId`) | Status | Method / basis | Localities containing polygon centres | Point (lon, lat) | Uncertainty |
|---|---|---|---|---|---|
| Box Hill (`box-hill`) | existing | B — locality BOX HILL, pfi 205410187 (plan name "Box Hill (Suburban Rail Loop East Precinct)") | BOX HILL | 145.12406, -37.82129 | 1550 m |
| Broadmeadows (`broadmeadows`) | existing | B — locality BROADMEADOWS, pfi 205409926 | BROADMEADOWS | 144.9288, -37.68499 | 2950 m |
| Dandenong (`dandenong`) | existing | B — locality DANDENONG, pfi 205409902 | DANDENONG | 145.21353, -37.98324 | 2800 m |
| Cobblebank (`cobblebank`) | **future** | B — locality COBBLEBANK, pfi 425646095 | COBBLEBANK | 144.6063, -37.70672 | 2500 m |
| Epping (`epping`) | existing | A — Whittlesea GC327 21/12/2026, ACZ1 (8 polygons) | EPPING 7, LALOR 1 | 145.01758, -37.64748 | 1550 m |
| Footscray (`footscray`) | existing | A — Maribyrnong GC327 21/12/2026, ACZ1 (14) | FOOTSCRAY 13, SEDDON 1 | 144.90286, -37.80277 | 1250 m |
| Frankston (`frankston`) | existing | A — Frankston GC327 21/12/2026, ACZ1 (9) | FRANKSTON 9 | 145.12307, -38.14449 | 1300 m |
| Fountain Gate-Narre Warren (`fountain-gate-narre-warren`) | existing | A — Casey VC330 15/12/2026, ACZ2 (3) | NARRE WARREN 3 | 145.30348, -38.018 | 1300 m |
| Ringwood (`ringwood`) | existing | A — Maroondah GC327 21/12/2026, ACZ1 (13) | RINGWOOD 12, RINGWOOD EAST 1 | 145.22369, -37.81387 | 1350 m |
| Sunshine (`sunshine`) | existing | A — Brimbank VC330 15/12/2026, ACZ1 (6) | SUNSHINE 2, SUNSHINE NORTH 3, ALBION 1 | 144.83059, -37.78111 | 1300 m |
| Melbourne central city (`melbourne-central-city`, `placeType: central_city`) | existing | B — locality MELBOURNE, pfi 205410007 | MELBOURNE | 144.9643, -37.81329 | 3550 m |

Feature names drop the plan's parenthetical qualifiers ("(future)", "(Suburban Rail Loop East Precinct)"); `status` carries the future/existing distinction. The spelt form "Fountain Gate-Narre Warren" follows the plan text (the spec uses an en dash). Per-feature pfi lists, bounding boxes, clearances and the locality cross-check URLs are written by the build to `docs/progress/evidence/D-CONTEXT-DATA/centre-selection.json`; the Activity Centre Zone extract is `vicmap-acz-polygons-2026-12-28.csv`.

**Central-city anchor caveat.** Plan for Victoria shows "Melbourne central city" as a symbol without a boundary, and the planning scheme's Hoddle Grid local-area boundary has no machine-readable geometry (§4). The point is the interior point of the gazetted bounded locality MELBOURNE — a label anchor only, not a central-city boundary.

**Unverified link in the chain (method A).** The Activity Centre Zone schedule texts (Clause 37.08 schedules: Maroondah 22781223, Maribyrnong 22779451, Brimbank 22696238, Frankston 22769573, Casey 22715404/22715420, Whittlesea 22696238-series) carry generic titles and could not be read before the WebFetch quota ended; each zone set is tied to its centre by the scheme's single ACZ schedule covering that centre plus the locality coincidence above. Frankston's scheme additionally has the local policy "11.03-1L-02 Frankston Metropolitan Activity Centre". Casey ACZ1 was checked and is **Cranbourne** (not a Plan for Victoria MAC), so Fountain Gate-Narre Warren uses ACZ2.

## 4. Hoddle Grid / central city — BLOCKED

- **In-force instrument.** Melbourne Planning Scheme (GC327, gazetted 21/12/2026). The Hoddle Grid local policy is **Clause 11.03-6L-09 "Hoddle Grid"** (LPP, amendment C409melb, gazetted 21/09/2022): *"This policy applies to the area shown as 'Local Area Boundary' on the Hoddle Grid Plan to this clause."* The "Hoddle Grid Plan" is a figure of that clause. **Clause 11.03-1S** named in the brief is the State policy "Activity centres and precincts" (VC300, 16/04/2026) and contains no Hoddle Grid Plan; spec §3 item 6 should be corrected (REQUEST in the progress file).
- **Machine-readable polygon?** None found: the ordinance record has no image or geometry for the plan; Vicmap Planning has no local-area layer; the City of Melbourne open data catalogue (240 datasets) has no Hoddle Grid / CBD / central city boundary. The Capital City Zone (CCZ1–7) is a zone, not the local-area boundary, and the policy text itself distinguishes the two.
- **Street-centreline derivation (spec §8.6-A fallback) — not performed.** It requires an official description that names the bounding streets. Channels tried on 2026-12-28 (S9): the City of Melbourne engagement page and website are bot-blocked for the sandbox (CloudFront 403 / "Request blocked") even in a real browser; WebFetch and WebSearch returned quota errors; the planning-schemes API (which serves the clause PDF and figure) returns HTTP 403 to the sandbox IP. The clause text that was read (S1) mentions Victoria Street and Flinders Street only in built-form strategies, not as a boundary definition. Without a read source the streets would be chosen from memory, which the evidence standard forbids — so no outline was published and no geometry was inferred from the Map 12 picture.
- **Terminology.** "Hoddle Grid" = the planning-scheme local area of Clause 11.03-6L-09; "Melbourne central city" = the Plan for Victoria strategic concept (central location that "will expand into adjacent urban renewal areas"); "CBD" = colloquial. They are not the same extent and must not share one label. When an outline is produced from the Hoddle Grid Plan or from officially named streets it must be labelled **"Indicative CBD / Hoddle Grid extent"** (`geometryStatus: "indicative_derived"`) unless an official polygon appears, in which case **"Hoddle Grid (CBD core)"** (`official_source`).
- **Options for the owner.** (1) From a network outside the blocks, save the Hoddle Grid Plan figure (clause PDF `https://api.app.planning.vic.gov.au/planning/v2/generate/melb/ordinanceId/22784107`) or the City of Melbourne page text that names the bounding streets under `docs/progress/evidence/D-CONTEXT-DATA/`; Agent D then derives the outline from the OSM street centrelines of the named streets (the repo's CBD grid cells) with measured street widths and ≈ half-width uncertainty. (2) Keep the central-city point marker only (current state).

## 5. Omitted centres — why and what would unblock them

- **Cloverton (future).** Not a gazetted bounded locality (Vicmap Admin query at build time returns no `CLOVERTON` feature; the build logs the omission). The remaining authoritative option is digitising the Plan for Victoria Map 12 point symbol, which needs a documented georeferencing of the map (scale bar 0–20 km, no graticule; expected uncertainty ±500–1000 m). Not done in this session; the point was not guessed.
- **Central precincts.** Docklands (11.03-6L-03), Southbank (11.03-6L-12), Arden (11.03-6L-01), Macaulay (11.03-6L-16), Parkville (11.03-6L-11) and Fishermans Bend (11.03-6L-06/07) are local-policy sections with plan figures only; no verified boundary or named point, so `central-precincts.geojson` is not written.

## 6. Build and tests

```
node scripts/context/build-context.mjs --evidence docs/progress/evidence/D-CONTEXT-DATA
npx vitest run scripts/context/context.test.mjs     # also part of `npm test`
```

The build fetches Vicmap Planning `PLAN_ZONE` (ACZ) and Vicmap Admin `LOCALITY_POLYGON`, derives the points (method A/B above), rounds coordinates to 1e-5 and writes atomically (≤ 60 KB). It never writes the CBD outline (no verified source) and exits non-zero if a source fails. Tests (no network): schema/property presence and enums, unique ids, coordinate rounding and range, names limited to the Plan for Victoria list, future-status rule, every point inside the coverage (derived from `lgas.geojson`/`metro-boundary.geojson` when present, else from `suburbs.geojson` localities — the case on this branch), coordinate basis and uncertainty recorded, no polygons, https sources, valid dates, CBD file either valid-and-independent-of-coverage or absent-and-documented.

## 7. Known limitations

- Schedule texts not read (see §3); Vicmap zone polygons are the current in-force zones (service last edit 2026-12-26) and were not checked against each scheme's PDF maps.
- Method-B points are locality anchors (1.5–3 km uncertainty): they locate the centre at overview scale and must not be read as the activity-centre core.
- Planning-schemes API values were read through a summarising tool; identifiers and quoted sentences are reproduced as returned, raw JSON was not archived.
- The sandbox clock is UTC: `retrievedOn` = 2026-12-28 (2026-12-29 in Melbourne).
