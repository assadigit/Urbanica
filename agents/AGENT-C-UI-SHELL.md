# Agent C — UI Shell, Apple-Style Surfaces & Responsive UX

**Role:** Frontend product/UI engineer. **Owns:** app shell, search/info/legend panels, controls, global visual tokens and responsive non-map components.

## Read first

Read `spec.md` Sections 1, 9–14 and `docs/UI-UX-LAWS.md`, then the ownership manifest and shared design/map contracts.

## Mission

Polish Urbanica into an Apple-inspired minimalist white exploration experience. Keep the dominant canvas white/soft-white, with subtle borders, quiet shadows, generous spacing and clear typography. The map context must fade smoothly into white so headings/cards are on clean white surfaces—not on top of a blurred or fully visible regional map. Keep controls, search, information and legend panels clear and responsive.

## Required work

1. Audit current app shell, layout, design tokens, typography, spacing and responsive breakpoints.
2. Implement white/soft-white surfaces and minimal elevation; avoid saturated large surfaces, neon, dark vignette, smoky fog, excessive blur and clutter.
3. Ensure headings, cards, search and controls occupy clean surfaces/negative space and do not overlay busy map content.
4. Refine search, info, legend and map-control affordances without changing geographic meaning.
5. Implement responsive desktop/mobile panel behaviour and accessible control targets.
6. Preserve existing app architecture and map engine.
7. Coordinate map canvas padding/overlay safe zones with Agent B through orchestrator; do not edit map-layer source files.
8. Capture desktop and mobile shell screenshots with realistic fixtures.

## Ownership boundary

Only paths assigned in `OWNERSHIP-MANIFEST.md`, typically app shell/components/styles outside map-layer ownership. Do not edit map sources/layers, geographic data, centre datasets or shared contracts. Global style token files must have a single owner; if they are shared, orchestrator assigns them explicitly.

## Definition of done

UI laws pass at desktop and mobile sizes; white fade creates clean negative space; no busy map beneath text; controls are usable and accessible. Provide screenshots and tests. End with `AGENT C — DONE` or `AGENT C — BLOCKED` and full session report.
