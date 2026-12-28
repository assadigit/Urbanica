# Urbanica Geographic Boundaries & Data Integrity Contract

This is the concise geographic contract. `../spec.md` is authoritative for full implementation details, source URLs, pipeline, QA and acceptance gates.

## 1. Active MVP scope

Use **Metropolitan Melbourne represented by the complete boundaries of the 31 metropolitan local government areas identified by the Victorian Government's public-facing Metropolitan Melbourne information**.

Canonical 31-LGA list (maintain once in config/manifest and validate against source):

Banyule; Bayside; Boroondara; Brimbank; Cardinia; Casey; Frankston; Darebin; Glen Eira; Greater Dandenong; Hobsons Bay; Hume; Kingston; Knox; Manningham; Maribyrnong; Maroondah; Melbourne; Melton; Merri-bek; Monash; Moonee Valley; Mornington Peninsula; Nillumbik; Port Phillip; Stonnington; Whitehorse; Whittlesea; Wyndham; Yarra; Yarra Ranges.

The active perimeter is a **derived dissolve** of the current authoritative Vicmap Admin property-aligned LGA polygons for these 31 councils. Describe it as “Metropolitan Melbourne — 31 local government areas” and explain that the displayed perimeter is derived from the official LGA boundaries. Do not claim it is a separate gazetted metropolitan boundary polygon.

Use complete LGA geometries, including rural fringes within these metropolitan councils. Do not trim to the continuous built-up area, UGB or an assumed suburban edge.

## 2. Explicit exclusions and distinctions

- **Mitchell Shire is excluded** from active MVP coverage. Do not include all of Mitchell, a partial Mitchell polygon or GAIC-selected land.
- PPN82's Mitchell-inside-UGB reference is specific to Metropolitan Planning Levy coverage; it is not the active 31-LGA MVP definition.
- The Urban Growth Boundary (UGB), ABS Greater Melbourne GCCSA, Metropolitan Planning Levy affected area and continuous built-up urban area are distinct geographies. Keep them separate in code, legend and methodology.
- Surrounding regional LGAs can appear as sourced context only. A lock means “outside current MVP coverage,” not statutory status or a guaranteed future release.
- CBD/Hoddle Grid and activity-centre layers are contextual overlays, not part of the 31-LGA coverage geometry.

## 3. Primary data sources

Use current versions and verify live metadata/schemas at implementation time:

1. Victorian Government Metropolitan Melbourne: https://liveinmelbourne.vic.gov.au/discover/melbourne/metropolitan-melbourne
2. Vicmap Admin LGA Polygon aligned to Property: https://discover.data.vic.gov.au/dataset/vicmap-admin-local-government-area-lga-polygon-aligned-to-property
3. Vicmap Admin Locality Polygon aligned to Property: https://discover.data.vic.gov.au/dataset/vicmap-admin-locality-polygon-aligned-to-property
4. PPN82 (purpose-specific levy context only): https://www.planning.vic.gov.au/guides-and-resources/guides/planning-practice-notes/applying-the-metropolitan-planning-levy
5. ABS ASGS Edition 4 GCCSA: https://www.abs.gov.au/statistics/standards/australian-statistical-geography-standard-asgs/edition-4-july-2026-june-2031/main-structure-and-greater-capital-city-statistical-areas/greater-capital-city-statistical-areas
6. Melbourne Planning Scheme Clause 11.03-1S / Hoddle Grid Plan: https://planning-schemes.app.planning.vic.gov.au/Melbourne/ordinance/11.03-1S
7. City of Melbourne central-city context: https://participate.melbourne.vic.gov.au/participate-3000/rediscover-our-neighbourhood
8. Plan for Victoria (verify current version and centre list): https://www.planning.vic.gov.au/__data/assets/pdf_file/0033/739473/250227-Final-Digital-Plan-for-Victoria-V.01.pdf
9. Activity-centre planning guidance: https://www.planning.vic.gov.au/guides-and-resources/guides/all-guides/activity-centres-guidance

Use property-aligned LGA and locality polygons consistently for analysis. Do not mix with topographically aligned layers in spatial calculations. Preserve stable source IDs and locality naming attributes. Vicmap Locality Polygon represents bounded localities; it does not represent every informal neighbourhood/unbounded locality.

## 4. Required processing order

1. Load the canonical 31-LGA allow-list.
2. Fetch complete current LGA polygons for all 31 without a manually maintained geographic envelope.
3. Assert every expected LGA appears exactly once, with valid non-empty geometry and stable IDs.
4. Dissolve the 31 LGA polygons with a topology-safe operation to create the derived coverage perimeter; preserve the individual LGA polygons separately.
5. Derive query bounds from the selected geometry, not a hardcoded rectangle.
6. Fetch all bounded locality polygons intersecting the derived bounds; handle pagination and prove query completeness.
7. Intersect localities with coverage geometry, preserve source identity and source names, and document multipart results.
8. Do not drop valid localities using the former blanket `dropBelowAreaM2: 50000` threshold. Log and review invalid/zero-area/numerical slivers under an explicit tolerance; preserve legitimate small features.
9. Validate geometry, topology, coverage, source counts, expected fringe localities and independent perimeter comparison.
10. Publish atomically only after all critical QA gates pass; retain last known-good data on failure.

## 5. Required regression and QA cases

Test the complete 31-LGA membership, source feature counts, duplicate/missing LGAs, geometry validity, locality completeness, no locality geometry outside active coverage, no unexplained gaps/overlaps, and no silent drops. Specifically investigate source presence and correct treatment of eastern/southern fringe cases including Warburton, Powelltown, Flinders and Cape Schanck; do not assume they are bounded locality features—verify against current source data and report limitations.

Compare the generated perimeter to an independently constructed union of the same official source LGA polygons. Calculate/record symmetric difference and explain non-zero differences. Keep original, derived and web-simplified geometries distinct. Simplification is display-only and must not materially displace the boundary.

Critical QA failure blocks publication/deployment. Never overwrite last-known-good production data on a failed build.

## 6. Provenance

For each source record publisher/custodian, dataset and layer, service/catalogue URL, licence/attribution, retrieval timestamp UTC, source update date if supplied, metadata snapshot, feature counts, source IDs, build commit/script version, and every repair/filter/intersection/dissolve/simplification operation. Never invent dates or counts.

## 7. CBD and activity-centre context

The full metropolitan overview should locate the CBD/central city. Prefer a verified current Hoddle Grid Plan / Local Area Boundary and label it “Hoddle Grid (CBD core)” when that is what the geometry represents. A broader City of Melbourne central-city description or a digitised/derived outline must be labelled accurately, e.g. “Melbourne Central City (indicative extent)”. Do not call indicative geometry statutory; do not use the whole City of Melbourne LGA as CBD; do not conflate CBD/Hoddle Grid with the metropolitan perimeter.

Show strategic activity centres as verified point/anchor markers unless an adopted authoritative boundary is available. Verify the current Plan for Victoria centre list/status and authoritative coordinates before display. Never invent coordinates or catchment polygons. Context overlays must not alter coverage geometry.

## 8. Fail-closed release rule

If source access, source metadata, feature completeness, geometry validity, perimeter comparison or critical regression checks cannot be verified, report the limitation and block geographic certification. Do not claim “100% official” or “certified” without evidence. The project can state the exact official sources and reproducible derived method instead.
