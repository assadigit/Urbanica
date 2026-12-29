# Map interaction & legend corrective round — coordinator notes

Spec: `docs/MAP-INTERACTION-AND-LEGEND-SPEC.md`. This file is the lead's record: the gate, the audits, the two lane PRs, the measurements and what remains. Lane details are in `docs/progress/B-MAP-LAYERS.md` (session 5) and `docs/progress/C-UI-SHELL.md` (session 4) on the lane branches.

## Status (29 December 2026): implemented, two PRs open, not merged, not deployed

| Item | Where |
|---|---|
| Integration branch for this round | `integration/map-interaction-legend` (created from `main` @ `e798472`; the orchestrator may retarget) |
| Agent B — zoom, streets, council highlight | `agent/b-map-corrective` @ `167bc5a` → PR #55 https://github.com/assadigit/Urbanica/pull/55 |
| Agent C — floating legend | `agent/c-ui-legend` @ `4bac0e0` → PR #56 https://github.com/assadigit/Urbanica/pull/56 |
| Combined check | both branches merged locally at `167bc5a` + `4bac0e0` (no shared files, clean merge): lint clean, build ok, 501 tests passed / 1 skipped, browser checks 60/60 (38 map + 22 legend); desktop floor measured at 0.51 levels |

## 1. Integration gate

- At session start PR #48 (`integration/visual-fidelity → main`) was open and receiving merges (#45, #47, #50 landed on it within the hour), so no file was edited.
- PR #48 merged at 03:15 UTC → `main` @ `e798472`. No open PR remained; every lane branch (`agent/b-map-fidelity`, `agent/c-ui-fidelity`, `agent/e-qa-fidelity`) was at or behind the integration head, and both Agents B and C reported DONE in their latest sessions. The no-race protocol of spec §6 was then satisfied and the work started from `e798472`.
- The spec file was not on the integration branch (it arrived on `main` with `993ee01`); the audits read it from `main` and audited the code at the integration head `7535d09`, whose `src/` is what merged.

## 2. Read-only audits (three sub-agents, before any edit)

- **Zoom and streets:** limits were literals (`minZoom 7`, `maxZoom 16`); the metropolitan fit is `metroOpeningCamera` (fit ≈ 8.34 desktop, 7.20 phone with the shipped data); the map is created only after the suburbs resolve; react-map-gl re-applies a `minZoom` prop only when its value changes, so an imperative `setMinZoom` survives; `setMinZoom` lives on `map.getMap()`, not the ref. Street tiles: bounds `[144.9405, -37.8358, 144.9758, -37.8015]`, z13–16, 102 tiles, classes include 723 named `service`, 999 named `residential`, 167 named `pedestrian` ways that were never labelled.
- **Council highlighting:** the `urbanica:fly-to-lga` event carries `lgaId` (Greater Dandenong is `lga-326`), resolved against the loaded data; the councils source had no `promoteId`, so feature-state could not address a council; council names hide from z10.5 while 26 of 31 council fly-tos end above it; there is no reset event (the reset button moves the camera directly); centre markers bypass the window event.
- **Legend and UI:** the legend is the top of the scope card, rendered in both the panel and the sheet; the map shell fills the viewport, so a fixed card is anchored to the map without touching a map file; exact rectangles of the zoom column, reset button, attribution and sheet at 1280×800 and 390×844.

## 3. What was built

**Zoom.** Floor = clamp(fit − 0.5, 7, 18), where fit is the metropolitan overview fit; recomputed on mount, on resize and when the boundary arrives; wheel, touch, keyboard and − all stop there; − is disabled at the floor, + at the ceiling 19. Measured: desktop 804 → 568 px of perimeter width = 0.50 levels; phone 366 → 318 px = 0.20 levels (the safety floor 7 applies). Reset restores the overview.

**Streets.** Lanes and pedestrian ways labelled from z17, alleys (service ways) from z18, ramps never; cap 24 → 36 → 48. At z19 at Centre Place: Centre Place, Degraves Street, Flinders Way, Flinders Lane, Elizabeth Street are labelled (desktop).

**Council.** Accent wash 0.20 and a 3–4 px outline on the chosen council, its name on a white pill at every zoom; cleared by another council, a key centre (list or marker), a suburb (including a map click on the suburb already selected) or the reset. Pan, zoom and clearing the suburb keep it.

**Legend.** `MapLegend` floats at the bottom-right (300 px wide, list scrolls inside) on desktop under its former heading "Map key & coverage" and is a collapsed trigger above the sheet on phones; no overlap with the zoom controls, attribution, panel or sheet. The panel keeps Councils, Key Centres and Data & Methodology under the title "Councils, centres & methodology".

## 4. Read-only QA review and follow-up

A separate reviewer audited both lane branches against the spec (no blocking defect) and ran lint, unit tests and the type check on both. Five low-severity findings, all addressed in the follow-up commits `167bc5a` (B) and `4bac0e0` (C): zoom buttons keep keyboard focus at the limits (`aria-disabled`, not `disabled`); a map click on the already-selected suburb clears the council highlight; the selected council's name is measured while visible on its first frame; a stale name set no longer suppresses a centre label past the council band; the legend carries its "Map key & coverage" heading. The reviewer also caught a miscount in B's first report (the branch had 491 passing tests, not 618); the corrected figure is 495 passed, 1 skipped, 50 files. The map branch's browser verification now has 38 checks (38/38) and the legend's 22 (22/22).

## 5. Open items

1. Agent E: `tests/e2e/overview.e2e.ts:247` reads the legend from `scope-card` and fails on PR #56 (72 passed, 2 failed on the Chromium projects); it must read `[data-testid="map-legend"]` and open the trigger on the phone project. The §7 Playwright gates (floor, ceiling, reset, z19 CBD capture, council highlight with pixel contrast, legend placement) are still to be written; the lead's verification scripts can be adapted.
2. Orchestrator: `orchestrator/CONTRACTS.md` rows for the two new layers, the label hook, the clearing rule and the zoom limits; decide whether the opening padding should reserve the bottom-right (the desktop legend covers the perimeter's south-east corner at the opening view).
3. Owner decision: the phone gets 0.2 levels of zoom-out slack because the safety floor stays at 7; lowering it to 6 gives 0.5.
3a. Orchestrator or Agent C: one residual stale-highlight path — picking the *already-selected* suburb again from the search box (or a deep link) changes no selection state, so a council chosen in between stays highlighted. Either a `selectionSeq` counter in `src/core/store.ts` `select()` (B's `CouncilSelectionSync` can subscribe to it) or an event from `SearchBox`. `src/core/**` is orchestrator-owned, so it was not changed.
4. WebKit and Firefox were not run locally (not installed); CI runs them on both PRs.
5. Street coverage remains CBD and Southbank only; all-metro coverage is a separate data request.

## 6. Next session

1. Wait for Agent E's gate update and the orchestrator's CONTRACTS edit; merge #55 then #56 into `integration/map-interaction-legend`; run lint, unit, build, lane check and all six Playwright projects on the integration branch.
2. Capture the integrated evidence at 1280×800 and 390×844 (legend vs zoom column; council highlight at the overview, transition and locality bands).
3. Open the integration PR into `main`; the orchestrator merges and deploys.
