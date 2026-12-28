# Urbanica — Geographic Integrity & Map Experience Specification

**Version:** 1.1  
**Prepared:** 28 December 2026  
**Status:** Owner-approved implementation brief; execute in ordered phases  
**Target:** Existing Urbanica repository (`assadigit/urbanica`)  
**Purpose:** Correct and independently validate the MVP geographic scope first, then improve map hierarchy, visual presentation and responsive UX without replacing the existing application architecture.

---

## 0. How this document fits the repository

This document is a focused implementation specification for the **geographic coverage, map cartography and map UX**. It supplements the repository's existing `docs/SPEC.md`; it does not replace the product/content contracts, application architecture, build tooling, accessibility requirements or agent ownership rules unrelated to this work.

Where this document conflicts with an earlier geographic statement in `docs/SPEC.md`, `docs/PLAN.md`, `config/city.json`, progress notes or archived documents, **this document is the current owner direction for the geographic scope and map behaviour**. Agent A must reconcile the conflicting repository documentation when the geographic scope is approved in Phase 1. Do not silently leave contradictory definitions in the repository.

Read this file together with:

1. `docs/SPEC.md` — current product and technical baseline.
2. `README.md` and `docs/PLAN.md` if present — current project state and active work.
3. `docs/DECISIONS.md`, `docs/13-data-sources.md`, `config/city.json`, the data-builder scripts, map layers, contracts, tests and progress files.

Do not assume that documentation or deployed data is current merely because it exists. Confirm the actual checked-out commit and the live deployment commit before implementation.

## 1. Product and credibility objective

Urbanica is a Melbourne locality-exploration and visitor-guide map. It is also intended to demonstrate the owner's urban-planning knowledge, ability to interpret Melbourne's geography and care in using authoritative data.

The map must therefore meet a higher standard than visual plausibility:

- Every geographic scope claim must have an identified official basis.
- Every polygon must have traceable source provenance.
- Administrative, statistical and statutory planning geographies must not be conflated.
- Derived geometry must be labelled as derived, not presented as an official standalone boundary dataset.
- No valid locality may disappear because of an arbitrary bounding box, area cutoff or unexplained processing step.
- The map must visually distinguish active MVP coverage from surrounding context without changing, blurring or inventing the underlying boundary.

**Core principle:** authoritative source data in; documented and reproducible spatial operations; independently tested derived geometry out.

## 2. Geographic scope decision

### 2.1 Active MVP coverage

For this MVP, define the active coverage as **Metropolitan Melbourne represented by the complete boundaries of the 31 metropolitan local government areas (LGAs) identified by the Victorian Government's public-facing Metropolitan Melbourne information**.

The 31 LGAs are:

1. Banyule
2. Bayside
3. Boroondara
4. Brimbank
5. Cardinia
6. Casey
7. Darebin
8. Frankston
9. Glen Eira
10. Greater Dandenong
11. Hobsons Bay
12. Hume
13. Kingston
14. Knox
15. Manningham
16. Maribyrnong
17. Maroondah
18. Melbourne
19. Melton
20. Merri-bek
21. Monash
22. Moonee Valley
23. Mornington Peninsula
24. Nillumbik
25. Port Phillip
26. Stonnington
27. Whitehorse
28. Whittlesea
29. Wyndham
30. Yarra
31. Yarra Ranges

The canonical comparison list must be stored once in configuration or a tested data manifest. Do not duplicate independently maintained lists in the data builder, frontend, tests and documentation.

### 2.2 What the map perimeter means

The displayed active coverage perimeter is to be **derived by dissolving the current authoritative Vicmap Admin property-aligned LGA polygons for those 31 councils**.

Important wording:

- Use: **“Metropolitan Melbourne — 31 local government areas”**.
- Use in methodology: **“Coverage perimeter derived from the official boundaries of the 31 metropolitan LGAs.”**
- Avoid claiming that the dissolved output is a separately gazetted or independently published statutory “Metropolitan Melbourne Boundary” polygon. The government source identifies the 31 metropolitan councils; Urbanica derives the single outer perimeter from their official LGA polygons.
- Keep source LGA polygons and the derived dissolved perimeter as separate data products.

Use the complete geometry of each of the 31 LGAs. Do not trim an LGA to the continuous built-up footprint, urban extent, Urban Growth Boundary, a hand-drawn envelope or a perceived suburban edge. The rural fringes inside metropolitan LGAs are part of this chosen administrative coverage model.

### 2.3 Mitchell Shire — excluded from active MVP coverage

**Mitchell Shire is not part of the active 31-LGA MVP coverage.** Do not include all of Mitchell, a partial Mitchell polygon, GAIC land or an inferred growth-corridor selection in the active coverage geometry.

The current Planning Practice Note PPN82 lists “Mitchell (inside the Urban Growth Boundary)” in its table of areas affected by the **Metropolitan Planning Levy**. That is a purpose-specific levy jurisdiction. It is not, by itself, authority to add Mitchell to Urbanica's general Metropolitan Melbourne coverage definition.

Therefore:

- Remove `extraLgasInsideUrbanGrowthBoundary: ["MITCHELL"]` from the active coverage logic.
- Do not use the current `PLAN_UGA` `zone_code='GAIC'` query to construct the MVP perimeter.
- Do not display a partial Mitchell area as active Metropolitan Melbourne in the MVP.
- If Mitchell or the levy coverage is added later, it must be a **separate, explicitly named planning/legislative overlay** with its own legal purpose, source, effective date, metadata and legend. Never merge it silently into the 31-LGA coverage layer.

### 2.4 Do not conflate these geographies

These are different concepts and must remain separate in the code, map legend and methodology:

| Geography | Meaning | MVP use |
|---|---|---|
| Metropolitan Melbourne (31 LGAs) | Victorian Government public-facing metropolitan grouping of 31 councils | **Active coverage definition** |
| Urban Growth Boundary (UGB) | Statutory urban-growth boundary maintained through Victorian planning data | Not the active coverage perimeter; optional future planning overlay |
| Metropolitan Planning Levy affected area | Statutory levy area, including the specified portion of Mitchell inside the UGB | Do not use as the general coverage definition |
| ABS Greater Melbourne GCCSA | Statistical geography designed to represent a capital city's functional area/labour market | Separate future statistical layer only; not interchangeable with 31 LGAs |
| Continuous built-up urban area | Morphological/urbanised footprint | Not the MVP boundary |

No UI element may call the 31-LGA perimeter the UGB. No UI element may imply that the ABS GCCSA and the 31-LGA grouping are identical.

### 2.5 Surrounding areas and future coverage

The map may show adjoining regional LGAs as **context outside the current MVP coverage**. They are not active Urbanica coverage and must not be styled in a way that suggests they belong to the 31-LGA Metropolitan Melbourne scope.

The game-inspired “locked” treatment is a product-availability metaphor only:

- A lock means “not included in this MVP”, not a statutory planning status.
- Use labels such as **“Outside MVP coverage”** or **“Regional Victoria · future exploration”** only where the product roadmap actually intends future exploration.
- Do not call all surrounding regional areas “Greater Melbourne”.
- Do not invent a polygon or smooth arbitrary line to represent an undefined future expansion area.
- If future expansion areas have not been formally selected, treat them as neutral regional context, not promised future coverage.

## 3. Official data sources and source hierarchy

Use the current published source datasets and verify their metadata at the start of the data phase. The following are the intended primary references:

1. **Victorian Government — Metropolitan Melbourne**  
   <https://liveinmelbourne.vic.gov.au/discover/melbourne/metropolitan-melbourne>  
   Source for the public-facing statement that Metropolitan Melbourne has 31 metropolitan LGAs.

2. **Vicmap Admin — Local Government Area (LGA) Polygon aligned to Property**  
   <https://discover.data.vic.gov.au/dataset/vicmap-admin-local-government-area-lga-polygon-aligned-to-property>  
   Authoritative LGA polygons as defined by Local Government Victoria. Use the property-aligned layer consistently for analytical geometry.

3. **Vicmap Admin — Locality Polygon aligned to Property**  
   <https://discover.data.vic.gov.au/dataset/vicmap-admin-locality-polygon-aligned-to-property>  
   Authoritative bounded locality polygons. These boundaries are defined by local governments and registered by the Registrar of Geographic Names.

4. **Planning Practice Note 82 — Applying the Metropolitan Planning Levy**  
   <https://www.planning.vic.gov.au/guides-and-resources/guides/planning-practice-notes/applying-the-metropolitan-planning-levy>  
   Use only to explain the purpose-specific levy inclusion of Mitchell inside the UGB; do not generalise it into the MVP coverage rule.

5. **ABS — Greater Capital City Statistical Areas, ASGS Edition 4 (July 2026–June 2031)**  
   <https://www.abs.gov.au/statistics/standards/australian-statistical-geography-standard-asgs/edition-4-july-2026-june-2031/main-structure-and-greater-capital-city-statistical-areas/greater-capital-city-statistical-areas>  
   Reference for the distinction between the 31-LGA metropolitan grouping and the ABS functional/statistical GCCSA geography.

6. **Melbourne Planning Scheme — Hoddle Grid Plan / Clause 11.03-1S**  
   <https://planning-schemes.app.planning.vic.gov.au/Melbourne/ordinance/11.03-1S>  
   Primary planning-scheme reference for the Hoddle Grid local-area boundary. Confirm the currently in-force clause and map version at implementation time. The plan's “Local Area Boundary” is a planning-policy geography; do not relabel it as the boundary of the whole City of Melbourne municipality or the 31-LGA metropolitan area.

7. **City of Melbourne — Central city / CBD description**  
   <https://participate.melbourne.vic.gov.au/participate-3000/rediscover-our-neighbourhood>  
   City-authored public description of the central city, sometimes referred to as the CBD or Hoddle Grid. Use as contextual evidence and terminology guidance. The descriptive extent must not be assumed to be identical to every planning-scheme or operational CBD boundary.

8. **Victorian Government — Plan for Victoria**  
   <https://www.planning.vic.gov.au/__data/assets/pdf_file/0033/739473/250227-Final-Digital-Plan-for-Victoria-V.01.pdf>  
   Strategic reference for Melbourne's central city and metropolitan activity-centre network. Verify the current published version, centre names, and whether each centre is existing or future before loading it into the map. The centres are point/anchor concepts for the overview unless a separate adopted structure-plan boundary is available.

9. **Victorian Government — Activity centres planning guidance**  
   <https://www.planning.vic.gov.au/guides-and-resources/guides/all-guides/activity-centres-guidance>  
   Reference for the planning role and hierarchy of activity centres. Do not infer a mapped centre boundary from a centre name or point location; where a boundary is shown, use the currently adopted structure plan or applicable planning-scheme spatial source.

### 3.1 Dataset selection rules

- Use Vicmap Admin `LGA_POLYGON` aligned to Property for both the 31 selected LGA geometries and any regional LGA context geometry.
- Use Vicmap Admin `LOCALITY_POLYGON` aligned to Property for locality geometry.
- Do not mix property-aligned geometries with topographically aligned `AD_LGA_AREA_POLYGON` or `AD_LOCALITY_AREA_POLYGON` in spatial analysis.
- If topographically aligned layers are later needed for cartographic display, keep them as separate display-only sources and label them accordingly.
- Inspect the live ArcGIS layer definitions and field schemas before coding. Do not assume attribute names or IDs from old scripts if the source schema has changed.
- Preserve source identifiers such as Vicnames identifiers and source object/global IDs where available. Do not rely solely on locality names as unique keys.
- Locality Polygon contains **bounded localities (LOCB)**; it does not include every unbounded locality or neighbourhood (LOCU/NBHD). The interface and methodology must not imply that this dataset represents every informal neighbourhood name in Melbourne.

### 3.2 Source provenance required in the build

For each source layer, record:

- Publisher and custodian as provided by the source metadata.
- Dataset title and layer name/ID.
- Direct service URL and catalogue/metadata URL.
- Licence and required attribution text.
- Retrieval timestamp (UTC), source last-updated date if supplied, and source item/service metadata snapshot.
- Feature count queried and feature count received.
- Build commit/hash and script version.
- Any repair, filtering, clipping, dissolve or simplification performed.

Do not write a manually guessed “last updated” date. Capture the metadata value returned at build time.

## 4. Baseline issues to resolve

The repository currently has several geographic and cartographic assumptions that this specification supersedes. Confirm each against the current checkout before changing it.

### 4.1 Active coverage logic

Current `config/city.json` includes 31 LGA names, `extraLgasInsideUrbanGrowthBoundary: ["MITCHELL"]` and a fixed `bboxWgs84`. The current `scripts/data/build-suburbs.mjs` retrieves Mitchell and uses `PLAN_UGA` features filtered to `zone_code='GAIC'` to create a partial Mitchell geometry before clipping localities.

Replace that hybrid active scope with the 31-LGA-only rule in Section 2.

### 4.2 Fixed locality query envelope

The existing locality query uses a hard-coded rectangle. It is not a valid source of truth for metropolitan extent and has already raised concerns about locality omissions on the eastern and southern fringe.

Remove the manually maintained geographic envelope from the boundary definition. Derive query bounds from the current selected LGA geometry at build time.

### 4.3 Silent area threshold

The current configuration includes `dropBelowAreaM2: 50000`, and the builder removes clipped localities below that threshold. Do not silently discard a valid official locality or a valid clipped part because it is small.

Remove this blanket threshold. If zero-area, invalid or numerical sliver geometries must be filtered, do so only with an explicitly documented numerical tolerance, log every affected source feature and include it in the QA report. A legitimate small locality must remain.

### 4.4 Missing explicit LGA map layer

The current main map data contract and rendering primarily provide locality polygons. The first map overview needs an independent LGA polygon source and label layer. Do not fabricate council labels from locality names or use locality label density as a proxy for LGA geography.

### 4.5 Locality-label collision behaviour

The existing `src/layers/suburbs/Labels.tsx` uses pixel-size thresholds and a greedy collision pass. Preserve the existing useful mechanism for locality labels, but introduce a distinct LGA label hierarchy with higher overview priority.

## 5. Geographic data pipeline requirements

### 5.1 Required processing order

The data builder must follow this conceptual order:

1. Read the one canonical 31-LGA allow-list.
2. Query the complete current Vicmap Admin property-aligned LGA layer for those names, without a manually supplied spatial envelope.
3. Validate that all 31 expected LGA records were returned exactly once, with valid, non-empty geometry and stable source identifiers.
4. Construct the active coverage union by dissolving those 31 LGA polygons using a topology-safe geometry operation.
5. Validate the union and calculate its bounding box from the resulting geometry.
6. Query Vicmap Admin Locality Polygon for all bounded localities intersecting that calculated bounding box. Confirm pagination and result completeness using the source layer's query capabilities/counts.
7. Clip candidate locality polygons to the exact dissolved 31-LGA coverage geometry. The bounding box is only a candidate-fetch optimisation; it is never the clip boundary.
8. Preserve source identifiers and official locality names. Keep the existing app's `suburbId` contract stable unless a separate migration is designed and tested.
9. Create a display-optimised version only after analytical geometry has passed QA. Simplify shared borders topologically and measure the resulting displacement/area differences against explicit tolerances.
10. Write data products, source manifest and QA report atomically. Do not publish a partial build if any critical validation fails.

### 5.2 Required data products

At minimum, produce the following (exact filenames may follow established repository naming conventions, but contracts must be consistent):

| Product | Contents | Use |
|---|---|---|
| `suburbs.geojson` | Existing locality features, clipped to active 31-LGA coverage, with existing app properties plus source identity | Existing locality interactions and content contracts |
| `lgas.geojson` | The 31 complete official LGA polygons, with source identity and canonical display name | Overview map fills, boundaries and LGA labels |
| `metro-boundary.geojson` | Dissolved outer perimeter derived from the 31 LGA polygons | Strong active-coverage outline and exterior state styling |
| `regional-context-lgas.geojson` | Optional surrounding non-metro LGA context polygons, selected from official LGA data | Muted/locked context only; not active coverage |
| `central-city-context.geojson` | Hoddle Grid / central-city context geometry derived from a verified current City of Melbourne planning-scheme map or other authoritative machine-readable source; geometry metadata must say source vs digitised/derived | CBD/Hoddle Grid outline and overview callout; never part of metropolitan coverage geometry |
| `strategic-centres.geojson` | Point features for the currently designated Metropolitan Activity Centres from the current Victorian strategic source, with designation/status/source fields | Overview context markers and labels; points are not centre boundaries |
| `central-precincts.geojson` | Optional polygons for named central-city local areas/urban-renewal precincts only where a current adopted plan or planning-scheme source supplies a defensible geometry | More detailed inner-city context at closer zoom; separate from LGAs/localities |
| `metadata.json` | Boundary definition ID, source layers, retrieval/build dates, counts, bbox, selected LGA list, processing versions and QA summary | Reproducibility and UI credits |
| `SOURCES.md` | Human-readable source, licence and attribution details | Data provenance UI/footer and repository audit |
| QA report | Expected/actual LGA matches, counts, excluded records with reasons, geometry metrics and test outcome | Release gate and audit trail |

For `central-city-context.geojson`, include at least: `context_id`, official/source name, displayed name, source publisher, source URL, planning-scheme clause/map identifier where applicable, source map/version date, retrieval date, `geometry_status` (`official_source` or `indicative_derived`), derivation method and positional uncertainty where derived. Never omit the distinction between source geometry and digitised/derived geometry.

For `strategic-centres.geojson`, include at least: stable `centre_id`, official name, `place_type` (e.g. `metropolitan_activity_centre`), designation status (`existing`/`future`/other source-defined status), source/version/date, source URL and coordinate provenance. If an authoritative adopted centre polygon exists, use a point-on-surface of that polygon for a display marker; otherwise derive the point only from an official strategic map/reference and record the digitisation method and positional uncertainty. Do not manufacture a polygon or a catchment around the point.

The existing `public/data/suburbs.geojson` path and `suburbId` contract should remain backward compatible. Update `src/core/contracts.ts` and `src/map/data.ts` only through Agent A's reviewed contract change.

### 5.3 Candidate query completeness

- Query by the dynamically derived coverage bounding box.
- Use the source's supported geometry/intersection query parameters and the correct input/output spatial references.
- Confirm pagination support, maximum record count and total result count. Use object-ID pagination or another documented fallback if offset pagination is not supported reliably.
- Detect duplicate source identifiers across pages.
- Record the count reported by the service and the number of unique source features received.
- Fail the build if pages are missing, result counts disagree unexpectedly or the service returns an ArcGIS error.
- Do not truncate results for production. A test-only fetch limit may remain for local development but must be impossible to enable accidentally in release/CI builds.

### 5.4 Geometry processing and precision

- Perform area, intersection, union and distance validation in an appropriate projected coordinate reference system in metres, not in raw longitude/latitude degrees.
- Keep all published GeoJSON in the coordinate reference system required by the current web map contract (normally WGS84 longitude/latitude), and document transformations.
- Use a topology-preserving dissolve for the 31 LGAs.
- Validate polygon rings, holes, multipolygons, self-intersections, empty geometries and invalid output.
- Any geometry repair must be logged with source identity, operation and before/after metrics.
- Preserve small valid geometries. Do not apply a blanket minimum-area filter.
- Simplification must preserve shared boundaries and be measured. Do not rely on an arbitrary percentage-only simplification setting without reporting maximum boundary displacement and relative area change.
- If useful, keep analytical/source-derived geometry separate from the lighter web-display geometry. The UI must not describe a simplified display polygon as the unmodified source geometry.

### 5.5 Locality naming and identity

- Preserve the official locality name and gazetted locality name where provided.
- Preserve Vicnames ID and source object/global ID where available.
- Keep duplicate locality names distinct using official identifiers and deterministic IDs.
- Do not append arbitrary numeric suffixes without retaining a stable source key.
- Continue to expose current `suburbId` where required by routing/content files, but define a migration before any slug/key change.
- UI terminology should prefer **“locality”** in methodology and data attribution. “Suburb” may remain in familiar user-facing search copy, but should not imply that every bounded locality is a conventional urban suburb.

## 6. Geographic QA and acceptance gates

Geographic correctness is a release blocker, not a visual QA preference.

### 6.1 LGA completeness

- Exactly the expected 31 metropolitan LGAs must be present in the selected administrative layer.
- Each expected LGA must match one current source feature using the authoritative name/ID fields.
- No unexpected LGA may enter the active coverage union.
- No expected LGA may be absent, duplicated or represented by a stale/retired record.
- The LGA feature count and canonical list must be emitted in the QA report.

### 6.2 Fringe regression cases

Use the actual current source geometries to test all outer edges. Include positive test locations/localities where present in the current bounded-locality source, including:

- Western fringe: Wyndham and Melton outer localities.
- Northern fringe: Hume, Whittlesea and the Nillumbik edge.
- Eastern fringe: Yarra Ranges, including Warburton and Powelltown where present as bounded-locality features in the current source.
- Southern fringe: Mornington Peninsula, including Flinders and Cape Schanck where present as bounded-locality features in the current source.
- Regional exclusions: test points/features immediately outside the selected 31 LGAs, including Mitchell and relevant adjacent regional councils, to prove they are not included in active coverage.

A place-name regression test must first verify whether that name exists as a bounded locality in the current official source. If it does not, document that limitation rather than fabricating a polygon or silently passing the test.

### 6.3 Spatial integrity

At minimum, test:

1. The 31 source LGA polygons are valid and each has a non-empty geometry.
2. The dissolved perimeter equals the union of the 31 selected LGA polygons within declared numeric tolerances.
3. Active coverage contains no Mitchell geometry or any other non-selected LGA geometry.
4. Every clipped locality is within active coverage (no material area outside the dissolved perimeter).
5. Every source bounded locality that intersects active coverage is accounted for in the candidate/clip results, including partial localities crossing the active perimeter.
6. No valid positive-area locality disappears due to an arbitrary size threshold.
7. Duplicate source features/IDs are detected.
8. Geometry repairs and exclusions are enumerated with reasons.
9. Simplified display geometry remains within specified displacement and area-change tolerances.
10. The generated metropolitan boundary is not constructed by dissolving locality polygons; it must derive from the 31 LGAs.

Do **not** require the union of locality polygons to cover every square metre of the 31 LGAs. Vicmap Admin Locality Polygon represents bounded localities and does not contain every unbounded locality/neighbourhood. Document genuine gaps in source coverage rather than filling them with invented polygons.

### 6.4 Independent comparison

Construct or obtain an independent reference by selecting the same 31 current Vicmap Admin LGA polygons and dissolving them separately from the production pipeline. Compare the production output against this reference using:

- Symmetric-difference area and percentage of total area.
- Hausdorff/max boundary displacement in metres.
- Per-LGA area and perimeter comparisons.
- Connected-component and hole counts.

Set tolerances based on source precision and documented processing; do not invent a universal arbitrary tolerance. Any non-zero difference beyond numeric noise must be explained in the QA report.

### 6.5 Fail-closed publishing

If critical boundary tests fail, the data build must exit non-zero and must not overwrite the last known-good production data. Release deployment is blocked until the cause is understood and resolved.

### 6.6 CBD and strategic-place context QA

- Verify the central-city/Hoddle Grid context geometry against the exact current source plan/map named in its metadata. Record whether it is an official GIS feature or a digitised/derived representation.
- If digitised from an official plan, retain the source map image/PDF, source version/date, georeferencing control points, transformation, digitising method and estimated positional uncertainty. Compare the resulting feature against recognisable road/water boundaries and record the maximum residual/error. Do not claim cadastral precision.
- Ensure the CBD/context geometry is independent of, and does not alter, the dissolved 31-LGA coverage perimeter.
- Verify every strategic-centre feature against the current official centre list and its official source map or adopted structure plan. No marker may be added solely because a place is popularly considered important.
- Ensure all existing Metropolitan Activity Centre markers fall within the relevant metropolitan coverage geography, unless the official strategic source explicitly indicates otherwise; record and explain any edge case.
- Future centres must carry a future/planned status and must not be presented as existing centres.
- Point markers must not be buffered into implied catchments, area boundaries or service territories unless a separate official adopted geography explicitly supplies that polygon.
- If centre coordinates are digitised from a published official map, record the map scale/resolution and positional uncertainty. Where that accuracy is not adequate for the overview map, use a clearly symbolic non-precision marker or omit it rather than implying false exactness.
- Any failed or unverifiable context feature is omitted from production and reported; it must not block the valid 31-LGA base coverage once the owner-approved core scope passes, but it does block claiming the context overlay is complete.

## 7. Map layer model

Keep these as separate data sources and visual layers:

1. **Regional context** — surrounding non-metro LGA polygons, subdued and non-interactive or explicitly marked outside current coverage.
2. **Active Metropolitan Melbourne coverage** — the selected 31 LGA polygons.
3. **Locality polygons** — Vicmap bounded localities clipped to active coverage.
4. **Metropolitan coverage perimeter** — the dissolved outer edge from the 31 LGAs.
5. **LGA internal boundaries** — visible enough to support council identification, but quieter than the outer perimeter.
6. **Optional UGB planning overlay** — separate future/advanced layer, disabled by default, with its own authoritative source, legal meaning and legend.
7. **Central-city / Hoddle Grid context** — a separate, sourced outline/fill for the CBD core. It is not part of the 31-LGA coverage calculation and must be named according to the source geometry actually used.
8. **Metropolitan Activity Centre markers** — point symbols for the currently designated centres in the latest applicable Victorian strategic source (e.g. Plan for Victoria). These are strategic place markers, not inferred centre polygons.
9. **Optional central-city precincts** — separately sourced local-area or urban-renewal polygons (for example Docklands, Southbank, Parkville, City North, Arden, Macaulay or Fishermans Bend) only where their current adopted plan/planning-scheme boundary is available and verified.
10. Existing water, parks, streets and station layers, preserving current architecture and source attribution.

Do not use the Urban Growth Boundary as a substitute for the 31-LGA outer perimeter. Do not merge the CBD, activity-centre or local-precinct geometries into the metropolitan perimeter, LGA polygons or locality polygons.

## 8. Label hierarchy and zoom behaviour

### 8.1 Overview level — council labels only

At the metropolitan overview scale:

- Show LGA/council names, not locality names.
- Council labels are larger and semibold/bold, using exact official display names from the LGA data.
- Locality label DOM elements must be hidden at this scale. Faint locality polygon outlines may remain visible if they do not compete with labels.
- The 31 LGA label layer must be independent of `SuburbLabels`.
- Use point-on-surface or another verified interior label anchor, not a raw centroid that can fall outside concave or multipart polygons.
- Use collision avoidance, responsive priorities and deterministic placement. Do not permit label overlap to satisfy an arbitrary “show every label” target.
- Where small neighbouring inner LGAs cannot all be labelled legibly at a given viewport size, preserve map legibility and provide a complete council index/list/search alternative. Do not force unreadable text.
- This “council labels only” rule suppresses locality/suburb labels; it does not suppress the separately defined CBD callout and Metropolitan Activity Centre markers/labels in Section 8.6.

### 8.2 Transition level

As the user zooms in:

- LGA labels progressively reduce emphasis and fade out.
- Locality names progressively enter based on zoom and available polygon screen size.
- Avoid a range where council labels and locality labels compete at equal visual weight.
- Use a short restrained fade, respecting `prefers-reduced-motion`.

### 8.3 Locality level

At locality exploration zoom:

- Locality labels become primary, smaller and regular-weight.
- Retain the current collision-detection approach, but tune its candidate filtering, anchor quality, text bounds and mobile behaviour.
- Larger locality polygons may label earlier; small localities enter only when there is enough screen space.
- Hovered/selected locality labels take priority but must not cause the entire map to become crowded.
- Use exact official locality display names from the source data.

### 8.4 Detailed level

At deeper zoom, progressively reveal relevant existing detail (water, parks, street/station detail where available). Do not introduce unsourced map names or third-party map tiles.

### 8.5 Zoom thresholds

Implement a small number of documented zoom bands (overview, transition, locality, detail). Starting values are to be calibrated by the map agent against the real generated geometry, not treated as unquestionable constants:

- Metropolitan overview: approximately z8–z9.5.
- Transition: approximately z9.5–z10.5.
- Locality labels: approximately z10.5 and above, further filtered by pixel footprint/collision.
- Detailed map content: use existing layer thresholds and current data availability.

Test at desktop and mobile viewport sizes. The no-overlap/legibility requirement takes precedence over displaying every label simultaneously, particularly on narrow screens.

### 8.6 Metropolitan overview context — CBD and strategic places

The first metropolitan overview must communicate more than the 31 council names. It must also give the viewer an immediate geographic anchor for Melbourne's central city and its wider polycentric structure.

**A. Central city / CBD core**

- Show a visible but restrained outline and subtle interior tint for the Hoddle Grid / central-city core, even at the initial full-metropolitan view.
- Include a legible callout or label whose wording matches the geometry's source: use **“Hoddle Grid (CBD core)”** when displaying the Melbourne Planning Scheme Hoddle Grid Plan / Local Area Boundary; use **“Melbourne Central City (indicative extent)”** when displaying a broader City of Melbourne-described central-city extent. Do not combine these names into one label if the source extents are not identical.
- If the polygon is too small at the metropolitan overview scale, use a small leader line/callout anchored to the geometry rather than enlarging or distorting the polygon.
- The displayed geometry must be tied to the current in-force Melbourne Planning Scheme Hoddle Grid Plan / Local Area Boundary or another explicitly identified City of Melbourne authoritative source.
- Phase 0 must reconcile the source terminology and extents. City of Melbourne public descriptions use “central city”, “CBD” and “Hoddle Grid” in related ways, while a planning-scheme local-area boundary may serve a more specific policy purpose. Do not assume all versions describe the exact same polygon.
- If a machine-readable authoritative polygon cannot be obtained, a geometry may be digitised from the current official planning-scheme plan or derived from clearly specified street/water boundaries only after Agent A records the method, source map/version, coordinate reference, georeferencing/digitising process and positional uncertainty. Label it **“Indicative CBD / Hoddle Grid extent”**. It must never be labelled “statutory CBD boundary” or represented as a definitive cadastral/planning control.
- Do not use the entire City of Melbourne LGA as a proxy for the CBD. Do not use an ABS SA2 as a CBD boundary unless the UI explicitly calls it by its statistical geography name and explains its purpose.

**B. Wider Melbourne strategic-place context**

- Show designated Metropolitan Activity Centres as small, distinct point markers at the metropolitan overview scale, using the latest currently published Victorian Government strategic list and coordinates sourced from official planning material or adopted centre documents.
- The currently available Plan for Victoria source identifies Melbourne's central city and centres including Box Hill, Broadmeadows, Dandenong, Epping, Footscray, Fountain Gate–Narre Warren, Frankston, Ringwood and Sunshine; it also identifies future centres such as Cloverton and Cobblebank. Phase 0 must verify that this is still the operative published list at implementation time.
- Distinguish existing/designated centres from future centres. Do not style a future centre as an established centre. Future centres should be hidden by default or use a visibly different “planned/future” marker and label.
- At the overview, use a compact dot/halo and a secondary-weight name label. These markers are strategic anchors, not boundaries. Do not draw a circular catchment or arbitrary polygon around a centre.
- If labels collide with the 31 LGA names or CBD callout, keep the markers visible where practical and use collision-aware/priority labels, responsive decluttering, or a compact strategic-centres index. Do not shrink all text until it becomes illegible.

**C. Inner-city precincts at closer zoom**

- At inner-metropolitan zooms, optionally reveal selected, officially named central-city local areas or urban-renewal precincts, such as Docklands, Southbank, Parkville, City North, Arden, Macaulay or Fishermans Bend, but only where the current adopted planning-scheme/structure-plan source supplies a verified boundary or named point.
- Every such feature must include a `place_type`/`designation` field and its source reference. Keep local area, urban renewal area, activity centre and suburb/locality classifications distinct.
- Where an authoritative boundary is unavailable, show a point/label only, or omit the polygon. Never invent a filled region based on a place name.
- These precincts are context layers and must not affect the 31-LGA coverage, locality clipping, locality ID or suburb search result membership.

**D. Overview hierarchy and visual priority**

1. Metropolitan coverage perimeter and the 31 LGA/council areas.
2. Melbourne Central City / Hoddle Grid callout and outline.
3. Metropolitan Activity Centre markers and secondary labels.
4. Locality/suburb names remain hidden until the locality zoom band.

At the initial map extent the user should be able to identify the metropolitan coverage, locate the CBD/central city, and recognise the distribution of strategic centres without the map turning into a wall of text. LGA labels remain the primary area-name hierarchy; the CBD and activity-centre annotations are a distinct, limited strategic-context hierarchy.

## 9. Visual direction — exploration-map aesthetic

### 9.1 Design intent

Create a **premium exploration atlas with subtle video-game map cues**, not a cartoon game HUD and not a fantasy map. Keep Urbanica's calm, clean, contemporary cartographic identity.

Use the visual concept image as a mood/reference for hierarchy and tone only. It is AI-generated and is **not a geographic source**. Its map geometry, labels and any sample legend items must not be copied as factual data. In particular, a sample Mitchell/UGB legend in the concept is not part of the active MVP scope.

### 9.2 Active vs out-of-scope visual treatment

Active 31-LGA coverage:

- Full contrast and visual clarity.
- Light, restrained land palette; subtly differentiated green/neutral land and parks.
- Distinct but not heavy internal LGA boundaries.
- A continuous, crisp outer perimeter that remains visible at all zoom levels where the full metro is in view.
- Active coverage must never be blurred or softened by an exterior gradient.

Regional context outside active coverage:

- Use an **Apple-style minimal white canvas** as the dominant visual language. The overall page/map surround should feel bright, spacious, calm and precise—not like a dark game map, fantasy atlas or conventional GIS dashboard.
- Do **not** render a fully visible, blurred or darkened map of all locked regions behind headings, cards, search, legends or other interface text.
- Instead, let the out-of-scope regional context **dissolve smoothly into white** as it approaches the map's outer canvas and UI content zones. Use a restrained white-to-transparent gradient/mask (or equivalent layered fade) so the map gradually disappears into the white page. The result should read as generous white negative space, not as a blurred map sitting underneath text.
- Where regional context is useful for orientation, retain only a faint, low-contrast suggestion of land/administrative edges near the active coverage perimeter. Fade those details progressively to pure white; do not keep a continuous full-contrast regional basemap visible across the entire viewport.
- The fade must be soft and spacious, with no obvious dark vignette, smoky fog, blur filter, grey overlay, heavy texture or hard gradient band. Prefer white and very soft-white tones; cards and headings should sit on white/off-white surfaces with subtle borders or shadows, never on top of busy map detail.
- Use restrained lock markers or short “Outside MVP” / “Future exploration” labels only where they remain legible against the white canvas. Do not scatter locks across the map or imply a committed expansion roadmap where none exists.
- The actual LGA boundaries in the context layer must remain geometrically correct in the data. The visual fade may reduce their opacity or mask their rendering, but must never alter, warp, feather, expand or contract administrative geometry.
- The 31-LGA active coverage remains crisp, fully legible and visually open. The official-derived metropolitan perimeter must remain a continuous, unambiguous line and must never itself be faded into white.
- Ensure the white fade does not erase useful orientation cues, obscure the CBD/strategic-centre markers, or create a false impression that the active metropolitan boundary is uncertain.

**Composition rule:** map detail belongs inside the active exploration canvas; interface text belongs on clean white or soft-white surfaces. Never place important headings or controls over a busy/faded regional basemap merely to achieve the locked-area metaphor.

The fade is a rendering treatment, not a boundary definition. The 31-LGA outer edge must remain crisp and unambiguous over the transition to white.

### 9.3 Cartographic styling

- Use subtle terrain/contour-inspired texture only if it can be implemented locally, cheaply and without implying false relief or elevation data.
- Do not invent contours, elevation, roads, water or landmarks. If a texture is purely decorative, it must be obviously non-data-bearing and low contrast.
- Preserve actual Port Phillip Bay and Western Port geometry from the current authoritative water sources.
- Keep map controls discreet and consistent with existing panels.
- Maintain clear visual distinction between locality boundaries, internal LGA boundaries and the metropolitan coverage perimeter.
- Avoid neon glows, excessive gradients, large saturated fills, cartoon icons and dense HUD components.

### 9.4 CBD and strategic-place visual treatment

- Give the central-city / Hoddle Grid outline a distinctive but restrained accent and an extremely light translucent fill. It must remain visually secondary to the metropolitan perimeter and must not be confused with the UGB.
- Use a leader-line callout for “Melbourne Central City · CBD” at the full-metropolitan view if the true-scale outline is too small for a readable direct label. The callout pointer must terminate at the actual sourced geometry; do not move or scale the geometry to improve legibility.
- Use one consistent point symbol for Metropolitan Activity Centres. Use a different treatment for future/planned centres and provide a legend entry.
- At metropolitan overview, display only the configured strategic centres needed to orient the viewer. Avoid adding every major activity centre or every local precinct to the first view.
- When the user zooms into central Melbourne, progressively reveal verified local-area/urban-renewal precinct names and (where supported) their boundaries. These labels must be visually distinct from locality labels and council labels.
- The CBD and strategic-place overlays must remain visible and interpretable over the muted exploration-map style. Do not apply the regional “locked” treatment to areas or centres that are within active coverage.

### 9.5 Legend and explanatory copy

A compact map legend or scope card should explain:

- **Metropolitan Melbourne** — 31 council areas (active MVP coverage).
- **Regional Victoria / outside MVP** — context only; not in active coverage.
- **Melbourne Central City / Hoddle Grid** — CBD-context overlay; indicate whether the displayed extent is official source geometry or an indicative derived outline.
- **Metropolitan Activity Centre** — strategic place marker, not a boundary polygon.
- **Future Metropolitan Activity Centre** — only where retained from the current official strategic source; distinct from existing centres.
- **Urban Growth Boundary** — only if the optional statutory planning layer is implemented; never present it as the metro perimeter.

Use “31 council areas” only after the actual LGA dataset and completeness tests confirm all 31.

## 10. UI/UX requirements

### Desktop

- Keep the map dominant and the search/panel treatment lightweight, consistent with the existing design system.
- Add a small, clear scope card/legend explaining the active 31-LGA coverage and subdued regional context.
- At the default full-metropolitan first view, show the Hoddle Grid / central-city CBD outline with a legible “Melbourne Central City · CBD” callout.
- Show a restrained selection of currently designated Metropolitan Activity Centre markers/labels at overview scale, without obscuring LGA names. Include a way to inspect the complete centre list if responsive decluttering hides labels.
- Maintain suburb/locality search and existing preview/detail panel behaviours.
- Add an optional layer control only if it is needed for LGA boundaries / planning overlays; do not crowd the primary view.
- Keep map interactions stable: hover preview, click to select, double-click zoom where already supported, keyboard alternative, zoom controls and Escape behaviour.

### Mobile

- Preserve the existing phone-first bottom-sheet pattern.
- Do not force all 31 council labels onto a narrow viewport when they would overlap. Use collision-aware visibility and an accessible council list/search alternative.
- Make lock/context markers and zoom controls large enough to tap, with 44 px minimum targets per the existing specification.
- Ensure the panel, legend and search do not obscure the most important metropolitan boundary or the selected feature.
- Preserve the CBD/callout and selected strategic-place context on mobile; where labels cannot fit, use compact tap targets and an accessible “Key centres” list rather than dropping the context entirely.

### Accessibility and motion

- Meet WCAG 2.2 AA, preserving existing project requirements.
- Do not use colour alone to distinguish active coverage from context; combine outline, fill and legend labels.
- Provide accessible names for lock markers and layer toggles (e.g. “Outside current MVP coverage”).
- Honour `prefers-reduced-motion`; the fade/transition must remain understandable without animation.
- Keep sufficient label contrast against the map surface at every state.

## 11. Technical constraints and architecture

Preserve the current stack and architecture unless a measured technical blocker is documented:

- TypeScript, React, Vite, MapLibre via `react-map-gl`, Zustand, Zod, Tailwind/Base UI and the current package versions.
- Existing lazy loading of the map and two-phase data loading.
- No third-party map tiles, no new server/database and no unnecessary external runtime services.
- Existing contracts in `src/core/contracts.ts` and `src/map/data.ts` remain the integration boundary. Agent A owns contract changes.
- Existing map layer modules remain separate under `src/layers/`; add a dedicated LGA source/layer/label module rather than inflating `SuburbLabels` into a mixed-purpose component.
- Maintain the existing locality IDs and selection model.
- Keep data source credits visible and accurate.

Do not replace MapLibre, introduce an external glyph server just to achieve label styling, or change the app's core interaction model unless an architectural review shows it is necessary and Agent A approves it.

## 12. Phased execution plan

Execute these phases in order. **Do not begin visual polish on top of unverified geographic data.** Each phase may take one agent session or several, depending on blockers and testing. A phase is not complete because code was written; it is complete only when its exit criteria pass.

### Phase 0 — Repository and source audit (Session 1)

**Goal:** establish the exact baseline and verify the source interpretation before changing production data.

Tasks:

1. Check out the latest `main`; record commit hash and confirm whether the live deployment matches it.
2. Read all required repository documents and inspect the current production GeoJSON, source manifests, scripts, tests and map components.
3. Verify current official Victorian 31-LGA list and current Vicmap service field schemas/metadata.
4. Verify that Mitchell's PPN82 reference is specifically levy coverage, not a general metro definition.
5. Confirm whether each fringe regression locality exists in the current Vicmap bounded-locality source.
6. Produce `docs/GEOGRAPHIC-SCOPE.md` describing the 31-LGA decision, terminology, source hierarchy, limitations and exclusions.
7. Produce a concise data audit report listing current feature counts, actual extents, dropped features, current sliver behaviour and any discrepancies.
8. Inspect the currently in-force Melbourne Planning Scheme Hoddle Grid Plan / Clause 11.03-1S and identify its Local Area Boundary. Compare its terminology/extent with the City of Melbourne's public description of the central city/CBD. Record the currently operative scheme version and source map date.
9. Determine whether a machine-readable official Hoddle Grid/central-city polygon exists. If not, specify whether an indicative polygon can be responsibly digitised from the official current plan, including georeferencing method and expected positional uncertainty. If the source extents cannot be reconciled, stop and present the options to the owner rather than choosing an ungrounded shape.
10. Verify the latest published Plan for Victoria Metropolitan Activity Centre list, the status of each centre (existing/designated vs future), and authoritative point/anchor coordinates or source maps. Do not use geocoded business addresses or guessed coordinates as substitutes for strategic-centre locations.
11. Check the current in-force status of any City of Melbourne local-area/urban-renewal plans proposed for optional closer-zoom context. Distinguish adopted/current planning areas from draft/proposed concepts.

**Do not change map appearance or production geometry in this phase.**

Exit criteria:

- The 31-LGA canonical list matches the current official Victorian source.
- Source layers and schemas are recorded.
- Current data completeness risks are evidenced.
- The central-city/Hoddle Grid source, terminology, current scheme status and geometry method are documented; any unresolved CBD-boundary ambiguity is escalated to the owner.
- The current Metropolitan Activity Centre list and existing/future status are verified, with an authoritative source for each displayed marker.
- No unresolved ambiguity remains about the active MVP geographic scope. If a source conflict is found, stop and document it for the owner rather than inventing a resolution.

### Phase 1 — Correct and certify the geography (Session 2; Data Agent B with Lead A)

**Goal:** rebuild the active 31-LGA and locality data products with complete source coverage and automated QA.

Tasks:

1. Remove Mitchell/GAIC from active coverage.
2. Remove hardcoded `bboxWgs84` from the authoritative boundary configuration; derive query extent from the 31-LGA union.
3. Remove the blanket 50,000 m² locality deletion rule.
4. Fetch and validate all 31 LGA polygons.
5. Dissolve selected LGAs to create `metro-boundary.geojson`.
6. Fetch all locality candidates, validate pagination/counts, clip to the exact derived coverage and preserve provenance.
7. Generate the 31-LGA polygons and surrounding context data where required.
8. Add build metadata, attribution and a QA report.
9. Add unit/data tests for all acceptance criteria in Section 6.
10. Ensure failed validation does not replace last-known-good production files.
11. Build the separately versioned central-city/Hoddle Grid context feature from the verified source or documented digitisation method. Keep its provenance/positional uncertainty explicit and out of the metro coverage union.
12. Build the strategic-centre point dataset from the currently verified Plan for Victoria source, including centre type, designation status, future/existing status, source name, source URL and retrieval date. Do not fabricate centre boundary polygons.
13. Add optional central precinct geometries only when current adopted plan boundaries are available; otherwise publish no polygon for that precinct.

**No visual redesign in this phase.**

Exit criteria:

- All geography gates pass.
- A second independent dissolve comparison confirms the derived outer perimeter.
- Eastern and southern fringe cases pass where represented in Vicmap Locality Polygon.
- Excluded regional features are not included in active coverage.
- Source/processing metadata can reproduce the build.
- The CBD/Hoddle Grid context feature is independently identified and has an explicit “official source” or “indicative derived” status; it is not part of the metropolitan boundary.
- Every strategic-centre marker has an authoritative source and verified status; no guessed point or invented polygon is published.

### Phase 2 — Correct map layers and label hierarchy (Session 3; Map Agent C with Lead A)

**Goal:** make the map communicate the correct hierarchy before applying the exploration aesthetic.

Tasks:

1. Extend the map data contract to load LGA polygons and the dissolved perimeter.
2. Add independent LGA fill/outline and metropolitan perimeter layers.
3. Add a dedicated LGA label overlay with robust interior anchors and collision rules.
4. Separate overview council labels from locality labels using documented zoom bands.
5. At metropolitan overview: hide locality names and prioritise council names.
6. At locality zoom: fade/hide council labels and progressively reveal locality names.
7. Keep selected/hovered locality interactions and the existing search/detail behaviour working.
8. Ensure regional context cannot be selected as an in-scope locality unless explicitly implemented as future coverage.
9. Add the separate CBD/Hoddle Grid outline and its first-view callout; preserve true geometry scale and position.
10. Add the strategic-centre point layer, with differentiated styling for future-designated centres if included.
11. Add optional central precinct labels/boundaries only for independently verified current plan areas.
12. Implement collision-aware priority rules across LGA names, CBD callout and activity-centre labels; locality labels remain hidden at overview.

Exit criteria:

- At metropolitan overview, only the council-label hierarchy is visible; no suburb/locality labels compete.
- At locality zoom, locality names become visible progressively and legibly.
- No label overlap in required desktop/mobile test viewports.
- Selected locality, hover, search, keyboard list and route behaviour remain correct.
- The coverage outline follows the data-derived 31-LGA perimeter.
- The initial full-metropolitan view visibly identifies the central city/CBD with a correctly sourced outline/callout.
- The strategic-centre markers are visible and correctly classified; they are not rendered as invented area boundaries.
- CBD and strategic-place labels do not collide with the primary LGA label hierarchy or obscure the metro outline.

### Phase 3 — Exploration-map visual treatment and overall map polish (Session 4; Map Agent C + Interface Agent D)

**Goal:** apply the restrained game-inspired exploration design without compromising geographic interpretation.

Tasks:

1. Style the active 31-LGA area as the visually open/discovered map.
2. Style surrounding regional context as subdued/out-of-scope.
3. Add the subtle exterior fade/vignette and restrained lock markers only outside the exact coverage perimeter.
4. Keep the metropolitan perimeter crisp and distinct over any fade.
5. Refine the scope card, search/header, legend, zoom controls, map panel, selected state and spacing.
6. Add a small contextual explanation of “active MVP coverage” versus “outside MVP coverage”.
7. Preserve the calm visual identity; no neon/game HUD/cartoony assets.
8. Ensure mobile bottom sheet and small-screen label behaviour are polished.
9. Refine the CBD/Hoddle Grid highlight and central-city callout so it reads at first view without exaggerating the true geometry.
10. Style Metropolitan Activity Centre markers as a secondary strategic hierarchy; use a distinct marker for future centres only if included.
11. At inner-city zoom, progressively reveal only verified local-area/urban-renewal precincts and their source-appropriate names.
12. Add a concise legend/key for the CBD-context outline and strategic-centre markers.

Exit criteria:

- The visual metaphor is immediately understandable but does not imply a false statutory boundary.
- The open/locked distinction is not colour-only.
- Exterior gradients do not cross or obscure the official-derived coverage perimeter.
- The overall interface uses a bright Apple-style white/soft-white canvas; no full-viewport blurred regional map sits behind text or cards.
- Out-of-scope map context fades smoothly and progressively to white, leaving clean negative space for headings, panels and controls.
- Cards and text surfaces use white/soft-white fills with restrained borders/shadows and remain readable without relying on a darkened map backdrop.
- The regional fade has no visible hard band, dark vignette, smoky blur or heavy game-like fog treatment.
- No critical map content is hidden by the panel or controls.
- Desktop and mobile visuals are reviewed in a real browser.
- At the default full-metropolitan view, users can locate the CBD/central city immediately and recognise the wider metropolitan activity-centre network.
- No indicative CBD/precinct geometry is misrepresented as a statutory boundary.

### Phase 4 — End-to-end audit, accessibility and release (Session 5; Lead A coordinates all agents)

**Goal:** prove the final data and UX are correct, stable and ready to publish.

Tasks:

1. Run all geographic tests and regenerate the data QA report.
2. Run type-check, Biome, unit/data tests, production build and lane checks.
3. Run Playwright in Chromium, WebKit and Firefox at desktop and phone sizes.
4. Capture visual screenshots at overview, transition, locality and selected-locality states; the overview screenshot must show all legible LGA names, the CBD/Hoddle Grid outline/callout and strategic-centre markers.
5. Test label collisions among LGA labels, CBD callout, activity-centre labels and locality labels at desktop/mobile sizes; test map resize, device pixel ratios, touch, keyboard and reduced motion.
6. Check WCAG 2.2 AA contrast and target sizes for labels/controls/legend.
7. Re-run the existing main-content performance budget and verify no extra data fetches or oversized bundles break it.
8. Verify attribution and methodology wording against actual generated data metadata.
9. Deploy only after all gates pass; confirm the deployed commit and inspect the production site.
10. Update `README.md`, `docs/SPEC.md`, `docs/GEOGRAPHIC-SCOPE.md`, `docs/13-data-sources.md` and agent progress files so there is one consistent geographic definition.

Exit criteria:

- All required automated gates pass.
- Desktop and mobile manual QA is recorded.
- Published data matches the certified source manifest/QA report.
- The live deployment corresponds to the approved commit.
- No unresolved geographic discrepancy or unsupported source claim remains.

## 13. Agent ownership and collaboration

Keep the existing lane ownership from `docs/SPEC.md`:

- **Agent A (Lead):** root files, app/core contracts, tests, CI, docs, integration and final merge.
- **Agent B (Data):** `scripts/data`, `config`, `public/data`, data-source manifests and geometry QA implementation.
- **Agent C (Map):** `src/map`, `src/layers`, map data integration and map rendering/label behaviour.
- **Agent D (Interface):** `src/design`, `src/features`, `src/i18n`, map panel/legend and responsive UI presentation.
- **Agent E (Content):** do not change locality content as part of this scope unless a verified ID migration is required and Agent A approves it.

Only Agent A merges, following the repository's established PR/branch rules. Keep changes inside lane ownership. If an agent needs a cross-lane contract change, submit a documented `REQUEST:` to Agent A rather than editing another lane's files.

Do not run Phase 2 or Phase 3 in parallel with Phase 1's unverified data outputs. Phase 3 may parallelise independent UI polish only after Phase 2 has a stable map contract. Agent A resolves integration conflicts.

## 14. Definition of done

Urbanica's geographic/map milestone is complete only when all of the following are true:

- The active coverage is the complete 31-LGA Metropolitan Melbourne grouping selected by the documented Victorian Government source.
- The derived perimeter is a dissolve of the current official Vicmap Admin property-aligned LGA polygons for those 31 LGAs.
- Mitchell and all other non-selected LGAs are excluded from active coverage.
- The Urban Growth Boundary, PPN82 levy coverage and ABS GCCSA are not conflated with the active perimeter.
- No hardcoded bounding box or arbitrary area cutoff can silently omit valid localities.
- All valid bounded localities intersecting the active coverage are accounted for, with source limitations documented.
- Geometry integrity, edge completeness, exclusion and simplification tests pass.
- Overview labels prioritise the 31 council areas; locality labels appear as users zoom in.
- At the first full-metropolitan view, the CBD/central city is visually located by a verified Hoddle Grid/central-city outline and label/callout; if the geometry is derived/indicative, it is explicitly identified as such.
- Officially designated Metropolitan Activity Centres are represented by correctly sourced point markers and are not given fabricated catchment/area polygons.
- Optional central-city precincts appear only when their current planning-source geometry and designation are verified.
- The exploration/future-area styling is visually clear but cannot be mistaken for an official boundary.
- The Data & Methodology information is accurate and traceable.
- All desktop/mobile, accessibility, browser and performance gates pass.

## 15. Mandatory session handoff protocol

At the end of **every** agent session, the coordinating agent must provide:

1. Phase and session completed (or exact blocker).
2. Summary of completed work and changed files.
3. Branch name, commit hash and PR status.
4. Exact commands run and their pass/fail results. Never claim a test was run if it was not.
5. Geographic QA metrics/results when applicable.
6. Screenshots and viewport sizes for any visible UI change.
7. Remaining risks, unresolved questions and any source data that could not be verified.
8. The next phase's entry criteria.
9. A complete, ready-to-paste prompt for the next session. The prompt must begin by instructing the next agent to read `spec.md`, `docs/SPEC.md`, `docs/GEOGRAPHIC-SCOPE.md` (once created), the current plan and the relevant progress file. It must state the exact next phase and must not repeat completed tasks.

Do not tell the owner that work will happen in the background. Stop at the session boundary and wait for the owner to start the next session with the supplied prompt.

---

## 16. Session 1 — ready-to-paste starting prompt

```text
You are starting Urbanica's Geographic Integrity & Map Experience work.

First read the repository-root spec.md in full. Then read docs/SPEC.md, README.md, docs/PLAN.md if it exists, docs/DECISIONS.md if it exists, docs/13-data-sources.md, config/city.json, the current data scripts/helpers, public/data/SOURCES.md, relevant tests, src/core/contracts.ts, src/map/data.ts, src/map/style.ts, the current locality layers/label overlays, and the progress files for the agents you may need to coordinate.

This is Session 1 / Phase 0: Repository and source audit. Do not change production geometry or map styling in this session.

Verify the latest main commit and whether the live Cloudflare deployment matches it. Verify the official Victorian public-facing Metropolitan Melbourne definition and the current 31-LGA list. Inspect the live Vicmap Admin LGA_POLYGON and LOCALITY_POLYGON property-aligned layer metadata, schemas, identifiers, query limits and licence metadata. Confirm the purpose and wording of PPN82 and document why the Mitchell-inside-UGB levy inclusion is not the active 31-LGA coverage definition. Confirm the ABS GCCSA distinction. Check whether the named eastern/southern fringe regression localities exist as bounded-locality features in the current source. Also inspect the currently in-force Melbourne Planning Scheme Hoddle Grid Plan / Local Area Boundary and reconcile its extent with the City of Melbourne's public central-city/CBD description. Verify the latest Plan for Victoria Metropolitan Activity Centre list and the status/source coordinates of each centre. Determine whether official machine-readable central-city or precinct boundaries exist; if not, document a defensible indicative digitisation method and positional uncertainty. Do not treat the whole City of Melbourne LGA as the CBD.

Produce docs/GEOGRAPHIC-SCOPE.md and a concise audit report covering current LGA/locality counts, actual spatial extent, missing/duplicate candidates, fixed bbox risk, current 50,000 m² exclusion rule, Mitchell/GAIC logic, geometry validity, label architecture, CBD/Hoddle Grid definition and source limitations, strategic-centre list/status/source, and any source limitations. Do not invent results: record exact source URLs, dates, counts and commands. If a source or live deployment cannot be accessed, state that explicitly and do not infer its contents.

Follow the existing branch/lane/PR rules. Update the appropriate progress file. At the end, provide changed files, commit/PR, all commands/results, blockers and a complete ready-to-paste Session 2 prompt. The Session 2 prompt must start with: “Read spec.md, docs/SPEC.md, docs/GEOGRAPHIC-SCOPE.md and docs/progress/<letter>.md.” Session 2 is Phase 1: correct and certify the geography; no UI redesign until the geography gates pass.
```

---

## Appendix A — authoritative references

- Victorian Government, Metropolitan Melbourne: <https://liveinmelbourne.vic.gov.au/discover/melbourne/metropolitan-melbourne>
- Vicmap Admin, LGA Polygon aligned to Property: <https://discover.data.vic.gov.au/dataset/vicmap-admin-local-government-area-lga-polygon-aligned-to-property>
- Vicmap Admin, Locality Polygon aligned to Property: <https://discover.data.vic.gov.au/dataset/vicmap-admin-locality-polygon-aligned-to-property>
- Vicmap Admin REST API catalogue: <https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api>
- Planning Practice Note 82, Applying the Metropolitan Planning Levy: <https://www.planning.vic.gov.au/guides-and-resources/guides/planning-practice-notes/applying-the-metropolitan-planning-levy>
- ABS, GCCSAs, ASGS Edition 4 (July 2026–June 2031): <https://www.abs.gov.au/statistics/standards/australian-statistical-geography-standard-asgs/edition-4-july-2026-june-2031/main-structure-and-greater-capital-city-statistical-areas/greater-capital-city-statistical-areas>
- Melbourne Planning Scheme, Hoddle Grid policy and Local Area Boundary: <https://planning-schemes.app.planning.vic.gov.au/Melbourne/ordinance/11.03-1S>
- City of Melbourne, central city / CBD description: <https://participate.melbourne.vic.gov.au/participate-3000/rediscover-our-neighbourhood>
- Plan for Victoria (official strategy): <https://www.planning.vic.gov.au/__data/assets/pdf_file/0033/739473/250227-Final-Digital-Plan-for-Victoria-V.01.pdf>
- Victorian Government, activity-centre planning guidance: <https://www.planning.vic.gov.au/guides-and-resources/guides/all-guides/activity-centres-guidance>

## Appendix B — implementation warning

The generated visual concept supplied alongside this document is a design reference only. It is not to be used as a source of geographic boundaries, council locations, locality labels, UGB placement, Mitchell inclusion, CBD/Hoddle Grid geometry or activity-centre locations. All cartographic geometry and all displayed geographic names must come from the verified source datasets and the tested pipeline described here. If the CBD/Hoddle Grid outline is digitised or otherwise derived, display its indicative status and retain the derivation metadata.

---

## Appendix C — Multi-agent parallel execution addendum (2026-12-28)

This appendix and `docs/PHASING-AND-SESSIONS.md` supersede any interpretation of Sections 12, 13 and 15 that would cause agents to share a working tree, concurrently edit the same files, or run all implementation phases as one serial agent. The five-agent ownership and integration protocol in the pack is mandatory.

### C.1 Five workstreams

- **Agent A — Geographic data and boundary integrity:** authoritative 31-LGA source data, locality pipeline, provenance and geographic QA.
- **Agent B — Map layers and label hierarchy:** LGA/locality layers, zoom-dependent labels, perimeter rendering and map cartography.
- **Agent C — UI shell and responsive UX:** Apple-style white surfaces, search/info/legend panels, controls and responsive layout.
- **Agent D — CBD and strategic context:** independently sourced Hoddle Grid/central-city geometry and verified activity-centre context data.
- **Agent E — QA and release verification:** geographic, visual, responsive, accessibility and end-to-end test harness and reports.

### C.2 Safe parallelism

All agents begin discovery from the same pinned base commit in separate git worktrees/branches. The orchestrator must inspect the real repository and create an exact single-owner file manifest before implementation. Proposed ownership paths in the pack must be reconciled with the actual repository; they are not permission to assume a path exists.

Agent A and D may implement their separate datasets in parallel. Agent C may implement independent app-shell work. Agent E may build test harnesses and fixtures. Agent B may implement map layers against orchestrator-approved fixtures/contracts while A and D build real data, but may not invent production geometry or integrate unverified datasets. Final map integration waits for A/D data contracts and QA.

The orchestrator alone owns shared schemas/contracts, global integration, package-level shared changes, production data publication and deployment. Agents submit change requests for files outside their ownership. No shared working directory, no direct pushes to main/integration, no overlapping file ownership, and no agent deployment.

### C.3 Integration order

Recommended merge order: shared contracts → Agent A geography → Agent D context data → Agent B map layers/labels → Agent C app shell/UI → Agent E integrated QA. Test harness scaffolding may merge earlier. Re-run affected tests after every merge group and all tests on the final integrated commit.

### C.4 Agent completion report

Each agent must report `AGENT X — DONE` or `AGENT X — BLOCKED`, base commit, branch/worktree, exact changed paths, commit/PR, commands and test results, screenshots/evidence, sources and limitations, cross-agent dependencies, risks, and a ready-to-paste next-session prompt. “Done” means its isolated workstream is complete and reviewable; only the orchestrator can declare the integrated project complete.

### C.5 Visual reference warning

`visual/urbanica-visual-concept.png` is a visual direction reference only. It is not authoritative geographic evidence. Do not copy its illustrative LGA shapes, boundaries, names, CBD placement, activity-centre positions, Mitchell treatment or water/road geometry into production. All map data must come from verified official sources and the pipeline in this specification.
