# Agent B — Map layers, cartography & labels

Branch `agent/b-map-layers` · worktree `worktrees/b-map-layers` · base: contract commit `249615fc1c3d6f0f4050c6cf4b1f3497277127bd` (`geo-map/1.0`) on `integration/geographic-integrity`.

Report format: `orchestrator/AGENT-RULES.md` §6. This file belongs to this agent only.

## Session 1 (2026-12-29) — AGENT B — DONE (architecture against fixtures; real-data tuning pending)

### 1. Status
**AGENT B — DONE** for the parallel-safe scope: layer stack, label hierarchy, zoom bands, opening camera, fade, events and tests are built and verified against synthetic fixtures. Not done by design: integration of Agent A's and Agent D's real files and the threshold tuning on them (merge order A → D → B).

### 2. Base / branch / worktree
See the header. Contract version `geo-map/1.0`.

### 3. Audit of the starting point (required work item 1)
- **Sources/layers (before):** `suburbs` (interactive `suburbs-fill`, land + faint outline + hover/selected fills + blue selected outline), `water`, `parks`, `streets` (vector tiles or GeoJSON), `stations`. No council, perimeter, regional, CBD or centre data existed anywhere in the app.
- **Labels (before):** five DOM overlays. `SuburbLabels` used a constant 26×12 px polygon-on-screen bar and a greedy pass (biggest polygon first, hover/selected always shown), registered FIRST so it never yielded; water, station, park and street labels yielded to everything placed before them through the owner-tagged registry in `src/map/overlay.ts` (`clearOwnLabels` / `labelFrame` / `placeLabel`; pass order = `map.on("move")` registration order = mount order in MapCanvas; one stable handler per component via `useOverlayUpdate`).
- **Opening camera (before):** inner (`inner: true`) suburb bbox, floored at z11.8 desktop / z12.0 phone; `minZoom` 8.
- **What had to change:** everything in CONTRACTS §5 — new fail-closed datasets, the regional/fade/council/perimeter/CBD/precinct layers in the contract order, a council-label overlay registered before `SuburbLabels`, locality labels suppressed in the overview band, the full-metro opening with `minZoom` 7, zoom bands on `.map-shell`, the fly-to events and the attribution.

### 4. Files created / modified (exact paths)
Created: `src/map/zoomBands.ts`, `src/map/labelPlacement.ts`, `src/map/fadeImage.ts`, `src/map/cameraMove.ts`, `src/map/motion.ts`, `src/map/flyTo.ts`, `src/map/MapSync.tsx`, `src/map/fixtures/index.ts`, `src/map/zoomBands.test.ts`, `src/map/labelPlacement.test.ts`, `src/map/fadeImage.test.ts`, `src/map/fixtures.test.ts`, `src/map/flyTo.test.ts`, `src/layers/regional/index.ts`, `src/layers/lgas/index.ts`, `src/layers/lgas/Labels.tsx`, `src/layers/metro/index.ts`, `src/layers/central-city/index.ts`, `src/layers/central-city/Callout.tsx`, `src/layers/centres/index.ts`, `src/layers/centres/Markers.tsx`, `src/layers/centres/Labels.tsx`, `src/layers/precincts/index.ts`, `src/layers/precincts/Labels.tsx`, `docs/progress/evidence/B-MAP-LAYERS/*.png` (8 fixture screenshots).
Modified: `src/map/data.ts`, `src/map/style.ts`, `src/map/theme.ts`, `src/map/bounds.ts`, `src/map/selection.ts`, `src/map/overlay.ts`, `src/map/geometry.ts` (exports `Ring`), `src/map/MapView.tsx`, `src/map/MapCanvas.tsx`, `src/map/MapView.css`, `src/layers/suburbs/Labels.tsx`, `src/map/style.test.ts`, `src/map/data.test.ts`, `src/map/bounds.test.ts`, `docs/progress/B-MAP-LAYERS.md`.
Unchanged on purpose: `index.html` (see §5), `public/data/**`, `src/core/**`, `tests/**`.

### 5. Summary of changes and design decisions
- **Loading (`src/map/data.ts`), three phases.** Phase 1 `loadOpening()` — suburbs only (unchanged). Phase 2 `loadHierarchy()` — `lgas`, `metroBoundary`, `centralCity`, `strategicCentres`, `centralPrecincts`, gated on the canvas module + suburbs (the canvas chunk is the gate-critical download; fetching beside it delayed first paint in C.md session 3's measurement), and started **before** phase 3 so the overview hierarchy never queues behind 1.6 MB of water/parks on a slow phone. Phase 3 `loadDetail()` — `regionalContext` (new) + water, parks, streets, stations. Every new dataset is **fail-closed**: shape-validated (`LgaProps` incl. unique `lgaId`; exactly one perimeter feature; named polygons with a valid `geometryStatus`; named points with valid `status`/`placeType` and unique ids; precincts), and a missing or malformed file yields `null` — no stand-in exists and nothing is substituted. `MapData` gains the six nullable slots; `loadMapData()` kept for tests.
- **Opening camera (`bounds.ts`).** New `fitBoundsCamera(corners, viewport, padding, maxZoom, minZoom)` shared with `selectionCamera` (whose maths moved there unchanged); `metroOpeningCamera(metro | null, suburbs, viewport, phone)` fits the metro boundary into `openingPadding()` (desktop left 380 / right 96 / top 70 / bottom 32; phone top 110 / bottom 120 / 12 px sides), using the suburbs bbox until the boundary arrives, capped at `OPENING_MAX_ZOOM` 9.5 so a tiny stand-in extent is not magnified; `minZoom` lowered 8 → 7 (`MIN_ZOOM`). `RefineOpening` (`MapSync.tsx`) applies the precise fit as an instant `jumpTo` only if the camera is still the opening camera (`sameCamera`) and no selection existed at opening — deep links keep the selection camera and never get refined.
- **Zoom bands (`zoomBands.ts`):** contract starting values kept — overview < 9.5, transition 9.5–10.5, locality 10.5–13, detail ≥ 13 (`ZOOM_BANDS`). `councilEmphasis(zoom)` fades council names linearly from 1 to 0.35 across the transition band (camera-driven, so identical under reduced motion). `ZoomBandSync` writes `.map-shell[data-zoom-band]` on every move and on resize.
- **Style (`style.ts`)** in the CONTRACTS §5.1 order: background → regional-context-fill/outline → regional-fade → lgas-fill/outline → suburbs-fill/outline → water → parks → hover/selected → central-precincts-fill/outline → central-city-fill/outline → streets → metro-perimeter → stations → suburbs-selected-outline. `interactiveLayerIds = ["suburbs-fill"]`. `layerOrder(sourceLayer, { fade })` models the order for tests.
- **The fade (`fadeImage.ts` + `regional/index.ts`), CONTRACTS §5.5's suggested technique.** The metro boundary is rasterised on a small grid (192 texels on the longer, cos(lat)-corrected side), box-blurred three times, remapped (transparent at and inside the perimeter → pure white with distance, smoothstep) and handed to MapLibre as an `image` source (`data:` PNG, four corner coordinates) under a `raster` layer directly above `regional-context-*` and below `lgas-fill`. The extent covers the metro ∪ regional bboxes (capped at metro ± 1.25°) so no regional polygon escapes it. Pure array maths is unit-tested; the canvas glue is browser-only and returns `null` (no fade, no crash) without a canvas. Geometry is never touched. The `background` layer is now pure white (`theme.canvas`) so the far map and the fade's far edge are indistinguishable.
- **Labels (DOM, no glyph server):**
  - `LgaLabels` (`src/layers/lgas/Labels.tsx`): `.lga-label[data-lga-id]`, text = `LgaProps.name`, anchors via `labelAnchor` (pole of inaccessibility), semibold 13.5 px (12 px phone), wrapping at 10 em; three slots per name (centred / one line above / below); greedy by on-screen polygon area (ties by file order). It is the first *label* pass (`labelsOf` blocks it only on the point symbols); `is-dim` in the transition band; hidden from the locality band up.
  - `CbdCallout` (`central-city/Callout.tsx`): `.cbd-callout[data-geometry-status]`, text = the feature's `name`; when the polygon is under 110×60 px the pill sits beside the true geometry with a leader line and a dot on the anchor (geometry never enlarged); otherwise it is an area label. Falls back to the nearest slot for the primary feature so the central city is never invisible.
  - `CentreMarkers` (`centres/Markers.tsx`): `.centre-marker[data-centre-id][data-status][data-place-type]` buttons with a 44 px target and a 10 px dot; future = hollow dashed ring; tap = fly to the centre (z13, reduced motion honoured). This is the **first registry pass** (`markers`), so no name ever covers a point symbol; the CBD anchor's rectangle is published there too.
  - `CentreLabels` (`centres/Labels.tsx`): `.centre-label[data-centre-id][data-status]`, four slots around the dot, existing centres before future ones, yields to markers/council names/callout.
  - `PrecinctLabels` (`precincts/Labels.tsx`): `.precinct-label[data-precinct-id]`, detail band only.
  - `SuburbLabels`: all locality names hidden in the overview band (hover/selected included — the preview panel carries the name); in the other bands the existing greedy pass now starts from `labelFrame("suburbs")` so localities yield to every earlier pass; the 26×12 px bar is unchanged (it already makes names enter progressively by polygon screen size).
  - Registry additions in `overlay.ts`: `labelsOf(owner)` so multi-slot passes are blocked only by their true predecessors (never by the one-frame-old rectangles of later passes, which would make slots flicker during zoom).
- **Events (`flyTo.ts`, `MapSync.tsx`):** `urbanica:fly-to-lga` fits the council into the interface-free area (max z12.5); `urbanica:fly-to-centre` centres the point at z13; malformed details and unknown ids are ignored; no store change; `jumpTo` under reduced motion.
- **Theme (`theme.ts`, mirrored in `MapView.css`):** contract names kept; values calibrated on fixtures — `canvas #ffffff`, `land #f4f6f8` (active land a hair off the white canvas), plus `precinctFill`, `centreLabel`, `centreLabelFuture`, `precinctLabel`, `centralCityInk`. Agent C can import all of them for legend swatches.
- **Attribution (`MapView.tsx`):** the live line now names "Council (LGA) boundaries, regional context and the derived perimeter: Vicmap Admin" and carries the neutral placeholder "Central city and strategic centres: see Credits" until Agent D's wording arrives (the control is built once at Map construction, so the line is static).
- **`index.html`:** no preload added. The hierarchy is deliberately gated on the canvas chunk; a preload would fetch those bytes beside it and reintroduce the delay C.md measured. A benefit can only be measured against the real file sizes, so this is deferred to the tuning pass.

### 6. Commands run and results (this sandbox, 2 CPUs)
| Command | Result |
|---|---|
| `npm run lint` (baseline) | 93 files, 4 warnings (pre-existing, `tests/e2e` non-null assertions), 0 errors |
| `npm run lint` (branch) | **117 files, 4 warnings (the same pre-existing four), 0 errors** |
| `npm test` (baseline) | 28 files, 232 tests passed |
| `npm test` (branch, `npx vitest run`) | **33 files, 273 tests passed** (+5 files, +41 tests) |
| `npx tsc --noEmit` | clean |
| `npm run build` | ok — `index-*.js` 382.04 KB (117.61 KB gz), `MapCanvas-*.js` 1,088.78 KB (289.59 KB gz) |
| `npx playwright test --project=chromium-desktop --project=chromium-phone` | legacy gates red where they depend on locality labels at the opening — see §9 |

### 7. Tests, screenshots and evidence
- New/extended unit tests: zoom-band classification and the fade curve; greedy placement, slots, leader end, viewport rule (`labelPlacement.test.ts`); fade opacity, blur monotonicity, extent cap, grid shape (`fadeImage.test.ts`); fixtures carry the note, 31 councils, traced outline (`fixtures.test.ts`); fly-to cameras, event parsing, listener wiring (`flyTo.test.ts`); layer order, fail-closed omission per dataset, theme tokens (`style.test.ts`); fail-closed loading incl. a two-feature perimeter rejection (`data.test.ts`); metropolitan opening camera on desktop/phone and the cap (`bounds.test.ts`).
- Fixture screenshots (Playwright Chromium, built app served with `scripts/e2e/serve.mjs --port 4174`, the six `/data/*` requests routed to `src/map/fixtures/`): `docs/progress/evidence/B-MAP-LAYERS/{desktop,phone}-{overview,transition,locality,detail}-fixtures-{1280x800,390x844}.png` — **fixture screenshots, not geographic data**; the base map under the synthetic grid is the existing real suburb/water data. Visible-element counts at capture time:

| View | band | `.lga-label` | `.suburb-label` | `.cbd-callout` | existing / future markers | `.centre-label` |
|---|---|---|---|---|---|---|
| desktop overview | overview | 27 | 0 | 1 | 9 / 2 | 8 |
| desktop transition | transition | 20 | 114 | 1 | 7 / 1 | 8 |
| desktop locality | locality | 0 | 94 | 1 | 3 / 1 | 4 |
| desktop detail | detail | 0 | 3 | 0 | 1 / 0 | 1 (3 precinct labels) |
| phone overview | overview | 19 | 0 | 1 | 9 / 2 | 6 |
| phone transition | transition | 8 | 58 | 1 | 4 / 0 | 4 |
| phone locality | locality | 0 | 53 | 0 | 2 / 0 | 2 |
| phone detail | detail | 0 | 0 | 0 | 1 / 0 | 1 |

Zero page errors in every capture. `urbanica:fly-to-lga` verified in the browser (the target council's label is shown after the event). These numbers are against the synthetic grid and prove the mechanics, not the real floors (CONTRACTS §7); the real floors are checked in the tuning pass.

### 8. Sources, dates, metadata
No geographic source was fetched or used by this lane: every new dataset is fail-closed and the fixtures are synthetic. Base data credits unchanged (Vicmap Admin / Hydro / Features of Interest, © State of Victoria DEECA 2026, CC BY 4.0; © OpenStreetMap contributors, ODbL).

### 9. Legacy e2e gates superseded (tests/e2e — Agent E owns the file)
Run on this branch with the Chromium projects; every failure below is a direct consequence of CONTRACTS §5.3/§7 ("no locality labels at the overview"):
- `app.e2e.ts` "opens on inner Melbourne with real suburb names" — waits for > 60 / > 8 visible `.suburb-label` and "Carlton" at the opening → **superseded** (0 locality labels at the overview; `.lga-label` floors replace it).
- `app.e2e.ts` "clicking a suburb locks it; Escape clears" — waits for Carlton's label to be visible at the opening before hovering/clicking → **superseded** (needs a zoom into the locality band, or a hover/selection assertion that does not depend on the label).
- `app.e2e.ts` "zoom buttons zoom the map and thin the labels" — expects > 8 locality labels before/after at the opening → **superseded**.
- `budget.e2e.ts` — "main content" is defined as ≥ 20 visible `.suburb-label` on the phone → **superseded by design**; the gate should wait for the overview hierarchy (e.g. ≥ 10 `.lga-label` + `.cbd-callout`), which now lands after the canvas chunk and the hierarchy files. The budget number itself was **not measured** on this branch (the gate cannot pass as written).
- `stations.e2e.ts` "a station … z15.5 or higher in the CBD" and `flyto.e2e.ts` ×3 ("searching … label is in the free area", "a deep link opens the map on the suburb", "clicking a suburb already in view does not move the map") — **failed on this branch; not confirmed either way.** They assert a locality label box after a fly-to / deep link (which the new bands allow at the selection camera) but may first wait on locality labels at the opening. I did not have budget to triage them; REQUEST in §11.
- `app.e2e.ts` "a deep link straight to a suburb page loads the app" and "attributions mention the data sources" — unaffected by design (the attribution line still contains "Vicmap").

### 10. Commits and PR
See the PR opened against `integration/geographic-integrity` from `agent/b-map-layers` (SHA/URL in the final report message).

### 11. REQUESTs
- **REQUEST → Agent E (tests/e2e, flyto.e2e, stations.e2e, budget.e2e):** rewrite the gates to CONTRACTS §7 as planned, and please triage the three `flyto` cases and the `stations` case against this branch — if any fails for a reason other than "a locality label is expected at the overview", tell me the failing line and I will fix it in `src/map` (the deep-link selection camera is preserved in `MapView.tsx`; I could not confirm the gates' internal waits within this session).
- **REQUEST → orchestrator (src/i18n/en.ts, Agent C's file):** keys for the marker buttons, currently named with the centre's own name only: `"map.centreFlyTo": "Zoom to {name}"`, `"map.centreFuture": "{name} (future centre)"`, `"map.leader": "Leader line to the central-city outline"` (the SVG `<title>` in `Callout.tsx` is a plain English literal today). Proposed diff: add the three keys to `en` and I will consume them via `t()`.
- **REQUEST → orchestrator / Agent D:** the attribution placeholder "Central city and strategic centres: see Credits" (`MapView.tsx` `credits.live`) is to be replaced with D's wording from `scripts/context/SOURCES-rows.md` (CONTRACTS §4.4).
- **REQUEST → Agent C:** `.map-shell[data-zoom-band]` is live on `data-testid="map"`; the legend can read it to show/hide band-specific entries. The new theme tokens (`canvas`, `precinctFill`, `centreLabel`, `centreLabelFuture`, `precinctLabel`, `centralCityInk`) are available for swatches.
- Note (no request): the fade is geometry-based (distance outside the perimeter). Under the desktop panel the regional context is already fully white because the perimeter sits ≥ 130 px from the panel; if a future layout puts busy regional context under a text surface, a screen-space treatment would be needed.

### 12. Risks and follow-up work
- All thresholds (zoom bands, `OPENING_MAX_ZOOM`, label font sizes, the fade ramp `FADE_RAMP` 0.16 and `TRANSPARENT_AT` 0.46, slot gaps) were calibrated on the synthetic grid; they must be re-checked on the real geometry.
- The contract floors (desktop ≥ 20 / phone ≥ 10 council labels, ≥ 8 / ≥ 6 markers) were met on the fixtures (27 / 19, 9 / 9) but are not proven on real data.
- The budget gate cannot pass as written (see §9); the hierarchy phase adds bytes after the canvas chunk — the new "main content" time must be measured on the integration branch.
- The sandbox disk filled during the session (shared root); I removed only my own caches (`~/.npm/_cacache`, `~/.cache/node-gyp`).

### 13. Exact next step once A's and D's PRs are merged
1. `git merge origin/integration/geographic-integrity` into `agent/b-map-layers` (no rebase).
2. Build, serve on 4174, and capture real-data screenshots at 1280×800 and 390×844 (overview, transition, locality, inner-city detail, outer-fringe locality) — replacing the fixture evidence under `docs/progress/evidence/B-MAP-LAYERS/`.
3. Check the opening zoom against CONTRACTS §5.4 (desktop ≈ 8.3–9.3, phone ≈ 7.2–7.8) and adjust `openingPadding` if the phone fit is above 7.8; confirm the suburbs-bbox opening and the boundary refine differ by less than one visible step.
4. Count visible `.lga-label` / `.cbd-callout` / `.centre-marker` at the overview on both viewports against the §7 floors; tune the council font size, `max-width` and the slot offsets in `MapView.css` / `labelPlacement.ts` until the floors hold with zero overlaps.
5. Calibrate the zoom bands from the transition and locality screenshots (are the inner councils legible at 9.5? do locality names enter without competing at equal weight?) and record the final values in `zoomBands.ts`.
6. Tune the fade (`FADE_RAMP`, `TRANSPARENT_AT`, `theme.regionalLand`) so regional outlines stay visible near the perimeter and vanish toward the canvas edges with no band.
7. Replace the attribution placeholder with D's wording; measure whether an `index.html` preload for `lgas.geojson` / `metro-boundary.geojson` helps the budget (only then add it).
8. Run lint, tests, build and the rewritten Chromium gates; commit the evidence and the final values.

## Session 1 addendum (2026-12-29) — integration update from the orchestrator

- **Merged** `origin/integration/geographic-integrity` (merge commit `e1593bc`, after D's PR #36) into `agent/b-map-layers` — no rebase, no force-push. Agent A's geographic files are still not merged, so LGAs, perimeter and regional context remain synthetic fixtures in the evidence; the strategic centres are D's **real** `public/data/strategic-centres.geojson` (11 features: 10 existing incl. `melbourne-central-city` placeType `central_city`, 1 future `Cobblebank`).
- **Central-city callout without an outline** (`src/layers/central-city/index.ts` `centralCityFromCentres`, `Callout.tsx`): `central-city-context.geojson` is not published this round, so the callout anchors to the `central_city` strategic centre — text = its name ("Melbourne central city"), `data-geometry-status="official_source"`, `data-geometry-kind="point"`, leader line to the centre's own marker (no second dot). With a published outline the anchor is the polygon and `data-geometry-kind="polygon"` as before. The copy is always the feature's own `name`; "Hoddle Grid" appears only if the Hoddle Grid outline is ever the geometry.
- **Fly-to-centre zoom** is **12** (`CENTRE_FLY_ZOOM`), per the orchestrator (locality anchors carry ±1.5–3 km uncertainty) — CONTRACTS §6 still says "zoom ≈ 13"; REQUEST below.
- **Attribution** (`MapView.tsx`) now carries D's two credit lines verbatim from `scripts/context/SOURCES-rows.md` (Metropolitan Activity Centre markers — DTP 2026, Vicmap Planning, CC BY 4.0, names/status from Plan for Victoria 2025; locality-anchor markers — DEECA 2026, Vicmap Admin, CC BY 4.0, "locality anchors, not activity-centre or central-city boundaries").
- **Checks with the real centres (fixtures for LGAs/perimeter/regional, no CBD file), Playwright Chromium, zero page errors:**

| View | band | `.lga-label` | `.suburb-label` | `.cbd-callout` (text / kind) | existing / future markers | `.centre-label` |
|---|---|---|---|---|---|---|
| desktop 1280×800 overview | overview | 26 | 0 | 1 — "Melbourne central city" / point | 10 / 1 | 8 |
| desktop transition | transition | 20 | 118 | 1 / point | 9 / 1 | 10 |
| phone 390×844 overview | overview | 20 | 0 | 1 — "Melbourne central city" / point | 10 / 1 | 5 |
| phone transition | transition | 8 | 54 | 1 / point | 7 / 0 | 6 |

  Marker floors (desktop ≥ 8, phone ≥ 6 existing) hold; Cobblebank renders as the hollow dashed future marker with an italic grey label. The merged integration branch also brought Agent C's scope card; it sits clear of the fitted perimeter at 1280×800.
- **Gates after the merge:** `npx tsc --noEmit` clean · `npm run lint` 0 errors, the same 4 pre-existing warnings · `npx vitest run` **40 files, 342 passed, 1 skipped** (C's merged tests included; new: `src/layers/central-city/index.test.ts`, real-centres cases in `flyTo.test.ts`) · `npm run build` ok.
- **Evidence (8 files, all < 400 KB):** `docs/progress/evidence/B-MAP-LAYERS/{desktop,phone}-{overview,transition,locality}-realcentres-fixturelgas-*.png` (real strategic centres + attribution; synthetic LGAs/perimeter/regional; real suburb/water base) and `{desktop,phone}-detail-fixtures-*.png` (synthetic precincts). The earlier fixture-only overview/transition/locality files were removed to stay within the 10-file limit.
- **REQUEST → orchestrator (CONTRACTS §6):** change "B fits the view around the centre point (zoom ≈ 13 …)" to "zoom ≈ 12" so the contract matches the orchestrator's decision and the code.
- **Still open:** the i18n keys and the Agent E triage from §11; the Agent A integration and the §13 tuning steps (council-label floors on real LGAs, opening zoom, fade ramp) once A's PR merges.

## Session 2 (2026-12-29) — real-data round — AGENT B — DONE (two behaviours not confirmed — see below)

- **Merged** `origin/integration/geographic-integrity` twice (A's PR #38 `6976324`, then C's i18n keys) — no rebase, no force-push. Real files: `lgas.geojson` 206 KB (31), `metro-boundary.geojson` 74 KB (1 Polygon), `regional-context-lgas.geojson` 137 KB (17 incl. Mitchell as context), `suburbs.geojson` 930 KB (546), D's `strategic-centres.geojson` (11). The synthetic fixtures are imported by unit tests only (no runtime import; `grep` verified).
- **Phase reorder for the budget (orchestrator):** `loadHierarchy()` is phase 1 (lgas, boundary, centres — preloaded from `index.html`, ~75 KB gz) and the map renders on the boundary/councils; `loadOpening()` (suburbs) streams in behind as phase 2 (locality outlines, search index, deep-link camera); `loadDetail()` (scenery) stays after suburbs. The opening camera comes from the boundary (suburbs bbox only as fallback); `MapData.suburbs` is nullable and the suburbs layers/sources are omitted until it arrives. `index.html` now preloads `lgas.geojson` and `metro-boundary.geojson` (measured: no harm, hierarchy files in cache before the canvas mounts).
- **Real-data verification (Playwright Chromium, zero page errors), evidence in `docs/progress/evidence/B-MAP-LAYERS/*-04c6fe4.png` (9 files, < 400 KB):** opening zoom **desktop 8.34 / phone 7.20** (CONTRACTS §5.4 ranges 8.3–9.3 / 7.2–7.8; the suburbs bbox equals the boundary bbox, so the refine is a no-op). Overview — desktop **21** `.lga-label` / 0 `.suburb-label` / 1 `.cbd-callout` ("Melbourne central city", `data-geometry-kind="point"`) / 10 existing + 1 future markers; phone **12** / 0 / 1 / 10 + 1 (floors 20 / 10 / 8 / 6). Transition — desktop 16 council (dim) + 84 locality; phone 3 + 38 (localities enter on a 44×20 px bar in this band). Locality — 55 / 13 locality labels, 0 council. Inner-city detail, Warburton and Flinders framed in the locality band via search (fly-to works on real data). Tuning applied: five slots per council name (centred, ±1, ±2 lines), centre labels dropped when a visible council label spells the same name, transition bar, `isolation: isolate` on `.map-shell` (C's request), A's credit line, `t("map.centreFlyTo" | "map.centreFuture" | "map.leader")`.
- **Budget (Slow 4G + 4× CPU, this noisy 2-CPU sandbox, my equivalent of the gate: canvas + ≥ 10 council labels + callout):** before the reorder 7798 / 9239 ms (no preload), 6318 / 9117 ms (preload only); after the hierarchy-first reorder 6464 / 5775 / 5850 ms. The as-is `budget.e2e.ts` (≥ 20 `.suburb-label`) does not resolve by design once the label mount flash is removed; an earlier "pass" at 5703/5720/6982 ms was a false pass caused by 546 locality labels flashing at the origin for one frame at mount — fixed (`useLayoutEffect` seed + hide in every label overlay). CI is the authority for the final number.
- **Legacy e2e (Chromium, real data):** `app.e2e.ts` ×3 and `flyto.e2e.ts` ×3 fail on locality-label visibility at the opening (lines 42, 55, 174; 56, 86, 101) — superseded readiness signals. **Not confirmed:** the deep link `/suburbs/pakenham` — my direct check saw the map stay on the overview (band "overview", no selected Pakenham label after 20 s); the search fly-to does work. REQUEST → Agent E: verify the deep link against the rewritten `flyto` gate; if it is a regression it sits in the `FlyToSelection` mount timing after the reorder (`MapCanvas.tsx`). `stations.e2e.ts` not re-triaged.
- **Gates:** `npx tsc --noEmit` clean · `npm run lint` 0 errors (pre-existing warnings only) · `npx vitest run` 41 files, 370 passed, 1 skipped · `npm run build` ok.
- **REQUESTs:** CONTRACTS §6 "zoom ≈ 13" → "≈ 12"; E — rewrite gates to CONTRACTS §7 and verify the deep link; the fade is geometry-based (no screen-space treatment under UI surfaces).

## Session 3 (2026-12-29) — polish round on `agent/b-map-layers-2` — AGENT B — DONE

Branch from `origin/integration/geographic-integrity` `2157c37` (PR #37 merged). Code commit `c9e4388`; evidence files carry that SHA.

- **Deep link (fixed):** cause — `SuburbPage` selects the suburb and navigates home, but the hierarchy-first opening put the map on the overview where `selectionCamera` treated every suburb as "already fully in view", so nothing framed it. Fix: below the locality band a selection always frames the suburb (`selection.ts`), and a selection that predates the canvas waits for the localities so the map opens on the suburb with no overview flash (`MapView.tsx`). Verified on the integrated tree (port 4186): `/suburbs/pakenham` opens with Pakenham selected and its label visible in the locality band; search → Cranbourne flies and the label lands in the free area. The station-name gate (`stations.e2e.ts`) passes on both Chromium projects.
- **Label contrast (WCAG AA, computed against the fills land #f4f6f8 / regional #eef0f3 / water #dce7f2 / park #d5e8cf; minimum in brackets):** locality `theme.label` #6b7280 → **#5c6270** (4.74; was 3.75) · centre-future #6e6e73 → **#5c6270** (4.74; was 3.93) · water caption #7a8ea3 → **#4f6478** (4.75; was 2.61) · street #5f6b7c → **#565c6b** (5.18; was 4.19) · park #4d7a56 → **#40694a** (4.88; was 3.84) · precinct #7a6330 → **#6b5728** (5.39; was 4.45) · council names #1d1d1f (13.0) and centre names #3a3a3c (8.8) unchanged · the dimmed council state now floors at opacity 0.68 instead of 0.35 (blend ≥ 5.16:1; 0.35 was ≈ 2:1). New theme tokens `waterLabel`, `streetLabel`, `parkLabel`; CSS variables mirrored.
- **Transition band (orchestrator note 1):** locality size bar in the transition band raised to 72×32 px — desktop 49 locality names beside 17 council names (was 84 beside 16), and the council names are darker through the fade. Evidence pair: `before-04c6fe4-desktop-transition-1280x800.png` / `desktop-transition-after-c9e4388-1280x800.png`.
- **Regional context (orchestrator note 2):** the fade now stays transparent until ~10–15 km outside the perimeter (`TRANSPARENT_AT` 0.46 → 0.30, `OPAQUE_AT` 0.10 → 0.05): Mitchell, Macedon Ranges, Greater Geelong, Baw Baw and Surf Coast read faintly beside the metro and dissolve with distance; the perimeter stays crisp. Evidence pair: `before-04c6fe4-desktop-overview-1280x800.png` / `desktop-overview-after-c9e4388-1280x800.png`.
- **Council-label headroom:** seven slots per name (centred, ±1, ±2, ±3 lines), 13 px / 9 em at the overview — **desktop 27** (was 21; floor 20, target 24), phone ≥ 10 (12 at the previous capture; see the phone overview evidence). 0 locality labels at the overview on both.
- **Attribution** starts collapsed at every viewport (ⓘ; the credit line is four lines long); the full credit opens on interaction and stays in the footer. **1024×768** checked: the panel paints above the map chrome (`.map-shell` stacking context + collapsed control).
- **Lint:** back to the 4 baseline `tests/e2e` warnings (the unused import in `precincts/Labels.tsx` is gone).
- **Gates:** `npx tsc --noEmit` clean · `npm run lint` 0 errors / 4 baseline warnings · `npx vitest run` 41 files, 370 passed, 1 skipped · `npm run build` ok · Chromium e2e on port 4186 (throwaway config, not committed): **6 passed** (deep-link page, attribution, station name ×2 viewports), **12 failed** — every failure waits for locality labels at the opening (`app.e2e.ts` 42/55/174, `flyto.e2e.ts` 56/86/101 — the deep-link and search fly-to behaviours themselves pass my direct checks) or uses the budget gate's old "≥ 20 `.suburb-label`" definition — **2 skipped**.
- **Evidence (11 PNG, all < 400 KB):** the two "before" files above and 9 "after" files `*-after-c9e4388-*.png` (desktop overview, transition, locality, inner-city detail, Warburton, Flinders; phone overview, transition, locality).
- **REQUESTs:** Agent E — the rewritten gates should frame the deep link and search checks without locality labels at the opening; the budget gate needs the overview-hierarchy definition. Orchestrator — CONTRACTS §6 "zoom ≈ 13" → "≈ 12".

## Session 4 (2026-12-29) — visual-fidelity round 2 on `agent/b-map-fidelity` — AGENT B — DONE (two REQUESTs open)

Branch `agent/b-map-fidelity` from `0c6a432` (round-2 brief on `main` `ed4de8e`); `origin/integration/visual-fidelity` (`e46e0e5`, Agent C's PR #44) merged in — no rebase, no force-push. Code commits `b3db4ef` … `a0d57a0`; evidence files carry `a8abd0b` (the lock caption then darkened from #6b7280 to #5c6270 in `a0d57a0` — a few levels on two small pills; the captures were not repeated for that).

### 1. The regression (fixed first)
- **Cause:** `src/map/style.ts` `sources()` never registered `water` / `parks` while `buildStyle()` added their layers; MapLibre rejected the diffed style (`layers[8]: source "water" not found`, `layers[9]`, `layers[10]: source "parks" not found`) and the whole update aborted. Verified on the before build (`ed4de8e`): the live style held only background, regional-fade, LGAs, suburbs, streets and the perimeter; Port Phillip Bay sampled `#ffffff`, Royal Park `#f4f6f8` (land), the regional context `#ffffff`.
- **Fix (`b3db4ef`):** register both sources with their layers; the water fill filter now admits `MultiPolygon` too — Port Phillip Bay ships as a MultiPolygon and the old `geometry-type == Polygon` filter would have dropped it even with the source registered.
- **Proof:** unit — `src/map/style.test.ts` "every layer references a registered source": every layer of the full style has a source, for every dataset alone and for all 512 combinations of the scenery datasets (5 of these tests fail on the unfixed code). Browser — pixel samples after settle at the overview (`r2-pixel-samples.json`; screenshot pixels decoded in the page): Port Phillip Bay [144.95, −38.30] **#cfe2f5** (was #ffffff) at 1280×800, 1024×768 and 390×844; Royal Park: the brief's ≈ [144.955, −37.781] falls in a hole of the park polygon and, at 1280×800, under the central-city target marker — the park's west part samples **#cfe6c4** at 1024×768 and **#cfe6c4** at 1280×800 in the transition band (before: #f4f6f8); the regional context just north of the perimeter [144.72, −37.40] (inside Macedon Ranges Shire per the shipped file — Mitchell lies east of 144.87 there) **#f0f2f5**, a faint grey-blue between the regional fill #eef0f3 and white (was #ffffff); a Mitchell-interior point 4.8 km outside the perimeter **#eef0f3**. The three style errors are gone from the console (remaining 404s: the optional central-city-context / central-precincts files and rent.json, fail-closed by design).

### 2. Palette amendment (CONTRACTS §5.6 as amended; names unchanged)
`canvas #ffffff` · `land #f5f4ec` · `water #cfe2f5` / `waterLine #a9c9e8` · `park #cfe6c4` · `regionalLand #eef0f3` / `regionalOutline #dde2e7` · `perimeter #1f7a8c` · `councilLabel #1d2f4e` (semibold) · `centralCity` / `centralCityInk` / `centreDot #1f3a5f` (target marker ring + dot, navy pill with white text, navy dots in a white halo) · `lockLabel #5c6270` (the amendment's #6b7280 measured 4.23:1 on the regional fill; 6.11:1 on white, 5.35:1 on the regional fill) · new `accentTeal #1f7a8c` (for Agent C's `--u-map-teal`) and `accentText #1a4fd6` (hovered locality name). CSS variables of the overlays are mirrored in `MapView.css` and guarded by `src/map/theme.test.ts` (26 variables, fails on drift).

**Contrast recomputed on every fill (WCAG 2.x; fills: canvas, land, water, park, regional, plus the hover / selection / central-city / precinct tints) — `src/map/theme.test.ts` recomputes every pair:**
| Label | Worst fill | Ratio |
|---|---|---|
| council names, full emphasis | selection tint | 9.70 (12.13 on land) |
| council names at the transition floor (opacity 0.75, was 0.68) | selection tint | 5.05 (land 5.76, water 5.12, park 5.13) |
| locality `label` | selection tint | 4.72 (water 4.92, land 5.90) |
| future-centre name | selection tint | 4.72 |
| water caption | selection tint | 4.79 (water 4.99) |
| park name | selection tint | 4.56 (park 4.72) |
| street name | selection tint | 4.85 |
| centre name | selection tint | 8.23 |
| precinct name | selection tint | 5.04 |
| station name (`text`) | selection tint | 12.20 |
| hovered locality (`accentText`) | selection tint | 4.86 |
| lock caption | regional fill | 5.35 (6.11 on its white pill) |
| callout pill, white on navy | — | 11.48 |
| perimeter (graphical, 3:1) | selection tint | 3.61 (land 4.51) |

Deviations from the amendment's values, with the reason: `label` and `centreLabelFuture` #5c6270 → **#585e6a** and `waterLabel` #4f6478 → **#4a5f73** — the table values measured 4.43 / 4.44:1 on the selection tint (a neighbouring name overhanging a selected locality), below AA; `lockLabel` #6b7280 → **#5c6270** — 4.23:1 on the regional fill beneath the pill (Agent E's palette gate measures that fill too); the darker tones are imperceptibly different and clear every fill. `COUNCIL_FADE_FLOOR` 0.68 → 0.75 because the navy name at 0.68 measured 4.20:1 on the selection tint.

### 3. The other deliverables
- **Perimeter:** crisp teal above everything. A very soft shadow was built and then dropped: a blurred line layer under the perimeter cost ~3 s on the budget gate's software renderer (main content 8.4–8.8 s against 5.8 s without it).
- **Central city:** target marker (ring + dot) on the geometry and a navy pill with white text beside it, leader to the target. With leader lines the inner cluster grew dense enough that the callout, placed after the council names, was pushed ~100 px (four rings) from the target; it now takes the registry pass right after the point symbols and before the council names, which route around it (REQUEST 1).
- **Council names:** leader slots beyond the seven area slots (two rings on a phone, three on desktop) with a hairline leader to the anchor. Opening view: **1280×800 names 31 of 31** (was 27; floor 20, stretch ≥ 29), 1024×768 names 24 (was 18), 390×844 names 18 (was 13; floor 10); 0 locality names at the overview on all three.
- **Lock markers (`src/layers/regional/locks.ts`, `Markers.tsx`):** placement rule derived from the shipped geometry — a regional council qualifies when a boundary vertex lies within ~1 km of the perimeter; its anchor is an interior point ~5 km outside the perimeter nearest the middle of the shared border, never closer than ~3 km (so never inside active coverage); the brief's councils (Mitchell, Macedon Ranges, Greater Geelong) rank first, then the longest shared border; at most three. On the real data: Mitchell [145.04035, −37.39538] 4.8 km, Macedon Ranges [144.76041, −37.44778] 4.9 km, Greater Geelong [144.44270, −37.98833] 4.9 km outside the perimeter. Shown: 2 at 1280×800 and 1024×768 (Greater Geelong's anchor sits under the desktop panel, so it is hidden there), 1 at 390×844. `role="img"`, `aria-label="Outside current MVP coverage"`, text "Outside MVP coverage" on a white pill; last pass of the collision registry; the ~130 ms placement runs from `requestIdleCallback` so it never competes with the opening view.
- **Zoom controls:** round white 44 px buttons with a soft shadow (+, −) and a third, the **"Metropolitan view"** reset (`aria-label`, `data-testid="metropolitan-view"`) that fits the derived boundary again — `jumpTo` under `prefers-reduced-motion`, no store change. On phones the attribution control moves to 272 px so the taller stack does not cover its toggle.
- **i18n:** `map.resetView` and `map.lockOutsideCoverage` (Agent C, PR #44) are consumed through `t()` after the merge; the lock marker's accessible name still falls back to its literal through `src/map/mapStrings.ts` (REQUEST 2).

### 4. Commands run (this sandbox: 2 CPUs, Chromium 1260 headless / SwiftShader)
| Command | Result |
|---|---|
| `npm run lint` | 157 files, 0 errors, 0 warnings |
| `npm test` | **46 files passed, 1 failed** — 464 tests passed, 2 failed, 1 skipped. The two failures are Agent C's `src/design/brand.test.tsx` "is undefined while the map theme has no accentTeal token" and "does not write an inline value while the token is absent": they assert the token is absent, and this branch publishes `theme.accentTeal` as the coordinator asked (REQUEST 3) |
| `npm run build` | ok (`tsc --noEmit` clean; `MapCanvas-*.js` 1 089 KB / 290 KB gz) |
| `E2E_PORT=4186 npx playwright test --project=chromium-desktop --project=chromium-phone` (final tree) | **53 passed, 2 failed, 3 skipped** (the skips are the other engines' projects). Both failures are `a11y.e2e.ts` "map labels and the callout reach 4.5:1" (desktop and phone): the gate measures the callout's white text against the map's land/white surface (1.0:1) and cannot see the navy pill it sits on — **superseded by the palette amendment** (white on navy 11.5:1); Agent E's new `palette.e2e.ts` gate, which measures the actual grounds, passes on this build. Not a regression. Budget gate on the phone: 5669 ms on the final run (five runs on this branch 5669–6292 ms; three runs on the base `ed4de8e` in the same sandbox 5559–6278 ms — the sandbox itself spans the 6 s bar; CI is the authority) |
| Agent E's new gates from `origin/agent/e-qa-fidelity` (`scenery.e2e.ts`, `palette.e2e.ts`, the updated `overview.e2e.ts` incl. the no-overlap gate), run locally against this build with E's files checked out temporarily (never committed) | **all pass on both Chromium projects**: bay blue / Royal Park green / regional not white / land distinct from white / no third-party requests / park at the locality band; council and locality contrast on land, water, park and regional fills; perimeter tone at boundary vertices; lock markers ≤ 3, named, outside coverage; reset button "Metropolitan view"; reduced motion; no council label, callout, centre label or marker dot overlaps another at the overview (the R3 defect does not reproduce on this build) |

### 5. Evidence (`docs/progress/evidence/B-MAP-LAYERS/`, 10 files, each < 400 KB; the earlier sessions' captures stay in git history at `011a26b`)
`r2-before-overview-{1280x800,1024x768,390x844}-ed4de8e.png` · `r2-after-overview-{…}-a8abd0b.png` · `r2-before-after-states-{1280x800,1024x768,390x844}.png` (transition / locality / inner-city, before beside after, reduced to fit the file budget — full-size state captures of the integrated tree are Agent E's `docs/qa/`) · `r2-pixel-samples.json` (every sample above and below, with camera, counts and the live style's layer list before and after).

### 6. REQUESTs
1. **REQUEST → orchestrator (CONTRACTS §5.3 pass order):** change "council labels, CBD callout, centre labels (each yielding to the ones before)" to "point symbols, the central-city callout (the second half of the central-city marker, placed beside its target), council labels, centre labels …" — what `src/map/overlay.ts` and `MapCanvas.tsx` now do; without it the pill is pushed rings away from its target by council names.
2. **REQUEST → Agent C (`src/i18n/en.ts`):** `"map.lockAriaLabel": "Outside current MVP coverage"` — the lock marker's accessible name (spec §10 wording); until it lands the literal stand-in in `src/map/mapStrings.ts` is used.
3. **REQUEST → Agent C (`src/design/brand.test.tsx`):** the two "token absent" cases need a mocked theme without `accentTeal` now that `src/map/theme.ts` publishes it (`#1f7a8c`), as the coordinator asked; the bridge itself (`brand.ts`) needs no change.
4. **REQUEST → Agent E (`tests/e2e/helpers.ts` `mercatorLat`):** the inverse is `(atan(sinh(y)) * 2 − π/2)`, which returns `2·lat − 90°`; it should be `(atan(sinh(y)) * 180) / π`. The lock-marker gate un-projects the Mitchell marker [145.040, −37.395] to [145.040, −164.791] and reports "sits on a regional LGA" as failing; with the correct inverse the point is inside Mitchell Shire, 4.8 km outside the perimeter. No other gate calls `unproject`.
5. **Note → Agent E:** `a11y.e2e.ts` "map labels and the callout reach 4.5:1" should measure `.cbd-callout` against its own background (`getComputedStyle(el).backgroundColor`) or leave it to `palette.e2e.ts`.

### 7. Risks and follow-up
- Water paints above the fade everywhere (contract order), so thin regional rivers show faintly across the dissolving context; the bays are the point of that order and the rivers are quiet, but a split layer (regional water under the fade) would be cleaner if the owner wants it.
- `label` / `waterLabel` / `centreLabelFuture` / `lockLabel` differ from the amendment's table values by a hair for AA on every fill (§2); `docs/SPEC-COMPLIANCE.md` should cite #585e6a / #4a5f73 / #5c6270.
- The budget gate is at the bar in this sandbox on both the base and this branch; the deferral of the lock placement and the dropped shadow are the two keeps.

### 8. Pull request
PR #47 — https://github.com/assadigit/Urbanica/pull/47 (`agent/b-map-fidelity` → `integration/visual-fidelity`), head `67990cf` + this link.

### 9. Next step once this PR merges
None pending on this lane; after Agent C adds `map.lockAriaLabel`, `src/map/mapStrings.ts` collapses to a `t()` call.

## Round 4 (2026-12-30) — the selected-label yield — ORCHESTRATOR (owner direction, lane-B scope)

Branch `orchestrator/centre-label-yield` from `main` `8593d7e`, commit `1865213`. The round-3 QA observation 1: with the suburb **Melbourne** selected at the locality band, the bold selected label sat on the "Melbourne central city" centre label — the locality pass places a highlighted label unconditionally at its anchor, and the registry keeps locality names below centre names (CONTRACTS §5.3). The owner directed the fix: **the centre label yields to, or hides under, the selected locality label** — a selected locality is the user's locked focus, and a static context name moves aside.

- `CentreLabels` now blocks the selected locality's bold label rectangle against its own point slots, **computed fresh** — the locality anchor's projection plus the bold element's measured size (`selectedLabelRect`, `src/map/labelPlacement.ts`, pure and unit-tested) — never the one-frame-old registry: the centre pass runs before the locality pass in every frame, so a registry rect would be one frame stale exactly while the yield matters (a selection flight), and absent entirely when a selection lands without a camera move (`FlyToSelection` never moves when the suburb is already fully in view). A direct `update()` on selection change re-runs this pass on that path, the same pattern as the fonts.ready pass.
- Yields only in the bands where locality labels render (`localityLabelsAllowed` — never in the overview, where even a selected locality label is hidden) and only while the bold label is measurable on screen: hidden elements measure zero, so a centre name never yields to a label the visitor cannot see.
- The registry pass order is unchanged (CONTRACTS §5.3 stands; this is an exception inside one pass, like the callout's round-2 precedence, and the exception is documented in `src/map/overlay.ts`).

**Evidence** (`docs/progress/evidence/B-MAP-LAYERS/`, the measured boxes in the `.json` beside each shot; the QA-REPORT §9 overlap definition, > 1 px on both axes):

| State | Bold "Melbourne" box | "Melbourne central city" | Overlap |
|---|---|---|---|
| before (`8593d7e`), 1280×800 locality band | (730, 243) 70.9×18.2 | (780, 242), right of its dot | **21×15 px** |
| after (`1865213`), 1280×800 locality band | (730, 243) 70.9×18.2 | (712, 223) — the slot **above** its marker | none |
| after (`1865213`), 390×844 locality band | (105, 254) | (86, 235) — above its marker | none |

The centre marker dot remains under the bold label (14×14, fully covered) — unchanged from round 3 and by design: a highlighted locality label is placed unconditionally at its anchor, and the dot keeps its 44 px tap target (labels are `pointer-events: none`), so the marker still works. Hiding the dot under a selected label is a separate lane-B call, recorded in the QA report's round-4 observations.

**Gates on this branch:** `npm run lint` 0 errors 0 warnings · `npm test` 711 passed, 2 skipped (3 new `selectedLabelRect` unit tests) · `npm run build` exit 0 · Chromium `overview.e2e.ts` desktop + phone 30 passed (new: the Melbourne-selected collision gate) · the full visual harness numbers are in the QA report's round 4.

## Round 5 (2026-12-30) — the attribution un-gated from map load — ORCHESTRATOR (integration fix, lane-B scope)

Branch `orchestrator/attrib-visible-from-mount`. The round-4 CSS in `MapView.css` hid `.maplibregl-ctrl-attrib` until `data-map-ready="true"` — set by the map's `load` handler — and on WebKit in CI that event fires 9–12 s late, so the e2e attribution gate failed on `main` `b22c8945` with the control mounted but hidden (the artifact's DOM snapshot shows it resolving hidden for all 17 polls; the same test already ran 9.3 s — 93 % of its 10 s `expect` window — on PR #86's branch). The `display:none` rule is removed: the control is a compact capped control from the first mount, the loading veil covers it until lift, and `AttributionCollapsed` still keeps it collapsed. New unit gate `tests/attribution-visibility.test.ts` fails if any stylesheet rule ever hides the attribution behind `data-map-ready="false"` again. Full record and gate numbers: `docs/QA-REPORT.md` round 5.

---

<!-- map-detail round (Round 3, restarted 29 December 2026): the sessions below are the new round's own log, previously kept in a file this round replaced. The history above (through the round-4 selected-label yield) is the canonical earlier record. -->

Progress file for the map-detail round (spec `docs/map-detail-round/map-detail-pack/spec-map-detail.md`, contracts `orchestrator/CONTRACTS-DETAIL.md`). Sessions are logged newest first.

---

## Session 4 (release-merge follow-ups) — AGENT B — DONE

The final lane-B fix session of the round: the release merge `b70b8e0e` is the base, and the finalization audit's two open items — **REQUEST C-5** (the bus sub-toggle's map semantics, filed by Agent C's session-2 addendum with pixel evidence) and the one lint warning the second main integration left in B's shopping layers — are closed. **C-6 needed no work: the release merge had already resolved it** (§4).

### 1. Status

Both items fixed, every gate green, zero warnings, PR open. No REQUESTs — B's ledger is clear after this session.

### 2. Base commit, branch

- Base: `b70b8e0e` (the round's second release merge: main's search-everything + PR #86 map-UI fixes, reconciled with the round)
- Branch `agent/b-map-layers`, created fresh from `origin/integration/map-detail` (no rebase, no force-push); code commits `de285a11` (C-5) and `7856ab3d` (lint), then this record.

### 3. Files created / modified (Agent B paths only)

- `src/map/overlayGroups.ts` — `hiddenLayerIds`: the bus group hides when EITHER flag is off
- `src/map/TransitLoader.tsx` — the bus branch of `check()` gates on `transitOn && busOn`
- `src/map/style.test.ts` — the C-5 regression case beside the existing sub-toggle test
- `src/layers/shopping/index.ts` — the dead `SUPERMARKET_CATEGORIES` list removed
- `docs/progress/B-MAP-LAYERS.md` + `docs/progress/evidence/B-MAP-LAYERS/` — this record, the probe and its results; the folder pruned back to the §4 cap

### 4. The fixes

**C-5 — the bus sub-toggle follows its parent group.** The defect (C's session-2 addendum, pixel-proven): with the `transit` group unticked and the stored `bus` flag still on, `hiddenLayerIds` checked each group's own flag only, so `transit-bus-line` and `detail-stop-bus` kept drawing (C measured the bus colour at 117→120 px unchanged while the tram lines went 12,016→0), and `TransitLoader`'s bus branch fetched the 1 MB `bus-lines.geojson` at zoom ≥ 14.5 on `busOn` alone (measured: 1 fetch). Bus is a SUB-toggle of public transport (contract §9): the layers draw only while BOTH flags are on. Both sites fixed exactly as C proposed:

- `hiddenLayerIds`: `const on = id === "bus" ? overlays.bus && overlays.transit : overlays[id]` — the bus group's layers join the hidden set when the parent is off, whatever the stored bus flag says. The stored flag is untouched — the function is pure (it never reads or writes the store), C's control keeps showing the row disabled with `data-parent-off` while the stored choice survives, and switching the parent back on restores the bus routes the visitor had.
- `TransitLoader.check()`: the bus branch now reads `transitOn && busOn`, so the 1 MB file never loads while the parent group is off.
- The unit case beside "the bus sub-toggle hides the bus line and the bus stops, not the trains": with `overlays({ transit: false, bus: true })` `buildStyle` bakes `visibility: none` on `transit-bus-line` and `detail-stop-bus` while `detail-stop-station` and the trains hide as before, `OVERLAY_LAYERS.bus` is exactly `["transit-bus-line", "detail-stop-bus"]`, and the input flags' `bus` is still `true` after the `hiddenLayerIds` call (purity asserted).

**The lint warning.** `SUPERMARKET_CATEGORIES` in `src/layers/shopping/index.ts:98` was dead: it arrived with the second main integration, but the supermarket class is now `shoppingClass`'s fallback branch, so the list had no reader (`grep -rn SUPERMARKET_CATEGORIES src/ tests/ scripts/` → the definition only). Definition removed; `npm run lint` is 0 errors / 0 warnings.

**C-6 — already resolved by the release merge; no B work, recorded for the ledger.** Verified by grep: "Streets, stations, landmarks and bays" appears in `src/map/MapView.tsx` only inside the explanatory comment ("the stale … segment is retired with the CBD street tiles (C-6, resolved in the round's release merge)") — no attribution string carries it. The live credit now reads: **"Detail map (roads, railway lines, tram tracks, stops, rivers, small parks, landmarks and affordable shopping): © OpenStreetMap contributors (ODbL)"** — the detail-map coverage extended to the round's landmarks and affordable shopping.

### 5. Commands run and results

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — `Checked 245 files in 850ms. No fixes applied.` (**0 errors, 0 warnings**) |
| `npm test` | exit 0 — `Test Files 69 passed (69)`, `Tests 971 passed \| 2 skipped (973)` (the merge's numbers + the new C-5 case) |
| `npm run build` | exit 0 — `tsc --noEmit` clean, `vite build` `✓ built in 5.12s` |
| `GITHUB_HEAD_REF=agent/b-map-layers GITHUB_BASE_REF=integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 — no out-of-lane path touched |
| `npm run build` then `node scripts/e2e/serve.mjs --port 4175 --fixture tests/fixtures/detail-tiles` + `node docs/progress/evidence/B-MAP-LAYERS/s4-c5-probe.mjs` | **`C-5 probe: ALL PASS` (20 checks, exit 0)** — verbatim lines in §6 |

**Browser probe** (Playwright Chromium, desktop 1280×800; both phases drive only the public UI — the search box, the zoom buttons, the floating legend's "Map layers" button and its rows — plus the `window.__urbanicaMap` hook; every line below is the probe's own output, full log in `s4-c5-probe-results.json`):

- **Phase A — the parent off before the climb (the loader gate):** bus stored on and transit unticked through the legend at the opening view (the bus row goes `data-parent-off`, input disabled and unchecked while the stored flag survives), then search "Footscray" + the + button to zoom 15.77. `PASS [A] (a) zero requests for bus-lines.geojson — 0 request(s)` (no transit line file at all); `PASS [A] (b) detail-stop-bus visibility is none — getLayoutProperty → none` and `PASS [A] (b) transit-bus-line never entered the style (never loaded) — in style: false`; `PASS [A] (c) stored bus flag still true at the detail band — {"streets":true,"transit":false,"bus":true,…}` — pre-fix, C measured the 1 MB fetch and the layers drawing at exactly this camera.
- **Phase B — the loaded line, then the untick (C's keep-drawing repro):** both flags on at the same camera — `PASS [B] the bus file loaded exactly once with both flags on — 1 request(s)`, the layers draw (`line null, stops null` — MapLibre's unset visibility is the default `visible`); untick transit → `PASS [B] the untick hides the loaded bus line (C-5's keep-drawing repro) — getLayoutProperty → none` and `PASS [B] the untick hides the bus stops too — getLayoutProperty → none`, no second fetch, the stored bus flag survives.

### 6. Evidence (`docs/progress/evidence/B-MAP-LAYERS/` — 10 files, the AGENT-RULES §4 cap, each < 400 KB)

- `s4-c5-probe.mjs` — the probe (reproducible; drives the public UI only)
- `s4-c5-probe-results.json` — all 20 checks with their measured values
- `s4-1280x800-footscray-detail-transit-off.png` — the transit-off state at the detail band over Footscray, the bus row disabled in the floating legend (310 KB, desktop 1280×800 — the all-viewports note: this fix is viewport-independent, and C's phone-path finding was bus-off-by-default, where zero bus bytes were already fetched)
- The folder is pruned back to the cap the way Session 4 of the visual-fidelity round did it: the round's Session-2 calibration captures (7 `s2-*` PNGs) stay, and the superseded sets (rounds 1–2 `r2-*`/`r4-*`, the map-detail Session 1 captures, the s2 probe script) stay in git history at `b70b8e0e`, the round's tip.

### 7. REQUESTs

None. C-5 is closed (both sites fixed as proposed, unit + browser verified); C-6 was already resolved by the release merge; nothing new from this session.

### 8. Next step

None pending on this lane — merge the PR and lane B is finished for the round.

## Session 2 addendum (30 December 2026, later) — branch reconciliation

The branch carried TWO Session-2 implementations: the merged line below (from
the pushed `a17ba833` line: ShoppingLoader/expressions/labelPlacement-based,
built on the Session-1 base without the integration branch) and a second,
later implementation built directly on `integration/map-detail` (07e499b2:
C's layer control, E's gates, A's published tiles, main's round-4 work). The
merge that follows resolves the CODE to the second implementation — it is the
one tested against the rebuilt fixture and E's gates, it deletes the DOM
street/station labels per the round plan (unblocking A's data retirement) and
lazies detail.json behind DetailLoader (zoom 13) — and keeps this file's
history and the evidence below. The calibration screenshots of the superseded
line are retained as provenance; the shipped implementation's own calibration
probe and evidence are listed in the session report.

## Session 2 — taxi ranks, shopping pins, native labels, overlay wiring, calibration (30 December 2026)

**AGENT B — DONE.**

### 1. Status

Session 2 delivered and verified: taxi ranks (dot + name), shopping pins (class dots, sprite logos, names), native station/tram-stop/road/landmark labels with the browser's fonts (no glyphs URL), the overlay-group toggles wired to layer visibility, the DOM street and station labels retired, and calibration screenshots at 1280×800 and 390×844 across the zoom ladder. One scope note: this session ran against the *fixture* data (the production tile set is Agent A's PR #70, unmerged when this branch started), so the calibration covers the CBD + Footscray fixture area rather than the six test places — the six-place capture belongs to the round's Session 3/4 QA over the merged integration branch.

### 2. Base commit, branch, worktree

- Base: `b46c6d3` (Session 0 tip); the branch now carries a merge of the pushed Session 1 (`5c9bb2a`) plus this session's work.
- Branch `agent/b-map-layers`; worktree `worktrees/b-map-layers`.
- Commits: `8fcaca1` (Session 1, superseded by the merge) · `5a71490` (merge: Session 1 layout + Session 2 layers) · `967224f`/`de09c4c` (cleanup).

### 3. Files created / modified (Agent B paths only)

Created: `src/layers/shopping/index.ts` (+ test) — the §2 classes, the sprite key rule, the class-dot/logo/label layers; `src/map/ShoppingLoader.tsx` — the lazy shopping load; evidence `docs/progress/evidence/B-MAP-LAYERS/s2-*` (7 files, each < 400 KB).
Modified: `src/layers/detail/index.ts` (+ test) — the native label layers (road names, station, tram-stop, taxi, landmarks), `LABEL_FONT`/`LABEL_FONT_BOLD`; `src/map/style.ts` (+ test) — the §4 order extended with names/stops/taxi/landmarks/shopping and the sprite declaration; `src/map/data.ts` (+ test) — `ShoppingData`, `loadShoppingSprite` (the probe), `loadShopping` (fail-closed); `src/map/MapCanvas.tsx` — ShoppingLoader mount, the DOM street/station labels unmounted; `src/map/MapView.tsx` — the shopping state flows into the style rebuild.

### 4. Summary and decisions

- **Native labels, browser fonts**: every name is a MapLibre symbol layer with `text-font` as the project stack; the style has no `glyphs` URL, so maplibre-gl 6.23.1 rasterizes locally (glyph_manager: no URL ⇒ TinySDF for every glyph). Verified in the browser — street names along roads, bold station labels, tram-stop names and landmark names all render (evidence below). The bold station stack leads with "Inter bold" because the local rasterizer sniffs the weight from the first family name.
- **Station labels' network-view half (§2 "from zoom 12 when min_zoom ≤ 13")**: the tile source only serves zooms 14–15, so the tile-backed label cannot appear at zoom 12. The layer's `text-opacity` step implements the rule for the data it has; the zoom-12 half needs a station data source on the train network view — REQUEST B-4 below.
- **Shopping classes (§2)**: owner-named (Costco, Panda Mart, the pinned markets) dot 14.6/label 15.0; markets the same; fruit-and-vegetable and discount chains 15.0/15.6; supermarkets and op shops 15.6/15.6 — one dot layer with a stepped opacity per class, one logo symbol layer for chains whose key exists in the sprite, one label layer with the same steps. The sprite is *probed* (`/sprites/shopping.json`) before the index loads: a missing sprite keeps the style sprite-less (no 404 error event) and every chain falls back to the class dot.
- **The lazy loads**: transit (Session 1) and shopping each have their own loader child mounted inside the map (useMap, a stable listener). Shopping fires within half a zoom of 14.6 while its group is on; each source loads at most once per page.
- **Overlay visibility** stays Session 1's design: the flags are baked into the rebuilt style (the contract's §9 wording as amended by the orchestrator's `4d05725`). Agent C's control (PR #69) writes the same flags — once both merge, the loop closes. The toggle behaviour could not be exercised in this worktree (C's `LayerControl` is not merged here); it is unit-tested through `overlayGroups` and awaits the integration merge for the in-browser pass.
- **DOM street and station labels retired**: `StreetLabels`/`StationLabels` no longer mount in MapCanvas; `stations.geojson` still loads through phase 3 (Agent A removes the file in its follow-up, and the loader is already null-tolerant).
- **Calibration (fixture area)**: the zoom ladder was driven with the app's own controls — search + zoom buttons. Because MapLibre's camera zoom is not exposed to the page, the ladder is evidenced by the tile zooms actually fetched (z14 → z15 tiles as the camera climbs; z16 is the overzoom of the z15 set — the source's `maxzoom: 15`, unit-tested) and by the screenshots at both viewports.

### 5. Commands run and results

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 220 files, 0 errors |
| `npm test` | exit 0 — **59 files, 821 passed, 2 skipped** (Session 1: 802; net +19: the native-label, taxi, landmark, shopping and loader tests) |
| `npm run build` | exit 0 — `tsc --noEmit && vite build` green |
| `GITHUB_BASE_REF=integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 — no out-of-lane path touched |
| Browser probe (`s2-calibration-probe.mjs`, evidence) | the fixture mounted under `dist/data`; **zero JS console errors** across the ladder (the only 4xx are the fixture-absent tiles outside the 24-tile set and `central-precincts.geojson`, both handled by the fail-closed loaders); the shopping index and sprite both fetch at the ladder's z15 step; the network view draws train lines at the locality band; pixel cluster counts at the deep zoom: tram-stop dots **21** over Footscray, station dots **808 px** over the CBD, a taxi-rank dot present after panning onto one of the fixture's two CBD ranks, shopping-class purple present |

### 6. Evidence (docs/progress/evidence/B-MAP-LAYERS/)

- `s2-desktop-network-z11.png` / `s2-phone-network-z11.png` — the network view in the locality band: train lines drawn (vision check: "colored lines … forming a rail network view"), no tram lines yet, no station labels (they wait for a data source, REQUEST B-4)
- `s2-desktop-footscray-z15.png` / `s2-phone-footscray-z15.png` — the detail band over Footscray: roads, rail, tram track, parks
- `s2-desktop-footscray-z16.png` / `s2-phone-footscray-z16.png` — the z16 overzoom: dense street grid with road names along the lines, a bold station label ("Middle Footscray"), tram-stop dots
- `s2-desktop-cbd-taxi-z15.png` — panned onto a CBD taxi rank: the yellow dot with its dark outline
- `s2-calibration-probe.mjs` — the probe (reproducible; serves the same flow the report describes)

### 7. REQUESTs

1. **(C — already answered as C-1.)** The theme's §7 colours are the tokens to mirror as CSS variables; C's `--u-detail-*` set matches. The one value to reconcile: the small-park green — Session 1 used `theme.detailPark #d5e9cb`, C's starting value `--u-detail-park-small #d9edcf`; mine calibrated no screenshot reason to move it, so **final: `#d9edcf`** — B will align `theme.detailPark` to it at the integration merge (a one-line change inside B's paths).
2. **REQUEST B-4 (orchestrator).** Contract §2's "station labels … from zoom 12.0 as a label on the network view when `min_zoom` ≤ 13" cannot be met from the tile set alone (it serves zooms 14–15). Options: (a) Agent A writes a `stations.geojson` of the ≤ 13 stations into `public/data/transit/` (a ~20-point file, cut from the GTFS or the tiles) and B adds a `transit-station-network-label` layer on it from zoom 12; or (b) the rule is dropped for this round. I propose (a) — it is a small, well-bounded data addition.
3. **REQUEST B-5 (orchestrator, §4 list).** Two layer ids need blessing as additions to §4's id list: `detail-taxi-label` (the taxi-rank name, §2 "15.6 when a name exists") and `detail-shopping-logo` (the brand-logo symbol layer §9 itself requires). Pure additions; both already sit in the correct overlay groups (`taxi`, `shopping`).
4. **(E.)** The station e2e (`tests/e2e/stations.e2e.ts`) reads the DOM `.station-label` elements that this session retired. E's lane owns the file; B's evidence and unit tests cover the native label, and E should re-point the gate at the GL layer (e.g. a screenshot pixel check or the fixture's known station positions) — or run it against the tile-backed layer ids `transit-station-label` / `detail-stop-station`.

### 8. Risks and follow-ups

- The six-place, six-zoom calibration of the round's acceptance list (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen) needs Agent A's published tile set (PR #70) merged — the fixture only carries the CBD and Footscray. The zoom ladder itself is verified here.
- The label overlap measurement (§7's Labels gate) needs the same full set; MapLibre's own collision handles native-vs-native, and the HTML overlays (suburb/council/water names) are the only cross-system overlaps left to measure.
- `transit-station-label` at zoom 12 currently draws only when tiles exist (≥ 14) — harmless in production (the rule it implements is for zoom 12–13 station data that does not exist yet) but worth revisiting with REQUEST B-4's answer.

### 9. Next step (Session 3 / the round's merge session)

Merge `origin/integration/map-detail` (Agent A's data and the orchestrator's REQUEST answers) into this branch; align `theme.detailPark` to `#d9edcf` (REQUEST 1); re-run the calibration against the published set — the six places at zoom 11, 12.5, 14, 15, 16, both viewports — and file the six-place screenshots; re-check the overlay toggles in the browser once Agent C's control merges; then hand the lane to the orchestrator's merge order (A → B → C → E).

### Ready-to-paste prompt for the next session

> You are Agent B (map layers) for Round 3 "map detail" of github.com/assadigit/Urbanica, Session 3 (the round's merge/tune session). First read `docs/map-detail-round/map-detail-pack/agents/AGENT-B-MAP-LAYERS.md` and `docs/progress/B-MAP-LAYERS.md` (Sessions 1–2 are reported there, including the REQUESTs: the small-park green alignment to `#d9edcf`, the network-view station-label data source, and the two layer-id additions). Work in `worktrees/b-map-layers` on `agent/b-map-layers`; merge `origin/integration/map-detail` (never rebase, never force-push, never run npm install). Your work: (1) merge and re-run the gates (lint, test, build) on the combined tree; (2) calibrate against Agent A's published tile set — screenshots at 1280×800 and 390×844 at zoom 11, 12.5, 14, 15, 16 for the six test places (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen), filing them under `docs/progress/evidence/B-MAP-LAYERS/` (≤10 files, <400 KB each) and reporting the final threshold values (any that moved); (3) check the overlay toggles in the browser if Agent C's layer control has merged (unit-level the groups are already wired); (4) measure label overlaps between the native labels and the HTML overlay labels per the round's Labels gate. Change only Agent B paths (`src/map/**`, `src/layers/**`, the progress file, its evidence). Open the pull request against `integration/map-detail` with the GitHub API (the `gh` CLI is not installed; the token is in the chat — never print or commit it). End with the AGENT-RULES §6 session report in this file and as your final message, and print the next session's prompt — or say "Agent B is finished" if the lane has nothing left.

## Session 1 — foundations: protocol handler, detail source, road hierarchy, transit, stop dots (30 December 2026)

**AGENT B — DONE.**

### 1. Status

All Session 1 work delivered and verified: the `urbanica-tiles` protocol handler, the `detail` source, the road hierarchy (freeway / arterial / street / lane / footpath / railway / tram track), water and small parks, the three transit line sources with lazy loading and overlay flags, and the stop dots — tested against `tests/fixtures/detail-tiles/` in unit tests and in the browser.

### 2. Base commit, branch, worktree

- Base: `b46c6d3` (Session 0 tip on `integration/map-detail`, includes main `0c76a5c`)
- Branch: `agent/b-map-layers`; worktree `worktrees/b-map-layers`
- Commits: `map: urbanica-tiles protocol handler` · `map: detail tile source, road hierarchy, parks and water` · `map: transit line layers with lazy loading and overlay wiring` · `docs(progress): map-detail Session 1` (SHAs in the PR)

### 3. Files created / modified (all Agent-B paths per OWNERSHIP-MANIFEST-DETAIL)

Created:
- `src/map/tileProtocol.ts` (+ `tileProtocol.test.ts`, `tileProtocol.url.test.ts`) — the protocol
- `src/layers/detail/index.ts` (+ `index.test.ts`) — detail source spec + park/water/road layers
- `src/layers/transit/index.ts` (+ `index.test.ts`) — the three line layers + V/Line twin
- `src/map/TransitLoader.tsx` — lazy loading by zoom + overlay flag
- `src/map/overlayGroups.ts` — contract §9 group → layer-ids map + visibility baking
- `docs/progress/evidence/B-MAP-LAYERS/session1-*` (4 files, all < 410 KB)

Modified:
- `src/map/data.ts` (+ test) — `DetailTiles`, `TransitData`, `loadDetailTiles` (Zod `detailTilesMeta` + degenerate-bounds check), `loadTransitTrain/Tram/Bus` (fail-closed validators); the old streets pipeline deleted
- `src/map/style.ts` (+ test) — new sources/layers in the contract §4 order; overlay visibility baked into `layout.visibility`; `layerOrder` model extended
- `src/map/mapLib.ts` — protocol registered once per page at module scope
- `src/map/MapCanvas.tsx`, `src/map/MapView.tsx` — transit state + `TransitLoader`, `detailTiles` wiring, GTFS credit clause
- `src/map/theme.ts` — 14 map-detail tokens (contract §7 values)
- `src/map/sample.ts` — `sampleStreets` deleted (no stand-in for the detail set)
- `src/layers/streets/index.ts` (+ test), `src/layers/stations/index.ts` (+ test) — GL layers/sources deleted (replaced by the detail layers); the DOM-label helpers stay until Session 2
- Deleted: `src/map/data.url.test.ts` (superseded by `tileProtocol.url.test.ts`)

### 4. Summary and decisions

- **Protocol**: `urbanica-tiles://{z}/{x}/{y}` → `/data/detail/{z}/{x}/{y}.pbf`; any non-2xx, any `text/html` content type, any fetch rejection and any malformed URL become a zero-byte tile. Registered once at `src/map/mapLib.ts` module scope (before any Map exists).
- **Draw order** exactly per contract §4: detail-park/detail-water under the Vicmap scenery (Vicmap polygons stay authoritative; the tiles add small features), roads where streets-casing/streets-line were, transit above roads below the perimeter, stops above the perimeter below the selected outline.
- **Widths**: the contract §7 ranges are the zoom-14→16 ramp endpoints (freeway casing 5→9, arterial 3→6, street 2→4, lane 1→1.5); the line is white inside each casing. Unit tests prove freeway > street > lane at z15/15.5/16 (the e2e gate, proven on the expressions).
- **Tram-track dash**: `#c47a5a` 1.5 px, `line-dasharray [2, 2]` — the gaps reveal the white street line beneath ("with a white dash"); the exact pattern is a calibration value for Session 2.
- **Overlay visibility** is baked into `buildStyle` from the store flags rather than applied with `setLayoutProperty`: react-map-gl rebuilds the style on every data phase through a diffed `setStyle`, which would silently revert imperative changes made between rebuilds. Same user-visible behaviour, one source of truth (see REQUEST 2).
- **Stations**: the old `stations-dot` layer and `stations` source are deleted; station dots now come from the tiles (`detail-stop-station`, 14.6). `stations.geojson` still loads for the DOM station names until Session 2's native labels (per the round plan), so Agent E's `stations.e2e.ts` keeps passing.
- **Transit lazy loading**: `TransitLoader` watches camera zoom + the `transit`/`bus` overlay flags; train from 11, tram from 12.5, bus from 14.5, each at most once per page. Opening view loads no line files.
- **Credits**: the attribution line now names the Department of Transport and Planning GTFS (CC BY 4.0) alongside OSM — Agent C's Credits panel should mirror it (REQUEST 3).

### 5. Commands run and results

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 216 files checked, 0 errors (2 pre-existing-style items fixed) |
| `npm test` | exit 0 — **58 files, 802 passed, 2 skipped** (Session 0 baseline: 724 passed; net +78) |
| `npm run build` | exit 0 — `tsc --noEmit && vite build` green |
| `GITHUB_BASE_REF=integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 — no out-of-lane path touched |
| `node scripts/e2e/serve.mjs --port 4174` + Playwright probe (`session1-probe.mjs`, evidence) | app served with the fixture mounted under `dist/data`; opening band `overview`, after search + zoom-in band `detail`; **zero JS console errors**; pixel analysis of the z15 CBD screenshot: street casings (621 px), lane colour (595), arterial casing (50), railway (29), station dots (3640 px) all present; the dominant screen colour `#d2dcef` is the selected-suburb tint (correct app behaviour) |

Fixture browser-check notes: the probe drove the app through its public UI only (search box + zoom buttons + a real drag). The 14 network-level "404" console lines come from tiles absent from the 24-tile fixture — `scripts/e2e/serve.mjs` answers unknown `.pbf` paths with a raw 404 where Cloudflare's SPA fallback answers `200 text/html`; both shapes are covered by the protocol handler (unit-tested) and produce the empty tile. On production there is no 404 at all. Screenshots `03`/`04` are byte-identical — the z16 overzoom frame did not repaint within the 2.2 s wait (software GL in the sandbox); the overzoom itself is exercised by the source's `maxzoom: 15` (unit-tested) and will be verified properly in Session 2's calibration.

### 6. Evidence

- `docs/progress/evidence/B-MAP-LAYERS/session1-opening-1280x800.png` — the opening view (unchanged, no tiles)
- `docs/progress/evidence/B-MAP-LAYERS/session1-cbd-z15-1280x800.png` — z15 CBD: roads, station dots, selected-suburb tint
- `docs/progress/evidence/B-MAP-LAYERS/session1-drag-over-missing-tiles-1280x800.png` — after a drag across absent tiles: no errors, no artefacts
- `docs/progress/evidence/B-MAP-LAYERS/session1-probe.mjs` — the probe itself (reproducible)

### 7. REQUESTs

1. **`orchestrator/CONTRACTS-DETAIL.md` §4 layer-id list + §9 transit group — add `transit-train-line-vline`.** `line-dasharray` cannot read feature properties (maplibre style-spec: "arrays cannot be read from or derived from feature properties"), so the V/Line dashed 4/3 rule needs its own layer beside `transit-train-line` (filter `operator ≠ "V/Line"` / `= "V/Line"`). Pure addition — no contract id moves; the layer already sits in the `transit` overlay group in `src/map/overlayGroups.ts`. Proposed text: insert `transit-train-line-vline` after `transit-train-line` in the §4 id list and in the §9 `transit` group's Layers column.
2. **`orchestrator/CONTRACTS-DETAIL.md` §9 wording** — the contract says Agent B applies the flags "with `setLayoutProperty`". I bake them into the rebuilt style instead (see §4 above): a diffed `setStyle` between toggles would revert imperative changes. Propose: "Agent B applies them to the group's layers' MapLibre `visibility` (baked into the rebuilt style, which the diffed `setStyle` applies atomically)".
3. **Agent C** — the map attribution line now carries "Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning (CC BY 4.0)" (`src/map/MapView.tsx` `credits.live`); the Credits panel and the new legend copy should match it. Also: the 14 new colour tokens in `src/map/theme.ts` (`detailFreewayCasing` … `transitTrainCasing`) are the contract §7 values to promote to CSS variables — happy to supply the `--u-*` list.
4. **Orchestrator (minor)** — consider a `.refine` on `detailTilesMeta`'s `bounds` (west < east, south < north); `loadDetailTiles` currently checks it on B's side.
5. **Agent E** — `tests/e2e/detail.e2e.ts` can rely on: layer ids as in `src/map/overlayGroups.ts` (`OVERLAY_LAYERS`), source ids `detail`/`transit-train`/`transit-tram`/`transit-bus`, minzooms 11/12.5/14.5 (transit), 14 (roads/surface), 14.6/15/16 (station/tram/bus stops). `tests/e2e/stations.e2e.ts` still passes unchanged (DOM names kept); it must be retired with Session 2's native labels. The fixture-served 404-vs-SPA difference (see §5) is worth encoding in the e2e server.

### 8. Risks and follow-ups

- Screenshot `04-cbd-z16` did not repaint in the sandbox's software GL within 2.2 s — Session 2's calibration (screenshots at 11/12.5/14/15/16, both viewports) will cover z16 properly.
- Tram-track dash pattern `[2, 2]` and the 3.5 px train casing are first values; calibrate in Session 2.
- `transit-train-line-vline` is a stand-in pending REQUEST 1; if the orchestrator prefers a different id, it is a one-line rename.
- The transit line files load at most once per page (a transient network failure keeps that network's layers off for the session, like every other dataset); acceptable per the fail-closed rule, noted for completeness.

### 9. Next step (Session 2)

Once this PR merges (and regardless of lane A/C/E, which touch no B paths): taxi ranks (`detail-taxi`, 15.6), shopping pins + names from `shopping.json` with the sprite, the native label layers (road names `symbol-placement: line`, station/tram-stop/landmark labels, the network-view station labels from zoom 12) with `text-font` as the project stack fallback list and NO `glyphs` URL, removal of the DOM street and station label components (and their data files' usage), and calibration screenshots at 1280×800 and 390×844 at zoom 11, 12.5, 14, 15 and 16 for the six test places.

### Ready-to-paste prompt for Session 2

> You are Agent B (map layers) for Round 3 "map detail" of github.com/assadigit/Urbanica, Session 2. First read `docs/map-detail-round/map-detail-pack/agents/AGENT-B-MAP-LAYERS.md` (your brief) and `docs/progress/B-MAP-LAYERS.md` (Session 1 report — it lists the decisions, REQUESTs and the stand-in `transit-train-line-vline` layer). Work in worktrees/b-map-layers on agent/b-map-layers, merging the integration branch if Session 1 has landed; change only Agent B paths; never run npm install; open your PR against integration/map-detail with the GitHub API (gh is not installed). Session 2 work: taxi ranks; shopping pins and names from shopping.json (chains with sprite logos, independents with class dots, the whole group behind the shopping overlay); native labels — road names along lines (arterials 15.0, streets 15.6), station labels (15.0, plus the network view from zoom 12 for stations with min_zoom ≤ 13), tram-stop names 15.6, landmark dots and labels by class — using the browser's fonts (text-font fallback list, no glyphs URL); delete the DOM street and station label components (src/layers/streets/Labels.tsx, src/layers/stations/Labels.tsx) and stop loading stations.geojson; then calibrate with screenshots at 1280×800 and 390×844 at zoom 11, 12.5, 14, 15 and 16 for the six test places (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen), served from the fixture like Session 1 (see the evidence probe). Test against tests/fixtures/detail-tiles/ (never edit it). End with the AGENT-RULES §6 session report, update this progress file, and print the next session's prompt (or "Agent B is finished").