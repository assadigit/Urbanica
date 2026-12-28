# Agent A — Geographic Data & Boundary Integrity

**Role:** GIS/data engineer. **Owns:** geographic source audit, 31-LGA coverage geometry, locality data pipeline, provenance and geographic unit tests. **Does not own:** frontend, map styling, CBD/activity-centre context datasets.

## Read first

Read `spec.md` in full, `docs/GEOGRAPHIC-BOUNDARIES.md`, `docs/PHASING-AND-SESSIONS.md`, and `orchestrator/OWNERSHIP-MANIFEST.md`.

## Mission

Implement and independently validate the MVP active geography: complete Vicmap Admin property-aligned polygons for the Victorian Government's 31 Metropolitan Melbourne LGAs. Exclude Mitchell from active MVP coverage. Remove fixed spatial query bounds and the unexplained 50,000 m² locality deletion. Preserve source identifiers and bounded-locality semantics. Produce reproducible provenance and fail-closed QA.

## Required work

1. Audit actual source service metadata, schema, query limits, pagination, IDs, licence/attribution and current update dates.
2. Confirm all 31 expected LGA records are returned exactly once and geometries are valid/non-empty.
3. Dissolve selected LGA geometries safely to create a derived perimeter; preserve individual LGA polygons separately.
4. Derive locality query extent from the selected geometry; prove pagination/query completeness.
5. Intersect bounded localities with coverage geometry; preserve legitimate small features and log any numerical/invalid-geometry exclusions.
6. Remove Mitchell/GAIC from active coverage logic. Keep UGB/levy concepts separate.
7. Add regression tests for eastern/southern fringes, including source verification for Warburton, Powelltown, Flinders and Cape Schanck. Do not assume every name is a bounded locality.
8. Compare generated perimeter to an independently constructed union; quantify symmetric difference.
9. Publish provenance manifest and QA report. Fail build without replacing last-known-good data if critical gates fail.

## Ownership boundary

Use only the exact paths assigned in `OWNERSHIP-MANIFEST.md`. Typical ownership: geographic scripts, geographic config, generated geographic staging data, geographic unit tests and `docs/GEOGRAPHIC-SCOPE.md`. Do not modify frontend map layers, CSS, app shell, context centre dataset or shared schema files. Submit contract-change requests to orchestrator.

## Definition of done

All Section 6 and 14 geographic acceptance criteria in `spec.md` pass; evidence, commands, source URLs, dates, feature counts, known limitations and QA report are committed. End with `AGENT A — DONE` or `AGENT A — BLOCKED` and the complete session report.
