# Spec compliance — the honest audit (round 2, visual fidelity)

**Tree audited:** `agent/e-qa-fidelity` at the commit of this file = `main` `ed4de8e` (geographic-integrity round) + the round-2 brief `0c6a432`. Agents B (map palette, lock markers, reset button) and C (shell) had **not** merged when this was written; every row says what is true on this tree, not what a lane intends to deliver. Session 2 re-scores the matrix on the integrated tree.

**Status words.** `pass` — a gate or data test run on this branch proves the requirement, or a reviewer checked it on captures produced on this branch. `partial` — proven in part, approximated, or measured with a gap that the note names. `fail` — a gate on this branch fails. `blocked` — the source or the lane the requirement depends on is not available; the note names it.

**Evidence produced on this branch** (nothing below rests on a previous round's run):

- Playwright 1.66.1, Chromium 143.0.7499.4 (the sandbox build linked as the expected version), projects `chromium-desktop` (1280×800) and `chromium-phone` (390×844, 2×), `E2E_PORT=4180` — `tests/e2e/*.e2e.ts`. A test id is cited as `file › test title`.
- vitest: `npm test` — `tests/geography.test.ts` (22), `tests/context-data.test.ts` (7), `tests/fail-closed.test.ts`, `src/map/style.test.ts`, `src/map/geometry.test.ts`, `src/features/scope.test.ts`.
- Captures: `docs/qa/*.png` + `docs/qa/manifest.json` (visual harness on this branch; the manifest carries the scenery readings — colour classes of the bay, Royal Park, the regional tone and the land at every overview capture).
- Data: `public/data/*.geojson`, `metadata.json`, `qa-report.json`, `SOURCES.md`; sources: `docs/CONTEXT-SOURCES.md`.

**How the scenery was measured** (the new regression gates, `tests/e2e/scenery.e2e.ts`): after the overview settles, the view's projection is fitted from the visible `.centre-marker[data-centre-id]` boxes (centred on the strategic-centres points of `strategic-centres.geojson`; Web Mercator, residual ≤ 1 CSS px, measured 0.000), the DOM overlays are hidden, the page is screenshotted, the PNG is decoded inside the page and pixels are classified at projected coordinates. Sample points are verified against the shipped polygons at test time. Tolerances are in the file header and `docs/QA-REPORT.md` §9.

## 0. What this audit found on `main` before the round-2 fixes

| # | Finding | Where it shows | Guarded by |
|---|---|---|---|
| R1 | **Regression since PR #37.** `src/map/style.ts` registers no `water` or `parks` source, so MapLibre rejects the whole diffed style (`Error: layers[8]: source "water" not found`): Port Phillip Bay, Western Port, every park, the regional context and the station dots do not paint at any zoom. Measured on this branch: the bay at [144.95, −38.30] is `#ffffff` (81/81 white pixels at 1280×800); Royal Park's footprint has 0 green pixels; the regional tone 9 km north of the perimeter is `#ffffff`; after flying to Parkville 0 % of the canvas is park-green. | `scenery.e2e.ts › Port Phillip Bay is blue…` and › after flying to Parkville… (both fail on this tree, by design until Agent B's PR merges) | the same gates, plus the console-error assertion that names the rejected style |
| R2 | **Palette.** Active land `#f4f6f8` on a white canvas differs from white by 11 levels in its red channel; council labels are near-black. The owner's verdict ("bland and black and white") is the row-§9.1/§9.2 `fail` below. | `palette.e2e.ts › council and locality labels reach 4.5:1…` (reads the painted fills; cannot measure the park fill until R1 is fixed) | the palette amendment (Agent B) + the painted-fill contrast gate |
| R3 | **Callout covers centre markers on the phone.** At 390×844 the "Melbourne central city" pill (143×21 px) fully covers the Box Hill and Ringwood marker dots (10×10 px each). Not seen at 1280×800 (0 overlapping pairs). | `overview.e2e.ts › at the overview no council label, callout, centre label or marker dot overlaps another` — fails on `chromium-phone` only | the same gate |
| R4 | **Lock markers and the reset button do not exist yet** (`aria-label="Outside current MVP coverage"`, button "Metropolitan view"). | `palette.e2e.ts` reset, reduced-motion (fail); lock-marker gate passes vacuously with 0 markers and gates names, count ≤ 3, position outside coverage and contrast once they ship | the same gates |

Not regressions but worth a row below: the Hoddle Grid outline is blocked (no machine-readable official polygon; `docs/CONTEXT-SOURCES.md` §4) and the Cloverton future centre is omitted (not a gazetted locality; §5 there).

## 1. `spec.md` §8 — label hierarchy and zoom behaviour

| # | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 8.1a | At the overview show council names, not locality names | pass | `overview.e2e.ts › opens in the overview band…` (≥ 20 council labels at 1280×800, ≥ 10 at 390×844; 0 `.suburb-label`) | Measured 27 / 13 visible council labels. |
| 8.1b | Council labels larger and semibold, with the exact official display names | pass | `palette.e2e.ts › council and locality labels reach 4.5:1…` (font-weight 600, 13 px desktop / 12 px phone, larger than the 11.5 px locality labels); `overview.e2e.ts › labels, callout and markers carry the shipped data's identity` (every `.lga-label` text equals `LgaProps.name`) | The typography assertion runs in a test that fails later on the park fill (R1); the typography part passed before that point on this branch — re-run after B lands for a clean pass. |
| 8.1c | Locality label DOM elements hidden at the overview | pass | same opening-view gate (0 visible `.suburb-label` at both sizes) | — |
| 8.1d | The LGA label layer is independent of `SuburbLabels` | pass | the gates select `.lga-label[data-lga-id]` and `.suburb-label` as separate hooks; `src/layers/lgas/Labels.tsx` is a module of its own | Structural; no shared component. |
| 8.1e | Point-on-surface or another verified interior anchor, never a raw centroid | partial | `src/map/geometry.test.ts › visualCenter picks an interior point away from the boundary`, `labelAnchor uses the largest ring of a MultiPolygon` (unit tests of the anchor function, run on this branch) | No end-to-end gate asserts that every rendered council label sits over its own LGA: at the overview the placement pass may move a label to a slot beside a small LGA, so "inside the polygon" is not the right observable. Approximate. |
| 8.1f | Collision avoidance, responsive priorities, deterministic placement; no label overlap | partial | `overview.e2e.ts › at the overview no council label, callout, centre label or marker dot overlaps another` (desktop 0 pairs; phone fails — R3); `src/map/labelPlacement.test.ts` (8 unit tests) | Passes on desktop, fails on the phone (R3). Determinism is not gated. |
| 8.1g | Where small inner LGAs cannot be labelled, provide a complete council index/list/search | pass | `a11y.e2e.ts › the scope card, council index and key centres expose named, keyboard-operable controls` (≥ 31 entries, labelled "Filter councils" input); `overview.e2e.ts › choosing a council flies to its LGA…` | 4 of 31 labels are not placed at 1280×800, 18 at 390×844; the index carries all 31. |
| 8.1h | The council-only rule does not suppress the CBD callout and centre markers | pass | opening-view gate (one visible `.cbd-callout`, ≥ 8 / ≥ 6 existing markers) | — |
| 8.2a | Council labels progressively reduce emphasis and fade as the user zooms in | partial | `overview.e2e.ts › zooming in crosses the transition band…` (≥ 1 council label still visible on desktop); `docs/qa/transition-*.png` and the manifest's `hooks.dimLgaLabels` | The gate asserts presence, not that every label is dimmed at the band's start; "progressive" is read from the captures, not asserted. |
| 8.2b | Locality names progressively enter with zoom and polygon screen size | partial | transition captures (`docs/qa/transition-*.png`, locality labels counted in the manifest); `overview.e2e.ts › in the locality band…` (≥ 20 locality labels on desktop) | Entry by polygon screen size is B's unit-tested threshold; not gated end to end. |
| 8.2c | No range where council and locality labels compete at equal weight | partial | `palette.e2e.ts › … council and locality labels reach 4.5:1…` (council 600 weight, locality 500, smaller); transition captures | A judgement from the captures and the type scale, not a measurement of "equal weight". |
| 8.2d | Short restrained fade, respecting `prefers-reduced-motion` | pass | `a11y.e2e.ts › the overview stays complete and the zoom buttons still change the band without overlay animation` | Fade duration itself is not measured; no overlay animation runs under reduce. |
| 8.3a | Locality labels primary, smaller, regular-weight in the locality band | pass | `overview.e2e.ts › in the locality band of inner Melbourne…` (≥ 20 locality labels; council labels hidden or dim); `palette.e2e.ts` typography (500 weight, 11.5 px < council) | "Regular-weight" read as lighter than semibold; the app uses 500. |
| 8.3b | Collision detection retained and tuned (candidate filtering, anchors, bounds, mobile) | pass | `overview.e2e.ts › in the locality band no two locality labels overlap` (0 pairs at both sizes); `src/map/labelPlacement.test.ts` | — |
| 8.3c | Larger localities label earlier; small ones only with enough screen space | partial | `src/layers/suburbs` thresholds are unit-tested (vitest total 403 passed); `docs/qa/locality-inner-*.png` | Observed on captures (25 labels desktop, 5 phone in inner Melbourne); the size rule itself is not gated end to end. |
| 8.3d | Hovered/selected labels take priority without crowding | partial | `app.e2e.ts › clicking a suburb locks it; Escape clears`, `flyto.e2e.ts › searching a far suburb flies there and its label is in the free area` | Selection priority is shown; "without crowding" after a selection is not gated. |
| 8.3e | Exact official locality display names | pass | `tests/geography.test.ts › carries the unchanged suburbId/name/inner and the Vicmap source identity on every locality`; `app.e2e.ts` / `flyto.e2e.ts` label texts (Carlton, Pakenham, Cranbourne) | Names come from the data file; no e2e compares every rendered label to the file. |
| 8.4a | At deeper zoom progressively reveal water, parks, street/station detail | **fail** | `scenery.e2e.ts › after flying to Parkville the park tone covers a visible share of the canvas` (0 % green, expected ≥ 1 %); `stations.e2e.ts › a station name is visible at zoom 15.5…` passes (DOM label, not the dot) | R1: water, parks and station dots do not paint; street tiles do (seen in the East Melbourne capture). Station dots are not pixel-gated (they paint only from zoom 14 and no public camera move frames the CBD grid deterministically — measured). |
| 8.4b | No unsourced names or third-party tiles | pass | `scenery.e2e.ts › every request of the opening comes from the site itself…` (one host: the site); `src/map/style.test.ts › has the contract source ids and no glyphs or third-party tiles` | — |
| 8.5a | Documented zoom bands (overview, transition, locality, detail) | pass | `data-zoom-band` gates in `overview.e2e.ts`; `orchestrator/CONTRACTS.md` §5.3; `src/map/zoomBands.ts` | — |
| 8.5b | Starting thresholds ≈ z8–9.5 / 9.5–10.5 / ≥ 10.5 | pass | opening zoom measured through the fitted projection: 9.34 (1280×800), 8.78 (1024×768), 8.20 (390×844) | Desktop sits at the top of the contract's expected 8.3–9.3; the phone fits at 8.20, above the expected 7.2–7.8 — the fit is smaller than the contract anticipated, which is not a failure. |
| 8.5c | Test at desktop and mobile sizes; legibility over showing every label | pass | every gate runs in both projects; 27 / 13 council labels | — |
| 8.6A-1 | Visible but restrained Hoddle Grid / central-city outline with a light tint at the first view | **blocked** | `docs/CONTEXT-SOURCES.md` §4 (no machine-readable official polygon; planning-schemes API 403 to the sandbox; City of Melbourne pages bot-blocked) | The app shows a point anchor and a pill callout instead. Unblock options are listed there. |
| 8.6A-2 | Callout wording matches the geometry's source | partial | `overview.e2e.ts › labels, callout and markers carry the shipped data's identity` (fallback branch: text = the `central_city` feature's name "Melbourne central city", `data-geometry-kind="point"`, `data-geometry-status="official_source"`); `overview.e2e.ts › the scope card states…` ("locality anchor point, not a boundary") | With no outline there is no "Hoddle Grid (CBD core)" or "(indicative extent)" to assert; the anchor wording is the orchestrator's decision 1 and makes no boundary claim. |
| 8.6A-3 | Small leader-line callout when the polygon is too small | partial | `docs/qa/overview-*.png` (leader line from the pill to the anchor point) | The pointer terminates at the sourced locality anchor, not at an outline. |
| 8.6A-4 | Displayed geometry tied to the in-force Melbourne Planning Scheme Hoddle Grid Plan or another identified CoM source | **blocked** | `docs/CONTEXT-SOURCES.md` §4 (Clause 11.03-6L-09 identified; the plan is a figure without geometry) | — |
| 8.6A-5 | Phase 0 reconciles the source terminology | pass | `docs/CONTEXT-SOURCES.md` §4 "Terminology"; `orchestrator/SPEC-CORRECTIONS.md` (Clause 11.03-1S → 11.03-6L-09) | Documented, with the spec correction requested. |
| 8.6A-6 | A derived/digitised outline only after the method, source map, CRS and uncertainty are recorded; labelled "Indicative…" | **blocked** | `docs/CONTEXT-SOURCES.md` §4 "Street-centreline derivation — not performed" | Correctly *not* done: no read source names the bounding streets. |
| 8.6A-7 | Never the whole City of Melbourne LGA as a CBD proxy; no ABS SA2 | pass | `tests/context-data.test.ts › is not shipped: the point anchor…` (one `central_city` anchor inside the Melbourne LGA and the perimeter; no polygon shipped) | The fallback is a point, not an LGA-shaped proxy. |
| 8.6B-1 | Designated Metropolitan Activity Centres as small distinct point markers from the current published list | pass | `tests/context-data.test.ts › is a list of Point features…` and › has a central city and at least 8 existing centres; opening-view gate (10 existing + 1 future markers visible) | Plan for Victoria (2025) legend, `docs/CONTEXT-SOURCES.md` S5. |
| 8.6B-2 | The Plan for Victoria centres, including future Cloverton and Cobblebank | partial | `public/data/strategic-centres.geojson` (11 features); `docs/CONTEXT-SOURCES.md` §5 | Cloverton omitted: not a gazetted bounded locality and the Map 12 digitisation was not done. Recorded, not guessed. |
| 8.6B-3 | Existing centres distinguished from future ones | pass | `overview.e2e.ts › future centres are hidden or visibly distinct…`; `a11y.e2e.ts` targets (44 px markers) | Cobblebank: dashed muted ring. |
| 8.6B-4 | Compact dot/halo with a secondary-weight label; no catchment polygons | pass | `tests/context-data.test.ts › is a list of Point features — never catchment polygons`; `docs/qa/overview-*.png` | — |
| 8.6B-5 | On collision keep markers visible; collision-aware labels, decluttering or a compact index | partial | `overview.e2e.ts › choosing a key centre flies to it…` (the Key centres list); markers ≥ 8 / ≥ 6 even when labels thin | On the phone the callout covers two marker dots (R3) — the list still reaches them. |
| 8.6C | Optional inner-city precincts, only with a verified source and designation | **blocked** | `docs/CONTEXT-SOURCES.md` §5 (plan figures without machine-readable geometry; file not written) | Optional in the spec; correctly absent. |
| 8.6D-1 | Priority 1: perimeter and the 31 council areas | pass | `palette.e2e.ts › the perimeter is painted in the legend's perimeter tone…`; opening-view gate | — |
| 8.6D-2 | Priority 2: central-city callout and outline | partial | opening-view gate (callout); outline blocked (8.6A-1) | — |
| 8.6D-3 | Priority 3: centre markers and secondary labels | pass | opening-view gate | — |
| 8.6D-4 | Priority 4: locality names hidden until the locality band | pass | opening-view gate (0 locality labels) | — |

## 2. `spec.md` §9 — visual direction

| # | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 9.1a | Premium exploration atlas with subtle game-map cues; calm, clean, contemporary | **fail** | `docs/qa/overview-1280x800.png` and the manifest's scenery readings (bay `white 1.0`, park `green 0`); owner's verdict of 2026-12-29 | Without water, parks or regional colour the map is black and white. Re-score after Agent B's palette lands. |
| 9.1b | The visual concept is a mood reference only, never a data source | pass | `overview.e2e.ts › the scope card states…` (no UGB entry); `tests/geography.test.ts › lists exactly the contract's 31 LGAs… never Mitchell` | No concept-derived geometry or legend item ships. |
| 9.2-act-1 | Active coverage: full contrast and visual clarity | partial | `a11y.e2e.ts › map labels and the callout reach 4.5:1…` (council 15.8:1 on land); R2 | Labels are strong; the land itself barely differs from the canvas. |
| 9.2-act-2 | Light restrained land palette; subtly differentiated green/neutral land and parks | **fail** | `scenery.e2e.ts › Port Phillip Bay is blue…` (Royal Park footprint: 0 green pixels) | R1 + R2; the amendment sets land `#f5f4ec`, park `#cfe6c4`. |
| 9.2-act-3 | Distinct but not heavy internal LGA boundaries | pass | `docs/qa/overview-*.png` (`lgas-outline` #b8c2cb, visible under the labels) | Visual review of this branch's captures. |
| 9.2-act-4 | Continuous crisp outer perimeter, visible whenever the full metro is in view | pass | `palette.e2e.ts › the perimeter is painted in the legend's perimeter tone…` (sampled vertices within 24 levels of the legend tone, both sizes) | — |
| 9.2-act-5 | Active coverage never blurred or softened by an exterior gradient | pass | `src/map/style.test.ts › keeps the perimeter above the fade and the regional context`; land sample reads the land tone at [144.75, −37.55] (`scenery.e2e.ts` annotation) | The fade sits below `lgas-fill` by layer order; the land pixel is unblended. |
| 9.2-reg-1 | Minimal white canvas dominant; bright, spacious, calm | pass | `docs/qa/overview-*.png`; regional sample `#ffffff` on this tree | Holds trivially here because nothing regional paints (next row). |
| 9.2-reg-2 | No fully visible blurred/darkened regional map under headings, cards or search | pass | `a11y.e2e.ts › UI text on white / soft-white surfaces reaches 4.5:1` (nearest opaque surface for every UI text); `docs/qa/legend-open-*.png` | — |
| 9.2-reg-3 | Regional context dissolves smoothly into white toward edges and UI zones | partial | `scenery.e2e.ts › Port Phillip Bay is blue…` regional sample: `#ffffff`, expected ≥ 4 levels below white (10 on a build with the sources registered) | R1: the regional context is absent, so there is nothing to dissolve. The fade layer itself exists (`src/map/style.test.ts`). |
| 9.2-reg-4 | Retain a faint suggestion of land/administrative edges near the perimeter, fading progressively | **fail** | same regional sample (pure white 9 km north of the perimeter, inside Macedon Ranges) | R1. |
| 9.2-reg-5 | Soft fade: no dark vignette, fog, blur, grey overlay or hard band | pass | `docs/qa/overview-*.png`; `orchestrator/CONTRACTS.md` §5.5 technique (rasterised white image, no blur filter) | Visual review; no pixel gate can define "no hard band" without the context painting first. |
| 9.2-reg-6 | Restrained lock markers / short "Outside MVP" labels only where legible; never scattered | partial | `palette.e2e.ts › at most three, named "Outside current MVP coverage"…` (0 on this tree — allowed by "up to three"; names, count, position and contrast are gated once they ship) | Agent B's round-2 item. |
| 9.2-reg-7 | Context-layer boundaries stay geometrically correct in the data | pass | `tests/geography.test.ts › is context only: no regional polygon reaches inside the metropolitan perimeter` | — |
| 9.2-reg-8 | Active coverage crisp and legible; perimeter never faded | pass | perimeter-tone gate; land sample | — |
| 9.2-reg-9 | The fade does not erase orientation cues or obscure CBD/centre markers | partial | markers are DOM above the canvas (opening-view gate); the bay — the main orientation cue — is erased (R1) | — |
| 9.2-comp | Composition: map detail inside the canvas, interface text on clean surfaces | pass | `a11y.e2e.ts › UI text on white / soft-white surfaces reaches 4.5:1`; `docs/qa/legend-open-*.png` | — |
| 9.2-edge | The fade is a treatment, not a boundary; the edge stays crisp and exact | pass | `tests/geography.test.ts › is the union of the 31 LGAs…`; perimeter-tone gate | — |
| 9.3a | Texture only if local, cheap and obviously non-data-bearing | pass | no texture is implemented (`src/map/style.test.ts › has the contract source ids…`) | The conservative reading: nothing implies false relief. |
| 9.3b | Do not invent contours, elevation, roads, water or landmarks | pass | `public/data/SOURCES.md`; `tests/geography.test.ts › records every source layer with publisher, URLs, licence, retrieval and counts`; request gate (no third-party host) | — |
| 9.3c | Preserve actual Port Phillip Bay and Western Port geometry | **fail** | `scenery.e2e.ts › Port Phillip Bay is blue…` (median `#ffffff`, 0 blue pixels) | R1. The geometry is intact in `water.geojson` (OSM bays + Vicmap Hydro) — it is not painted. |
| 9.3d | Map controls discreet and consistent with the panels | pass | `docs/qa/overview-*.png` (white round zoom buttons, soft shadow); `a11y.e2e.ts › … at least 44×44` | — |
| 9.3e | Clear distinction between locality, LGA and perimeter lines | pass | `docs/qa/overview-*.png`; `palette.e2e.ts › the perimeter…` (teal perimeter vs `#b8c2cb` LGA edges vs `#d8dce3` locality edges); legend text explains each | Three tokens, three weights; the legend labels them in words. |
| 9.3f | No neon glows, excessive gradients, saturated fills, cartoon icons, dense HUD | pass | `docs/qa/*.png` (28 captures on this branch) | Visual review. |
| 9.4a | Central-city outline: restrained accent, extremely light fill, secondary to the perimeter | **blocked** | 8.6A-1 | No outline exists. |
| 9.4b | Leader-line callout terminating at the sourced geometry | partial | `docs/qa/overview-*.png`; `overview.e2e.ts › labels, callout and markers…` (`data-geometry-kind="point"`) | Terminates at the locality anchor point; wording is the anchor's name, not "Melbourne Central City · CBD". |
| 9.4c | One consistent point symbol for centres; a different one for future centres; a legend entry | pass | `overview.e2e.ts › future centres are hidden or visibly distinct…`; `overview.e2e.ts › the scope card states…` ("Future … planned place marker") | — |
| 9.4d | At the overview only the configured strategic centres | pass | `public/data/strategic-centres.geojson` (11 points); opening-view gate | — |
| 9.4e | Zooming into central Melbourne reveals verified precinct names/boundaries | **blocked** | 8.6C | — |
| 9.4f | CBD and centre overlays visible over the muted style; no "locked" treatment inside active coverage | partial | opening-view gate (callout + markers visible); lock-marker gate (0 locks, so the "never inside coverage" check has nothing to test yet) | Re-run after B's lock markers ship. |
| 9.5a | Legend: Metropolitan Melbourne — 31 council areas (active coverage) | pass | `overview.e2e.ts › the scope card states the coverage…` (text asserted with the data's count) | — |
| 9.5b | Legend: Regional Victoria / outside MVP — context only | pass | same gate ("Outside MVP coverage — regional context") | — |
| 9.5c | Legend: central-city entry says official vs indicative | partial | same gate (fallback branch: "locality anchor point, not a boundary") | No outline to classify; the anchor wording is honest. |
| 9.5d | Legend: Metropolitan Activity Centre — strategic place marker, not a boundary | pass | same gate | — |
| 9.5e | Legend: future centre entry only where retained, distinct | pass | same gate (asserted only when the data has `status: "future"`) | — |
| 9.5f | Legend: UGB only if the optional layer exists; never as the perimeter | pass | same gate (`not.toMatch(/Urban Growth Boundary/i)`) | — |
| 9.5g | "31 council areas" only once the data and completeness tests confirm 31 | pass | `tests/geography.test.ts › has exactly one feature per canonical name`; `src/features/scope.test.ts` (26 tests; the count follows the data) | — |

## 3. `spec.md` §10 — UI/UX requirements

| # | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 10D-1 | Map dominant; search/panel lightweight and consistent with the design system | pass | `docs/qa/overview-1280x800.png`, `overview-1024x768.png` | Visual review. |
| 10D-2 | Small clear scope card explaining the 31-LGA coverage and the regional context | pass | `overview.e2e.ts › the scope card states…`; `docs/qa/legend-open-*.png` | — |
| 10D-3 | At the default view show the central-city outline with a legible callout | partial | opening-view gate (callout visible, named); outline blocked (8.6A-1) | — |
| 10D-4 | Restrained centre markers/labels at the overview without obscuring LGA names; a way to inspect the complete list | pass | overlap gate (desktop 0 pairs); `overview.e2e.ts › choosing a key centre flies to it…` | Phone overlap R3 is marker-vs-callout, not label-vs-LGA. |
| 10D-5 | Suburb search and preview/detail panel behaviours maintained | pass | `app.e2e.ts › clicking a suburb locks it; Escape clears`, `flyto.e2e.ts` (3 tests), `a11y.e2e.ts › Escape clears…` (`overview.e2e.ts`) | — |
| 10D-6 | Optional layer control only if needed | pass | no layer control was added (`docs/qa/legend-open-*.png`) | Not needed: no planning overlays are shipped. |
| 10D-7 | Stable interactions: hover preview, click to select, double-click zoom, keyboard alternative, zoom controls, Escape | partial | `app.e2e.ts › clicking a suburb locks it; Escape clears`; `a11y.e2e.ts › zoom, search and the sheet toggle are named controls`; `overview.e2e.ts › Escape clears a selection made from the keyboard list`; `app.e2e.ts › zoom buttons zoom the map…` | Double-click zoom is not gated (MapLibre default); hover preview is covered by the click test's precondition only. |
| 10M-1 | Preserve the phone-first bottom-sheet pattern | pass | `docs/qa/overview-390x844.png`, `legend-open-390x844.png` (sheet expanded) | — |
| 10M-2 | Do not force all 31 labels onto a narrow viewport; collision-aware plus an accessible council list | pass | opening-view gate (13 labels at 390×844); `a11y.e2e.ts` council index on the phone (inside the sheet) | — |
| 10M-3 | Lock/context markers and zoom controls ≥ 44 px targets | partial | `a11y.e2e.ts › zoom buttons, sheet toggle, scope toggle, list entries and centre markers are at least 44×44` | Zoom buttons and centre markers pass; lock markers do not exist yet (the gate checks them once they ship — `palette.e2e.ts` reads their boxes). |
| 10M-4 | Panel, legend and search do not obscure the boundary or the selected feature | pass | `overview.e2e.ts › choosing a council flies…` and `search still finds a far suburb…` (labels inside the free area at 390×844); fit measured: perimeter box 12–378 × 271–563 inside the 110/120 px paddings | — |
| 10M-5 | Preserve CBD/callout and strategic context on mobile; compact targets and an accessible "Key centres" list | pass | opening-view gate on the phone (callout visible, ≥ 6 markers); `overview.e2e.ts › choosing a key centre…` | — |
| 10A-1 | WCAG 2.2 AA | partial | `a11y.e2e.ts` contrast (map labels ≥ 4.5:1 on the token surfaces; UI text ≥ 4.5:1), targets, names, focus, reduced motion | The automated subset only: no reflow, focus order, pointer-target or screen-reader pass was run. WebKit projects were not run locally. |
| 10A-2 | Not colour alone: outline, fill and legend labels together | pass | `docs/qa/legend-open-*.png` (swatches differ in shape and are labelled); perimeter-tone gate | — |
| 10A-3 | Accessible names for lock markers and layer toggles | partial | `a11y.e2e.ts › the scope card, council index and key centres expose named…`; `palette.e2e.ts › at most three, named "Outside current MVP coverage"…` (vacuous with 0 locks) | Lock markers pending (Agent B). |
| 10A-4 | Honour `prefers-reduced-motion`; the fade/transition understandable without animation | pass | `a11y.e2e.ts › the overview stays complete…`; `palette.e2e.ts › the reset, the zoom buttons and the lock markers do not animate…` (fails only on the missing reset button) | — |
| 10A-5 | Sufficient label contrast against the map surface at every state | partial | `a11y.e2e.ts › map labels and the callout reach 4.5:1…` (passes on the token surfaces); `palette.e2e.ts › council and locality labels reach 4.5:1…` against the *painted* fills (fails: no park fill to measure — R1) | Council 15.5, locality 4.7–5.6 on the painted land/water/regional tones; the park fill cannot be measured until parks paint. |

## 4. `spec.md` §14 — definition of done, every bullet

| # | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| 14-1 | Active coverage = the complete 31-LGA grouping from the documented source | pass | `tests/geography.test.ts › lists exactly the contract's 31 LGAs…`, `has exactly one feature per canonical name` | `config/city.json` is the single list. |
| 14-2 | The perimeter is a dissolve of the current official Vicmap property-aligned LGA polygons | pass | `tests/geography.test.ts › is the union of the 31 LGAs…`, `equals an independent mapshaper dissolve… within 1 %`; `metadata.json` sources | — |
| 14-3 | Mitchell and all other non-selected LGAs excluded from active coverage | pass | `tests/geography.test.ts › … never Mitchell`, `excludes the regional localities (Mitchell / Macedon Ranges / Strathbogie)`, `is context only: no regional polygon reaches inside…` | — |
| 14-4 | UGB, PPN82 levy coverage and ABS GCCSA not conflated with the perimeter | pass | `tests/geography.test.ts › no longer carries the legacy coverage knobs…`; `overview.e2e.ts › the scope card…` (no UGB entry); attribution "derived by dissolving the boundaries of the 31…" | — |
| 14-5 | No hardcoded bounding box or area cutoff can silently omit localities | pass | `tests/geography.test.ts › no longer carries the legacy coverage knobs (fixed bbox…)`, `keeps the fringe regression localities…`; `metadata.json` counts (752 candidates, 546 published, 21 slivers logged) | The query envelope derives from the LGA geometry; slivers are logged one by one. |
| 14-6 | All valid bounded localities intersecting coverage accounted for, with limitations documented | pass | `tests/geography.test.ts › carries the unchanged suburbId/name/inner and the Vicmap source identity…`; `public/data/qa-report.json` (partial localities, e.g. Little River 37.4 % inside Wyndham) | — |
| 14-7 | Geometry integrity, edge completeness, exclusion and simplification tests pass | pass | `npm test` on this branch: 44 files, 403 passed, 1 skipped (Agent D's own skip); `qa-report.json` overall `pass` | — |
| 14-8 | Overview labels prioritise the 31 councils; locality labels appear as users zoom | pass | opening-view gate; locality-band gate | — |
| 14-9 | At the first view the CBD is located by a verified outline and label/callout; derived geometry identified as such | **blocked** | 8.6A-1; the callout alone is gated (`overview.e2e.ts › labels, callout and markers…`) | — |
| 14-10 | Designated Metropolitan Activity Centres as sourced point markers without fabricated catchments | pass | `tests/context-data.test.ts › is a list of Point features…`, `places every existing centre inside the metropolitan perimeter`; opening-view gate | Cloverton omitted with the reason recorded. |
| 14-11 | Optional central-city precincts only when their planning source and designation are verified | **blocked** | 8.6C | Correctly absent. |
| 14-12 | Exploration/future-area styling clear but never mistaken for an official boundary | partial | `overview.e2e.ts › the scope card…` ("Outside MVP coverage — regional context", no UGB); regional sample white (R1); lock markers pending | The copy is right; the visual half depends on R1 and Agent B's lock markers. |
| 14-13 | Data & Methodology information accurate and traceable | partial | `overview.e2e.ts › the map attribution names the Vicmap Admin LGA boundaries…`, `app.e2e.ts › attributions mention the data sources`; `tests/geography.test.ts › records every source layer with publisher, URLs, licence, retrieval and counts`; `src/features/methodology.test.tsx` (vitest) | Traceability and wording are gated; "accurate" against each live source was verified by Agents A and D on 2026-12-28 UTC, not re-fetched for this audit. |
| 14-14 | All desktop/mobile, accessibility, browser and performance gates pass | **fail** | Chromium both projects on this branch: see `docs/QA-REPORT.md` §3 for the counts; budget gate passes (`budget.e2e.ts`) | Fails on R1, R3 and the pending B controls; Firefox and WebKit not run locally in this session (see QA report §1). |

## 5. `docs/UI-UX-LAWS.md` §2–§8

| # | Law | Status | Evidence | Note |
|---|---|---|---|---|
| L2-1 | Active 31-LGA geography crisp, legible, dominant | partial | council labels 15.5:1 (`palette.e2e.ts`); perimeter-tone gate; R2 | Legible yes; "dominant" is undermined by land ≈ canvas. |
| L2-2 | Regional context may be a teaser that dissolves into white toward edges and UI zones | partial | `scenery.e2e.ts` regional sample (white on this tree) | R1. |
| L2-3 | Restrained white-to-transparent mask; clean negative space, not a blurred map under the UI | pass | `docs/qa/overview-*.png`; `src/map/style.test.ts › keeps the perimeter above the fade…` | — |
| L2-4 | No fully visible blurred regional map beneath headings/cards | pass | `a11y.e2e.ts › UI text on white / soft-white surfaces…`; `docs/qa/legend-open-*.png` | — |
| L2-5 | Lock iconography optional, small, sparse; means only "not in this MVP" | partial | `palette.e2e.ts › at most three, named "Outside current MVP coverage"…` (0 on this tree) | Pending Agent B; the legend already says "context only". |
| L2-6 | No fabricated future-expansion polygon | pass | `overview.e2e.ts › the scope card…` (no UGB entry); no such layer in `src/map/style.ts` (`style.test.ts`) | — |
| L2-7 | The fade is presentational only; it alters no geometry, coverage, perimeter or query | pass | `tests/geography.test.ts › is the union of the 31 LGAs…`; `src/map/style.test.ts › keeps the perimeter above the fade…` | — |
| L2-8 | The perimeter stays continuous, crisp and unfaded where the surround dissolves | pass | `palette.e2e.ts › the perimeter is painted in the legend's perimeter tone…` | — |
| L3-ov-1 | Council names only as the primary layer; all 31 where legibility permits | pass | opening-view gate (27 / 13) | "Where legibility permits" — the rest are in the index. |
| L3-ov-2 | Council labels larger, semibold, strong contrast, consistent typography | pass | `palette.e2e.ts` typography and contrast (600, 13/12 px, 15.5:1 on land) | — |
| L3-ov-3 | Suppress locality labels at the overview | pass | opening-view gate | — |
| L3-ov-4 | Separately sourced CBD outline/callout and a limited set of verified centre markers as a distinct hierarchy | partial | opening-view gate (callout + markers); outline blocked | — |
| L3-ov-5 | If all 31 cannot be displayed, declutter responsively and offer a searchable/list companion; never shrink or misplace | pass | council index gates (`a11y.e2e.ts`, `overview.e2e.ts › choosing a council…`); `palette.e2e.ts` typography (no illegible shrink: 13/12 px semibold) | — |
| L3-tr | Council labels fade as locality labels become eligible; no sudden popping; reduced motion respected | partial | `overview.e2e.ts › zooming in crosses the transition band…`; `a11y.e2e.ts` reduced-motion test; `docs/qa/transition-*.png` | Popping is judged from captures. |
| L3-lo | Bounded official locality names progressively, with collision detection and a minimum size; council labels hidden/de-emphasised; "locality" wording | pass | `overview.e2e.ts › in the locality band…` and `… no two locality labels overlap`; `app.e2e.ts › attributions mention…` ("Locality") | — |
| L3-de | Only data-supported detail at deep zoom; labels decluttered | **fail** | `scenery.e2e.ts › after flying to Parkville…` | R1. |
| L3-z | Thresholds tuned from real screenshots, documented in code/config, transition states tested | pass | `src/map/zoomBands.ts`; `orchestrator/CONTRACTS.md` §5.3; transition gate; opening zooms measured 9.34 / 8.78 / 8.20 | — |
| L4-1 | The first view helps the user locate the central city | partial | callout "Melbourne central city" visible at both sizes (opening-view gate) | A point anchor, not an outline. |
| L4-2 | Prefer the Hoddle Grid Plan boundary, labelled "Hoddle Grid (CBD core)" | **blocked** | `docs/CONTEXT-SOURCES.md` §4 | — |
| L4-3 | A broader/derived extent labelled accurately, never a statutory claim | partial | anchor named as an anchor; scope card "locality anchor point, not a boundary" | No extent exists to label. |
| L4-4 | Never the whole City of Melbourne LGA as a CBD proxy | pass | `tests/context-data.test.ts › is not shipped: the point anchor…` | — |
| L4-5 | Centres as point markers; no invented catchments | pass | `tests/context-data.test.ts › is a list of Point features — never catchment polygons` | — |
| L4-6 | Candidate centres checked against the current Plan for Victoria before display | pass | `docs/CONTEXT-SOURCES.md` S5–S6 (written plan legend quoted); `tests/context-data.test.ts › names limited to the Plan for Victoria list` | Cloverton and precincts omitted rather than guessed. |
| L4-7 | CBD geometry and centre points never affect the perimeter | pass | `tests/geography.test.ts › is the union of the 31 LGAs…` (the perimeter is the LGAs alone); context files are separate sources | — |
| L5-1 | Perimeter: strongest geographic outline | pass | perimeter-tone gate; `docs/qa/overview-*.png` | — |
| L5-2 | LGA internal boundaries and council labels visible but subordinate | pass | `docs/qa/overview-*.png` | — |
| L5-3 | Locality boundaries and labels zoom-dependent | pass | opening-view gate (0 locality labels); locality-band gate (≥ 20) | — |
| L5-4 | CBD/Hoddle Grid context distinctive but restrained | partial | callout pill and leader line; outline blocked | — |
| L5-5 | Strategic-centre markers limited and collision-aware | partial | opening-view gate; overlap gate (phone fails — R3) | — |
| L5-6 | Regional context low-contrast, source-grounded, fading to white | **fail** | regional sample white (R1); `tests/geography.test.ts › is context only…` (source-grounded) | — |
| L5-7 | Water, parks and roads quiet; no basemap styling that hides the boundaries | **fail** | `scenery.e2e.ts` (no water, no parks); streets quiet in `docs/qa/locality-inner-*.png` | R1. |
| L6-1 | Preserve the architecture and map engine | pass | stack unchanged (`package.json`; MapLibre via react-map-gl in `src/map/MapCanvas.tsx`) | No architectural change this round. |
| L6-2 | Search discoverable and usable without obscuring orientation | pass | `a11y.e2e.ts › zoom, search and the sheet toggle are named controls`; `docs/qa/overview-*.png` | — |
| L6-3 | Cards on white/soft-white with subtle borders/shadows and clear hierarchy | pass | `a11y.e2e.ts › UI text on white / soft-white surfaces reaches 4.5:1`; `docs/qa/legend-open-*.png` | — |
| L6-4 | Zoom, reset/locate and layer controls with clear affordances, names and touch targets | partial | zoom buttons (`a11y.e2e.ts` names + 44 px); reset button pending (`palette.e2e.ts › is a named control…` fails) | R4. |
| L6-5 | On mobile keep CBD and key-centre context through compact labels/callouts or the Key centres list | pass | phone opening-view gate; `overview.e2e.ts › choosing a key centre…` | — |
| L6-6 | Avoid UI overlays covering the perimeter or important labels at common sizes | pass | fit measurements (perimeter inside the 380/70/32 and 110/120 paddings); free-area label checks | — |
| L7-1 | Readable contrast and sizes; not colour alone | pass | `a11y.e2e.ts` contrast tests; `palette.e2e.ts` typography; legend shapes | — |
| L7-2 | Keyboard navigation and visible focus for controls | pass | `a11y.e2e.ts › Tab reaches the zoom buttons with a visible focus indicator`, `… named, keyboard-operable controls` | — |
| L7-3 | Respect `prefers-reduced-motion`; the map stays understandable with transitions off | pass | `a11y.e2e.ts › the overview stays complete…` | — |
| L7-4 | Fades never reduce the contrast of the active outline or important markers | pass | perimeter-tone gate; markers are DOM (`palette.e2e.ts` contrast for labels) | — |
| L7-5 | Accessible text/legend descriptions for the coverage and context layers | pass | `overview.e2e.ts › the scope card states…` | — |
| L8-cap | Captures: desktop overview, narrow desktop, mobile overview, transition, inner-city locality, outer-fringe locality, legend open | pass | `docs/qa/manifest.json` (28 captures + 5 canvas-only overviews on this branch) | — |
| L8-1 | White/soft-white dominant UI surface | pass | `docs/qa/*.png`; `a11y.e2e.ts` UI contrast | — |
| L8-2 | No busy/blurred regional basemap beneath text or cards | pass | `docs/qa/legend-open-*.png` | — |
| L8-3 | Regional context dissolves naturally, no hard band or dark vignette | partial | regional sample white on this tree (R1); no band or vignette in the captures | Re-review once the context paints. |
| L8-4 | Active coverage edge sharp and exact | pass | perimeter-tone gate; geography union gate | — |
| L8-5 | Overview prioritises council labels; locality labels do not compete | pass | opening-view gate | — |
| L8-6 | CBD and strategic-centre context visible and correctly named | pass | opening-view gate; identity gate (`data-geometry-kind`, centre ids) | "Correctly named" = the anchor's own name; the outline name is blocked. |
| L8-7 | Usable on mobile and with reduced motion | partial | phone gates; reduced-motion gate; phone overlap R3 | — |

## 6. Tally (session 1, this tree)

| Section | pass | partial | fail | blocked | rows |
|---|---|---|---|---|---|
| §8 | 22 | 12 | 1 | 4 | 39 |
| §9 | 24 | 7 | 4 | 2 | 37 |
| §10 | 11 | 6 | 0 | 0 | 17 |
| §14 | 9 | 2 | 1 | 2 | 14 |
| UI-UX-LAWS §2–§8 | 34 | 12 | 3 | 1 | 50 |
| **all** | **100** | **40** | **9** | **9** | **158** |

Every `fail` row traces to R1 (§9.1a and §9.2-act-2 also to R2; §14-14 also to R3 and the pending Agent B controls); every `blocked` row traces to `docs/CONTEXT-SOURCES.md` §4–§5. Session 2 re-scores after Agents B and C merge.
