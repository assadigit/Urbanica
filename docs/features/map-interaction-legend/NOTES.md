# Map interaction & legend corrective round — coordinator notes

Spec: `docs/MAP-INTERACTION-AND-LEGEND-SPEC.md`. This file is the lead's record: the gate, the audits, the two lane PRs, the measurements and what remains. Lane details are in `docs/progress/B-MAP-LAYERS.md` (session 5) and `docs/progress/C-UI-SHELL.md` (session 4) on the lane branches.

## Status (30 December 2026, session 3): the round is landed and closed — the owner merged PR #86 into `main` (b22c894); PR #65 closed as superseded

| Item | Where |
|---|---|
| Integration branch | `integration/map-interaction-legend`: `main` @ `95c411b` (fast-forward) → merge of PR #55 (`e568981`) → merge of PR #56 (`77801f7`) → Agent E's documented gate fix `6ce4f92` |
| Agent B — zoom, streets, council highlight | `agent/b-map-corrective` @ `167bc5a` → PR #55 https://github.com/assadigit/Urbanica/pull/55 (merged into the integration branch by the lead) |
| Agent C — floating legend | `agent/c-ui-legend` @ `4bac0e0` → PR #56 https://github.com/assadigit/Urbanica/pull/56 (merged into the integration branch by the lead) |
| Integration PR | open into `main` (see §7) — not merged, not deployed |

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

## 7. Session 2 (29 December 2026) — integration

The owner directed the lead to proceed without waiting for Agent E's gate update: both lane PRs had been open and unchanged, `main` had advanced (PRs #49–#52: content phases, rent data, the round-3 CBD name, lane F media) and no lane branch carried the test fix.

**Pre-merge checks.** PR #55 and #56 both open at their session-1 heads (`167bc5a`, `4bac0e0`); `integration/map-interaction-legend` still at `e798472`; the e2e fix of open item 1 on no branch (verified by grepping every remote branch head for `map-legend` in `tests/e2e/overview.e2e.ts`); the orchestrator's CONTRACTS rows also absent (only the round-3 CBD-name amendment had landed). File-level overlap between main's advance and the two PRs: none with B; two files with C (`src/i18n/en.ts`, `src/features/preview.test.tsx`), both in disjoint hunks.

**Merges (merges only, no force-push, no rebase).**
- `main` @ `95c411b` merged first — a fast-forward, since the integration branch sat at the round's base `e798472`.
- PR #55 merged second (`e568981`): no conflicts.
- PR #56 merged third (`77801f7`): no conflicts.
- `6ce4f92` — Agent E's documented fix applied by the lead on the integration branch, because no lane branch carried it: `tests/e2e/overview.e2e.ts:247` now reads the coverage entries from `[data-testid="map-legend"]` and opens the collapsed trigger first on the phone projects. Test-only; the assertions are unchanged. This closes open item 1's first half (the §7 gates remain unwritten).

**Gates on `integration/map-interaction-legend` (all run, nothing reported that was not run).**

| Gate | Result |
|---|---|
| `npm run lint` | clean (211 files) |
| `npm test` | 59 files, **743 passed, 2 skipped**, 0 failed |
| `npm run build` | ok (`tsc --noEmit` + vite) |
| `node scripts/ci/lane-check.mjs` | exit 0 |
| `npx playwright test` — all six projects | **222 passed, 12 skipped (all by design), 0 failed** (22.8 min; skips: the budget gate runs only on chromium-phone, the station-label gate only on the trusted-canvas projects, the 44 px touch-target gate only on phone sizes) |

WebKit and Firefox ran locally for the first time this round: the sandbox has no `/dev/dri`, so headless EGL (WebKit WPE, Firefox headless WebGL) never initialises. They were run **headed against Xvfb with software EGL** (Mesa llvmpipe via a local, non-system library prefix; the WebKit bundle's own wrapper resets `LD_LIBRARY_PATH`, so the libraries were copied into the bundle's own lib dir, and Playwright's host validation was skipped because the dynamic linker resolves everything it checks). Chromium ran exactly as the repository config specifies. The local headed config (`pw-local.config.ts`, kept out of the repository) is otherwise the repository config: same projects, viewports, webServer and timeouts, one worker.

**Evidence** at 1280×800 and 390×844 in `docs/progress/evidence/LEAD-MAP-INTERACTION-LEGEND/` (on the integration branch, ten PNG each under 400 KB + `evidence-report.json`): the opening view with the legend vs the zoom column (both viewports, measured no-overlap), the phone legend opened above the sheet, Greater Dandenong selected in the locality/transition/overview bands (accent wash and name pill in each; 15–50% of pixels carry the accent tint, measured), the z19 CBD ceiling with the street/laneway labels, and the floor/ceiling button states asserted (`aria-disabled`). 29/29 checks, no page errors. Captured by a one-off Playwright script (kept out of the repository) driving only public interfaces; the desktop zoom-floor and phone ceiling shots were left to Agent B's r3 evidence to stay within the ten-file budget.

**The integration PR into `main`** — opened by the lead per the owner's direction; **not merged, not deployed** (the orchestrator's move). The two lane PRs #55 and #56 are absorbed by it.

**Open items after this session:** §5 items 2–5 (CONTRACTS rows, the two owner decisions, the residual stale-highlight path, street coverage) unchanged; item 4 (WebKit/Firefox local runs) closed by this session's Xvfb method; item 1's remaining half (the §7 Playwright gates) still with Agent E; the PR adds one more: GitHub credentials for this session were rejected by the API (`401 Bad credentials`), so the branch was pushed and the PR opened only after the owner reissued a token.


## 8. Session 3 (30 December 2026) — the landing, the close-out

**The owner landed this round through PR #86.** Between the session-2 close and this session the owner took `agent/map-ui-fixes` (PR #86 — the same core features re-cut on current `main`: the floating legend without the coverage group, the council highlight through a `useCouncilSelection` store in `src/core/store.ts`, the metro-fit floor, a "Rent" label, the "Outside metropolitan Melbourne" wording) and merged it into `main` at 01:03 UTC (`b22c894`; the CI quality job and the deploy went green). PR #65 remained open and was **closed as superseded** with a comment linking this file and the integration record; nothing was force-pushed and no other agent's open branch was touched.

**Landed design vs this round's spec** — the deviations are owner direction, recorded in `docs/SPEC.md` as amended by #86:

- **Zoom floor** = the exact metropolitan fit for the viewport (`metroFitZoom`), recomputed when the viewport refits — not fit − 0.5. The spec's "at most ≈ 0.5 levels below the fit" permitted this; §5 item 3's phone-slack question is answered: the owner's cut allows none.
- **The ceiling stays 16.** This PR's z19 target was written when the CBD/Southbank z13–16 street tiles still existed; `main`'s detail set is the z14–15 urbanica-tiles ("zoom 16 overzooms them" — `docs/SPEC.md`), and the spec itself forbids a camera max that implies source detail the tiles do not contain. Raising the ceiling is a data question (a z16+ tile set), not a camera one.
- **The coverage/centres legend group is gone** (asserted by `tests/e2e/map-ui.e2e.ts` and the rewritten overview gate). The floating key carries the four map-detail groups; the left panel is "Councils & centres" with the index, key centres and methodology.
- **Council highlight** = `theme.perimeter` teal wash 0.14 + a 2.5–3.5 px outline + a bold 17 px white-pill name (`.lga-label.is-selected`), through `promoteId: "lgaId"` feature-state, reapplied on style updates (the spec's 0.16–0.24 wash target was not carried; the live pixel evidence below shows the landed treatment unmistakable — max channel delta 51.5/255 against the neighbour, 95 % of sampled pixels differing).
- **The clearing rule** (closes §5 item 3a differently from the proposed `selectionSeq`): `useSelection.select()` always clears the council — including re-picking the already-selected suburb from the search box; another council replaces; key centres, the Metropolitan-view reset, pan and zoom preserve it. Unit-tested in `src/core/store.test.ts`, asserted in e2e through feature-state and the label class.

**Verification of the landed line (`main` @ `b22c894`; nothing reported that was not run).**

| Gate | Where | Result |
|---|---|---|
| `npm run lint` | local (staged sandbox) | clean, 234 files |
| `npm test` | local (staged sandbox) | 67 files, **899 passed, 2 skipped**, 0 failed |
| `npm run build` | local (staged sandbox) | ok (`tsc --noEmit` + vite) |
| `node scripts/ci/lane-check.mjs` | local | exit 0 |
| Playwright `chromium-desktop` + `chromium-phone` (full suite, repository projects and config) | local | **182 passed, 2 skipped, 0 failed** (21.4 min) |
| Playwright all six projects | GitHub, PR #86's branch (`agent/map-ui-fixes` @ `20e9be3` — the merged tree) | green (run 52644472562) |
| CI quality + deploy + budget | GitHub, `main` @ `b22c894` | green; deployed 01:05 UTC |
| CI E2E matrix | GitHub, `main` @ `b22c894` | Chromium + Firefox green; **WebKit failed twice on `tests/e2e/app.e2e.ts:215`** (the attribution gate: the map never finished booting on those WebKit runners — "Loading the map…" in the error context; one rerun failed the same way). The test is the only gate that asserts the attribution without waiting for the map; every other gate waits. Fixed by the follow-up `tests:` PR adding the map wait. The same tree passed WebKit on the PR branch's run. |
| Live deployment (`urbanica.urbanica.workers.dev`) | this session's capture script (kept out of the repository) | **36/36 checks** — see the evidence below |

The local runs used the exact locked versions (`pnpm import` from `package-lock.json`) but the sandbox could not hold the full dependency tree at once, so the gates ran in stages: the build/e2e stage omitted only tools the gates do not exercise (`wrangler`, `sharp`, `pmtiles`, `geojson-vt`, `mapshaper` outside the unit run); `npm test` ran with `mapshaper` and `@playwright/test` present as its suite requires. The staged `package.json` was never committed; `npm ci` on GitHub ran the full tree.

**Evidence** — `docs/progress/evidence/LEAD-MAP-INTERACTION-LEGEND/` (session-3 files; session-2's ten PNG documented the superseded line and were not ported): eight PNG (desktop 1280×800, phone 390×844, DPR 1, each under 400 KB) plus `evidence-report.json` (36 checks, the deployed commit, the pixel-contrast measurements), all captured from the live deployment through public interfaces only. The set: the opening view at the floor with the floating legend beside the zoom column (no overlap measured against the zoom column, the attribution, the panel or the sheet), Greater Dandenong selected in the council band (teal wash + white name pill; pixel contrast vs Casey measured), the pill after zooming in, the z16 CBD street labels (31 labels), the Rent tile on the suburb preview, the phone's collapsed trigger and opened key above the bottom sheet, and the phone council highlight. Session-2's remaining §7 item (pixel-contrast evidence rather than state-only assertions) is closed by the report's measurements.

**Records.** `orchestrator/CONTRACTS.md` rows amended this session: §5.1 the two selected-council layers and their order, §5.2 the `.lga-label.is-selected` hook, §5.4 the zoom limits (the fit is the floor; the ceiling and its tile rationale; the reset never touches the selection), §6 the floating map key, the council-selection clearing rule and the retired "Outside MVP coverage" copy.

**Open after this session.**

1. **The desktop opening-padding bottom-right reservation** (§5 item 2's second half, still open): the floating key (198 px wide, 68 px off the right edge) covers the perimeter's south-east corner at the opening view on 1280×800. Whether `openingPadding` should reserve the bottom-right is an owner decision; today the overview is framed for the left panel only.
2. **A z16+ tile set** is the prerequisite for any camera ceiling above 16 (see above).
3. All-metro street/laneway coverage beyond the z14–15 urbanica-tiles remains the separate data request (§5 item 5).
4. WebKit CI runners still occasionally starve the map boot (PR #61's note); the attribution gate now waits like the rest, but the underlying runner contention is GitHub-side.
