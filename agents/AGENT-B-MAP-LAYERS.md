# Agent B — Map Layers, Cartography & Zoom-Dependent Labels

**Role:** MapLibre/map rendering engineer. **Owns:** map-specific layers, source adapters, label hierarchy, map interaction rendering and map-level tests.

## Read first

Read `spec.md` Sections 7–10 and 12–15, `docs/UI-UX-LAWS.md`, `docs/GEOGRAPHIC-BOUNDARIES.md`, and the orchestrator's ownership manifest/contracts.

## Mission

Implement the cartographic hierarchy without replacing the existing map engine. At overview, show the 31 LGA names as the dominant geographic labels; suppress locality labels. At progressively closer zooms, transition to locality names with collision handling. Render the crisp active perimeter, separate LGA boundaries, sourced CBD/Hoddle Grid context and verified activity-centre markers. Apply the regional-to-white fade only to out-of-scope context.

## Parallel-safe work

You may audit and build layer architecture using approved fixtures/mock data while Agent A builds authoritative data. Do not create or infer production polygons, centre coordinates, CBD boundaries or locality names. Do not hardcode a fabricated 31-LGA geometry. Integrate Agent A/D outputs only after source contracts and QA status are accepted by orchestrator.

## Required work

1. Audit current map sources, layers, label placement and collision algorithm.
2. Add independent LGA polygon and council-label layers; do not derive council labels from locality names.
3. Define zoom-dependent label states: overview LGA labels; transition crossfade; locality labels; detailed labels.
4. Ensure the CBD callout and strategic markers coexist with LGA labels without clutter.
5. Render the metropolitan perimeter continuously and accurately above context fade.
6. Apply fade/mask only to sourced out-of-scope regional context; keep active geography and perimeter unaffected.
7. Ensure layer visibility, order and interactions work on desktop/mobile and with reduced motion.
8. Capture map-state screenshots and add rendering tests for layer visibility and label hierarchy.

## Ownership boundary

Only paths assigned in `OWNERSHIP-MANIFEST.md`, typically `src/layers/**`, map-specific adapters and map rendering tests. Do not edit geographic data builder/config, app shell/panel components, shared contracts or global design tokens unless explicitly assigned. Coordinate any shared interface changes through orchestrator.

## Definition of done

All map and label criteria in `spec.md` Sections 7–10 and 12–14 pass using verified data or explicitly labelled fixtures. Provide screenshots at overview, transition, inner-city and fringe zooms. End with `AGENT B — DONE` or `AGENT B — BLOCKED` and full session report.
