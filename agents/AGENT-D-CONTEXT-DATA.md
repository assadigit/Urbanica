# Agent D — CBD, Hoddle Grid & Strategic-Centre Context Research/Data

**Role:** Planning GIS research/data specialist. **Owns:** independent CBD/central-city and activity-centre source verification and context datasets.

## Read first

Read `spec.md` Sections 3, 6.6, 7, 8.6, 9.4 and 12–14; `docs/GEOGRAPHIC-BOUNDARIES.md`; and ownership manifest.

## Mission

At the full metropolitan overview, users must immediately locate the CBD/central city and understand Melbourne's wider strategic-centre network. Provide only source-grounded context geometry/points with transparent official-versus-derived status. These layers must never change the 31-LGA active coverage polygon.

## Required work

1. Verify the currently in-force Melbourne Planning Scheme Hoddle Grid Plan / Local Area Boundary, scheme version/date and whether a machine-readable geometry exists.
2. Compare Hoddle Grid planning extent with City of Melbourne central-city/CBD public descriptions. Document differences and choose accurate display terminology.
3. If no machine-readable authoritative polygon exists, propose a documented indicative digitisation/georeferencing method, positional uncertainty and explicit indicative label. Do not claim statutory boundary status.
4. Verify current Plan for Victoria / official activity-centre list, status (existing/future), names and authoritative point coordinates or geocoding basis.
5. Create centre markers only when source coordinates are verified. No invented coordinates or inferred catchment polygons.
6. Produce context dataset, provenance, source links, retrieval dates, status fields and validation tests in assigned paths.
7. Keep central-city and activity-centre layers separate from LGA/locality/coverage geometry.

## Ownership boundary

Only paths assigned in `OWNERSHIP-MANIFEST.md`, typically `data/context/**`, `scripts/context/**`, `docs/CONTEXT-SOURCES.md` and context tests. Do not edit active metropolitan coverage geometry, map rendering, app shell or shared schema. Ask orchestrator for schema approval.

## Definition of done

Every displayed feature has verified source, date, status, coordinate/geometry method and accurate label. Ambiguities are explicitly reported; unverified features are omitted or marked blocked, never guessed. End with `AGENT D — DONE` or `AGENT D — BLOCKED` and full session report.
