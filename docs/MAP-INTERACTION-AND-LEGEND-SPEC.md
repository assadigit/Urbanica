# Urbanica Map Interaction & Legend Refinement

**Status:** Approved owner brief — implementation pending  
**Date:** 29 December 2026  
**Repository:** `assadigit/urbanica`  
**Scope:** Map zoom limits/detail, council selection emphasis, map legend relocation  
**Visual references:** Owner-provided screenshots `23.webp`, `32.webp`, `999.webp` (current behaviour only; not geographic evidence)

## 1. Goal

Improve the map's usability at both metropolitan and local scales, make council selection unmistakable, and move the coverage key to the map itself.

This is a focused interaction/layout correction. Preserve Urbanica's existing calm visual language, data contracts, map geometry, data provenance, map palette and unrelated UI. Do not redesign the product.

The three required outcomes:

1. **Useful zoom range:** users cannot zoom so far out that metropolitan Melbourne becomes an insignificant speck, but can zoom far enough in to inspect street layouts, named streets and named alleys wherever the current data supports them.
2. **Selected council emphasis:** choosing an LGA/council from the Councils list flies to it and visibly highlights its polygon so it stands out from all unselected councils.
3. **Map key relocation:** the existing "Map Key & Coverage" legend moves from the left information panel to a floating, compact map legend at the bottom-right. The Councils, Key Centres and Data & Methodology sections remain in the left panel.

## 2. Current implementation findings

Verified against the open integration branch `integration/visual-fidelity` at specification time:

- `src/map/MapCanvas.tsx` sets MapLibre `minZoom={7}` and `maxZoom={16}`.
- `src/map/bounds.ts` defines `MIN_ZOOM = 7`; the metropolitan opening fit is computed from the actual viewport and boundary. The documented fit is around z8.4 desktop / z7.6 phone, subject to viewport/data.
- The opening fit and "Metropolitan view" reset are separate from the user's free zoom range. Keep their behaviour coherent.
- Street line geometry is documented as CBD and Southbank only (`src/layers/streets/index.ts`, `docs/SPEC.md`). It fades in from zoom 14.
- Street-name labels start at zoom 15.5. The current label filter includes primary, trunk, secondary, tertiary and unclassified named roads; it does not automatically include every service road, footway or lane class.
- Street tiles have their own source metadata bounds and min/max zoom. Increasing the map camera's max zoom does not create new street coverage or more detailed source data.
- The council index dispatches `urbanica:fly-to-lga` through `src/features/scope.ts`; `src/map/flyTo.ts` resolves the LGA and camera. This currently moves the camera but does not establish a selected-council visual state.
- The LGA GeoJSON source and base fill/outline are in `src/layers/lgas/index.ts`; the labels are a DOM overlay in `src/layers/lgas/Labels.tsx`.
- The scope card in `src/features/ScopeCard.tsx` currently contains the map legend and the Councils / Key Centres / Methodology tools together.

Re-check all of this against the latest merged base before editing. If implementation has evolved, preserve the intent and adapt to the actual code.

## 3. Zoom behaviour

### 3.1 Prevent excessive zoom-out

The current hard-coded zoom floor of 7 allows the user to zoom out well beyond the metropolitan overview fit. Replace the static assumption with a **data- and viewport-aware minimum zoom floor** based on the actual metropolitan fit.

Required behaviour:
- The normal opening camera continues to fit the complete active metropolitan boundary in the usable map viewport.
- The user may zoom out a small, deliberate amount beyond that overview, but cannot keep shrinking the metropolitan extent until it becomes a tiny island in a large blank canvas.
- Starting target: allow at most approximately **0.5 zoom levels below the computed metropolitan overview fit**, subject to the existing global safety floor and viewport constraints. The agent may tune this slightly after real-browser comparison, but must record the measured rationale.
- The floor must be recomputed when the map/container viewport changes and when the authoritative metro boundary replaces an opening fallback.
- It must work on desktop and phone, including the phone opening fit; never clamp the phone below the zoom needed to show the full metropolitan extent.
- Apply the same floor to mouse-wheel/trackpad, touch gestures, keyboard/API camera changes and the visible zoom-out button. A button-only guard is insufficient.
- The zoom-out button must become disabled or otherwise clearly non-actionable at the floor; keyboard/pointer gestures must also stop at the same floor.
- The "Metropolitan view" reset continues to restore the complete metropolitan overview, not the zoom floor and not a selected council.
- Do not change the initial opening fit to compensate for a broken zoom floor.

Implementation guidance:
- Inspect MapLibre's live camera and container sizing lifecycle. A dynamic `map.setMinZoom(...)` after the actual metro fit is available may be appropriate; avoid a race where the map briefly permits excessive zoom-out before data loads.
- During the initial loading phase, retain a conservative safe floor; refine it when the authoritative boundary fit is available.
- On resize, recalculate the floor without unexpectedly jumping the user's camera. If the current zoom is below the newly calculated floor, clamp only as needed and explain the behaviour.
- Avoid an infinite feedback loop between resize, fit calculation and map move events.

### 3.2 Allow close inspection

Raise the current camera zoom ceiling from 16 to a level that permits detailed inspection. Target **zoom 19** (or 20 if real browser testing shows that is necessary and remains stable); do not arbitrarily stop at 16.

Acceptance:
- The map can reach the chosen maximum through wheel, trackpad, touch and + button.
- At the highest useful zoom, existing street geometry remains crisp enough and named streets/alleys are legible where source data exists.
- Street-name labels continue to avoid collisions, remain upright/readable, and do not become an unreadable wall of labels.
- Named alleys / laneways should be included when they are actually present in the current tile data and have usable names. Review the current class filter at high zoom; if adding a class, do so only for named features and use collision handling / zoom-dependent priority. Do not blindly show every service road, footway or path.
- Verify that source maxzoom/overzoom behaviour is acceptable. The camera max zoom must not imply a source detail level the tiles do not contain.
- The existing street-label layer's 15.5 threshold may be adjusted if evidence shows the labels need to appear earlier/later. Keep overview map labels calm.

### 3.3 Geographic coverage guard

**Do not claim that street/laneway detail exists across all Metropolitan Melbourne.** The currently documented street dataset is CBD and Southbank only.

- Confirm actual tile metadata bounds, zoom range, source-layer and feature classes.
- Test the high-zoom experience in the covered CBD/Southbank area.
- Outside that data coverage, zooming in may still show the existing locality/council geometry, but must not fabricate street names or imply street data is loaded.
- If the owner expects all-metro street/laneway coverage, file a separate `REQUEST:` to the geographic data owner (Agent A under the current manifest) describing the required authoritative source, bounds, licence, pipeline and storage. Do not expand data scope or alter `scripts/data/**` / `public/data/**` in this task.

## 4. Selected council highlight

### 4.1 User-facing behaviour

When the user chooses a council in the Councils list (for example, **Dandenong / Greater Dandenong**):
- The map flies/fits to the council as it does today.
- The selected council polygon becomes unmistakably emphasized.
- The selected boundary must be visible at a glance against all neighbouring council boundaries.
- The selection remains visible after the camera movement finishes.
- Choosing another council transfers the emphasis to the new council; the previous council returns to its normal appearance.
- Choosing a Key Centre, choosing a suburb, clearing the suburb selection, or using the Metropolitan view reset must not leave a stale or misleading council highlight. Define and test a clear, deterministic clearing rule. Recommended: clear the council highlight when another geographic target (centre/suburb) or the metro reset is explicitly chosen; preserve it during ordinary pan/zoom.

### 4.2 Visual treatment

Use the existing Urbanica map palette and semantic accent tokens; do not introduce a new colour family.

Recommended treatment:
- Selected council interior: subtle translucent accent wash, clearly visible but not opaque; target fill opacity around 0.16–0.24.
- Selected council boundary: stronger accent stroke, approximately 3–4 px at council-view zoom, with a restrained light halo if needed for contrast.
- Selected council name: increase weight/contrast and optionally use a subtle white-backed label treatment; do not make it enormous.
- All other councils retain their current appearance.
- The treatment must remain legible over parks, water, locality lines and the existing land palette. It must not hide street detail.
- Do not recolour all councils or change the overall map palette.

### 4.3 Technical expectations

- Use the existing LGA identity contract (`lgaId`) and existing `urbanica:fly-to-lga` event. Do not introduce a second council identity scheme.
- Inspect how MapLibre feature IDs are assigned. If needed, use `promoteId: "lgaId"` on the LGA GeoJSON source and add a typed, tested feature-state expression.
- Keep the selected LGA state map-local unless the current architecture has a clearly appropriate existing shared state contract. Do not modify orchestrator-owned `src/core/**` without a `REQUEST:`.
- Ensure feature-state is reapplied after style/source updates, analogous to the existing suburb `FeatureStateSync` pattern.
- Do not make LGA polygons interactive in a way that steals suburb click/hover behaviour; the suburb remains the current map click target unless separately approved.
- If the council feature cannot be resolved, fail closed: do not highlight a different polygon.

## 5. Relocate Map Key & Coverage

### 5.1 What moves

Move the **legend portion only** of the current scope card:
- "Map Key & Coverage" heading.
- The coverage count / skyline treatment if it belongs to the legend header and still fits the compact floating form.
- Active Metropolitan Melbourne coverage swatch and explanation.
- Outside MVP / regional context swatch and explanation.
- Melbourne central-city outline or locality-anchor entry, with its current official/indicative wording.
- Existing Metropolitan Activity Centre marker.
- Future Metropolitan Activity Centre marker.

Preserve all existing conditional rendering, counts, geometry-status distinctions and copy. Do not invent or simplify geographic claims.

### 5.2 What stays in the left panel

Keep these sections in their current left-panel location and order:
- Councils (31) and its searchable list.
- Key Centres (11) and its entries.
- Data & Methodology.

The Calm Guide / welcome content remains unchanged. The left panel should become shorter because the legend is removed.

### 5.3 Map legend placement and visual design

- Render the legend as a compact floating card anchored to the **bottom-right of the map viewport**, within the map shell, not as a page footer.
- Match the existing Urbanica white surface, subtle border, restrained shadow and corner radius.
- It should read as a cartographic legend, not another large sidebar.
- Keep the existing map-key swatch shapes and colours; preserve text explanations and accessibility semantics.
- Do not duplicate the legend in the left panel.
- It must not obscure the most important map content, the zoom controls, MapLibre attribution or selected council boundary.
- Desktop: compact, readable, expanded by default if it fits comfortably. Constrain width (roughly 260–320px) and height; if needed, allow internal scrolling rather than letting it grow into a large panel.
- Phone: provide a compact collapsed legend trigger/card above the bottom sheet; opening it must remain reachable, scrollable and dismissible, without covering the sheet's primary controls.
- Respect safe areas (`env(safe-area-inset-*)`), keyboard navigation, focus-visible styling and WCAG 2.2 AA contrast/target sizes.
- Ensure it does not overlap the +/−/Metropolitan view controls or attribution. Coordinate the positions with the map owner; do not independently change another agent's CSS.

### 5.4 Architecture

Prefer extracting the legend into a dedicated feature component (for example, `MapLegend`) that receives the existing `ScopeData` and uses the existing theme-driven `Swatch` logic. Keep the CouncilIndex, KeyCentres and Methodology components in the left-panel scope card.

Avoid duplicating the data/conditional logic. One source of truth should render the legend, and the same component should not be rendered twice.

## 6. Ownership, concurrent work and race-condition prevention

At specification time, PR **#48** (`integration/visual-fidelity → main`) is open. Re-check GitHub; do not assume the status is unchanged.

The current integration ownership manifest assigns:
- **Agent B:** `src/map/**` and `src/layers/**` (map engine, zoom, map styling, LGA visual state, street labels).
- **Agent C:** `src/features/**`, `src/design/**`, `src/i18n/**`, `src/app/**` (legend extraction/relocation, responsive shell UI).
- **Orchestrator:** `src/core/**`, package manifests, CI, orchestration, canonical docs and integration.

The old `docs/SPEC.md` lane table and the active geographic-integrity ownership manifest describe different lane mappings. **The active manifest and current lane-check are authoritative.** Re-read them at implementation time.

### Mandatory no-race protocol

1. Do not modify code while PR #48 or its successor integration/release PR is open and still changing the relevant base.
2. At session start inspect active PRs, branch heads, worktrees, current `main` and integration head, and the progress reports of Agents B and C.
3. Wait until PR #48 (or its successor) is merged and Agents B/C confirm their current map/UI sessions are complete, or obtain explicit orchestrator approval for a serialized follow-on.
4. Never use another agent's worktree or branch. Never cherry-pick another agent's unmerged changes. Never edit shared worktrees.
5. The map and UI changes are separate ownership lanes. Coordinate as one feature, but keep writes isolated:
   - Agent B handles zoom bounds, street-label high-zoom behaviour and selected-LGA map rendering in `src/map/**` / `src/layers/**`.
   - Agent C handles legend extraction, left-panel removal and responsive floating map-legend UI in `src/features/**` / `src/design/**` / `src/i18n/**`.
   - If the legend placement requires changing `src/map/MapView.css` or any Agent B-owned map file, Agent C must file a precise `REQUEST:` to B; do not edit it.
   - If map work requires changes to `src/features/scope.ts`, `ScopeCard.tsx` or other Agent C-owned files, Agent B must file a precise `REQUEST:` to C; do not edit it.
   - Any shared contract, store, package, test harness, CI or ownership-manifest changes go through the orchestrator via `REQUEST:`.
6. The orchestrator must assign a single integration owner and decide whether B and C work sequentially or in isolated worktrees from the same accepted base. Do not assume both can merge independently if one needs the other's changed component interface.
7. Do not update `orchestrator/**`, `docs/SPEC.md`, `docs/PLAN.md`, `package*.json`, `src/core/**`, `scripts/ci/**`, `tests/**`, `public/data/**`, `scripts/data/**` or deployment config in an agent branch unless the current manifest explicitly permits it.
8. Agents must not merge to main, deploy or publish data. Open PRs to the integration branch specified by the current orchestrator.

### Required sub-agent usage

The lead/coordinating agent must use sub-agents for parallel, read-only work:
- **Map/zoom audit:** inspect zoom lifecycle, metro-fit camera, source min/max zoom, tile bounds, street-label thresholds and current tests.
- **Council-state audit:** inspect LGA feature identity, style layer order, event lifecycle and existing suburb feature-state pattern; propose the smallest safe selected-LGA implementation.
- **Legend/UI audit:** inspect ScopeCard composition, responsive panel/sheet, map shell stacking, zoom controls and attribution; propose placement without file overlap.

Sub-agents must not concurrently edit, install dependencies, commit, push or modify shared files. The lead consolidates findings and assigns a single writer per owned path. After implementation, run a separate read-only sub-agent review of the final diff.

## 7. Test plan and acceptance criteria

### Zoom
- Unit tests cover the computed minimum zoom floor for desktop, phone, unusually large/small viewports, delayed metro-boundary loading and resize.
- Tests prove the floor is derived from the metro fit and does not permit the map to shrink excessively.
- Playwright verifies wheel/trackpad or browser-supported zoom interaction and +/− buttons cannot cross the floor; the map reaches the selected max zoom.
- Verify "Metropolitan view" restores the complete metro boundary.
- At high zoom, capture the CBD/Southbank at a level where named streets and alleys are readable. Confirm no false claim outside source coverage.
- Test at least 1280×800 desktop and 390×844 phone.

### Council highlight
- Unit test LGA id resolution and feature-state/selection transitions (Dandenong → another council; council → centre; council → metro reset).
- Playwright: open Councils, select Dandenong, verify camera fits it and a distinct selected fill/boundary is visible; choose another council and verify the previous highlight clears.
- Pixel/DOM evidence should demonstrate selected vs unselected visual contrast. Do not rely solely on a test that checks the selected id in React state.

### Legend
- Playwright confirms the legend is absent from the left panel and present in the map's bottom-right region on desktop.
- Councils, Key Centres and Data & Methodology remain in the left panel and work as before.
- All existing legend entries and conditional states are preserved.
- Phone legend can be opened, read and dismissed without being hidden by the bottom sheet or covering essential controls.
- Verify no overlap with zoom controls and attribution at both target viewports.
- Keyboard and screen-reader labels remain meaningful.

### Required project gates

Follow current `orchestrator/AGENT-RULES.md` and the live package scripts. Run the required lint, unit tests, build, lane check and relevant Playwright/Chromium checks. Save real browser evidence in the progress path assigned by the orchestrator. Never report a test as passing unless it was run; report blocked gates precisely.

## 8. Explicit non-goals

- No new geographic datasets, no new street coverage pipeline and no changes to source data.
- No changes to metropolitan/council/suburb boundaries or geographic claims.
- No redesign of the Calm Guide, search, suburb preview or overall palette.
- No new map layers other than the minimum LGA selected-state rendering.
- No change to suburb selection semantics or the existing map click target.
- No new map modes, routes, address search or unrelated features.
- No global map-style rewrite.

## 9. Completion report

The coordinator must provide:
- latest accepted base SHA, branch, worktree and PR #48/successor status;
- which agents were active and how conflicts/races were avoided;
- sub-agents used and their read-only findings;
- exact files changed by Agent B and Agent C;
- final min/max zoom values and how the dynamic floor is calculated;
- actual street-tile geographic bounds and tested high-zoom examples;
- selected LGA visual treatment and state-clearing rules;
- legend desktop/phone placement and preserved entries;
- actual lint, unit, build, lane-check and browser test results;
- desktop and phone screenshots/evidence paths;
- commits, PR URLs, blockers and next-session prompt.

**Definition of done:** users can zoom out only to a useful metropolitan context, zoom in far enough to inspect the available named street/laneway detail, immediately recognize the selected council, and read the map legend in a compact bottom-right map overlay — without disrupting concurrent agents, changing geographic data or regressing the existing experience.
