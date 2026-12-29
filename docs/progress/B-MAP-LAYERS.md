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

## Session 5 (2026-12-29) — map interaction corrective round on `agent/b-map-corrective` — AGENT B — DONE (two REQUESTs open)

Scope: `docs/MAP-INTERACTION-AND-LEGEND-SPEC.md` §3 (zoom) and §4 (selected council) plus the street-label part of §3.2. Agent C's legend relocation is a separate branch (`agent/c-ui-legend`).

### 1. Base, branch, worktree
- Base: `origin/main` @ `e798472` (the merge of PR #48, checked first: #48 merged 03:15 UTC, no open PR, every lane branch at or behind the integration head, Agents B and C both reporting DONE in their latest sessions). The spec's no-race protocol §6 is satisfied.
- Branch `agent/b-map-corrective`, lane-checked against `integration/map-interaction-legend` (created from `e798472` for this round; the orchestrator may retarget).

### 2. Files changed (all in Agent B's paths)
- `src/map/bounds.ts` — `MAX_ZOOM = 19`, `ZOOM_OUT_SLACK = 0.5`, the pure `metroMinZoom(fitZoom)`; `MIN_ZOOM` stays 7 as the global safety floor.
- `src/map/MapSync.tsx` — new `MinZoomSync` (applies the floor on mount, on `resize` and when the boundary arrives); `FlyToEvents` reports the resolved target.
- `src/map/MapCanvas.tsx` — `minZoom={MIN_ZOOM}` / `maxZoom={MAX_ZOOM}`, renders `<MinZoomSync>` and `<CouncilSelectionSync>`.
- `src/map/ZoomButtons.tsx` — − disabled at the floor, + at the ceiling (zoom/resize listeners); the reset clears the selected council.
- `src/map/councilSelection.ts` (new) — map-local zustand store plus the pure `nextSelectedLga` transition.
- `src/map/CouncilSelectionSync.tsx` (new) — mirrors the store into feature-state on the councils source, re-applies on `styledata`, clears on a suburb selection.
- `src/map/flyTo.ts` — `bindFlyToEvents` gains `onResolved` (called only for a target that resolved).
- `src/layers/lgas/index.ts` — `promoteId: "lgaId"`; new `lgas-selected-fill` and `lgas-selected-outline` layers.
- `src/map/style.ts` — the two layers in the order (wash above the scenery, outline above the streets, under the perimeter); `layerOrder` updated.
- `src/map/theme.ts` — `opacity.councilSelected = 0.2`.
- `src/layers/lgas/Labels.tsx` — the selected council's name is always placed (also in the locality band) with `is-selected` / `data-selected`.
- `src/layers/centres/Markers.tsx` — a centre marker click clears the council highlight.
- `src/layers/streets/index.ts`, `Labels.tsx` — zoom-dependent label classes and cap (§3.2).
- `src/map/MapView.css` — `.lga-label.is-selected`, `.zoom-button:disabled`.
- `src/layers/parks/index.ts` — comment only (the park label ceiling deliberately stays 16).
- Tests: `bounds.test.ts`, `councilSelection.test.ts` (new), `CouncilSelectionSync.test.tsx` (new), `flyTo.test.ts`, `style.test.ts`, `theme.test.ts`, `streets/index.test.ts`.
- Evidence: `docs/progress/evidence/B-MAP-LAYERS/r3/` (10 PNG, Chromium 1.66.1, DPR 1, each < 400 KB).

### 3. Zoom limits and the dynamic floor
- **Minimum zoom:** `floor = clamp(fitZoom − 0.5, 7, 18)` where `fitZoom` is `metroOpeningCamera(...).zoom` — the same function the opening and the "Metropolitan view" reset use, with the same padding per viewport. `MinZoomSync` recomputes it on mount, on MapLibre's `resize` event and whenever the metro boundary replaces the suburb fallback; it never listens to `move` (setMinZoom fires move events). It calls `map.getMap().setMinZoom()` only when the value changes. During loading the map keeps `minZoom={7}` (MapCanvas is created only after the suburbs resolve, and the child applies the real floor in the same commit).
- **Measured (perimeter width in a screenshot, Chromium):** desktop 1280×800 fit z≈8.34 → floor z≈7.84: one − press shrinks the perimeter 804 → 568 px = **0.50 levels**; wheel and keyboard zoom-out then change nothing (568 px); reset restores 804 px. Phone 390×844 fit z≈7.20 → the safety floor 7.0: 366 → 318 px = **0.20 levels** (the phone keeps the full extent; the spec's "never clamp the phone below the zoom needed to show the full metropolitan extent").
- **Decision recorded:** the safety floor stays at 7 (the spec's "existing global safety floor"). A phone therefore gets 0.2 levels of slack rather than 0.5; lowering the floor to 6 would give the full 0.5 and is a one-line change if the owner wants it.
- **Maximum zoom 19** (not 20: the tiles end at z16 and overzoom three levels is as far as crisp geometry goes). `+` and double-click reach it; `+` is marked `aria-disabled` there (not `disabled`, so it keeps keyboard focus — QA follow-up). Wheel, touch and keyboard stop at the same limits because MapLibre enforces them, not the buttons.
- Resize: the floor follows the new fit; if it rises above the current zoom MapLibre clamps the camera up by exactly that much and no more (no other jump). `SELECTION_MAX_ZOOM = 15`, `LGA_FLY_MAX_ZOOM = 12.5` and `CENTRE_FLY_ZOOM = 12` are unchanged on purpose.

### 4. Street detail at high zoom
- **Actual coverage:** `public/data/streets/metadata.json` — bounds `[144.9405, -37.8358, 144.9758, -37.8015]` (CBD and Southbank, about 3.2 × 3.8 km), minzoom 13, maxzoom 16, 102 tiles, source-layer `streets`, properties `name` and `class`. Nothing else has street lines; no claim is made beyond this box.
- Label classes: the majors (primary, trunk, secondary, tertiary, unclassified) from 15.5 as before; **residential, living_street and pedestrian from z17; service from z18**; motorway links and ramps never. Unnamed ways are filtered out in the query (`name != ""`). The cap grows 24 → 36 → 48 with the same thresholds.
- Tested at the ceiling (z19) at Centre Place / Degraves Street, decoded from the tile (Centre Place is `pedestrian`, Flinders Way and Lingham Lane `service`, Flinders Lane `unclassified`): labels visible — desktop **Centre Place, Flinders Way, Degraves Street, Flinders Lane, Elizabeth Street**; phone **Centre Place, Degraves Street**. Lines are crisp (vector overzoom); see `r3/1280x800-03-ceiling-cbd.png`.
- The Melbourne locality's bounding box reaches well south of the river, so the Melbourne selection camera lands near South Wharf; the lanes were reached by double-click zooming at their projected position.

### 5. Selected council
- Store `src/map/councilSelection.ts`; a council pick resolves through the existing `urbanica:fly-to-lga` event (the id is resolved against the loaded data before anything moves — an unknown id highlights nothing).
- Paint: `lgas-selected-fill` (accent `#1a5cff` at 0.20 — inside the spec's 0.16–0.24) above the scenery, and `lgas-selected-outline` (accent, 3 px at z9 → 4 px at z12.5, tapering to 2 px from z14 so street detail stays visible) above the streets and under the perimeter. Every other council keeps its appearance. Neither layer is interactive; `interactiveLayerIds` is still `suburbs-fill` only.
- Name: the selected council's label is placed at every zoom (council names otherwise hide from z10.5, where 26 of 31 council fly-tos end), weight 700 on a white backing (`r3/1280x800-04-dandenong-selected.png`, `r3/390x844-04-dandenong-selected.png`).
- Clearing rule (tested): another council transfers the highlight; a key centre (list or map marker), a suburb selection — including a map click on the suburb that is already selected — and "Metropolitan view" clear it; pan, zoom and clearing the suburb keep it (the council is still the explicit choice and the camera has not moved).
- Feature-state is re-applied on `styledata` (the phased style rebuilds can reset it), mirroring `FeatureStateSync`.

### 6. Gates (run on this branch)
| Gate | Result |
|---|---|
| `npm run lint` | clean (163 files) |
| `npm test` | **50 files, 495 passed, 1 skipped** (228 in `src/map` + `src/layers`, 27 new). *Corrected:* the first version of this report said 52 files / 618 passed, which was a miscount — at `451cb98` the branch had 49 files / 491 passed (confirmed by the QA review), and the QA follow-up added `ZoomButtons.test.tsx` (4) |
| `npm run build` | ok (`tsc --noEmit` clean) |
| `node scripts/ci/lane-check.mjs` (base `integration/map-interaction-legend`) | exit 0 |
| `E2E_PORT=4183 npx playwright test --project=chromium-desktop --project=chromium-phone --grep-invert "main content"` | **74 passed, 2 skipped (by design), 0 failed** (7.8 min) |
| Browser verification script (38 checks at 1280×800 and 390×844) | **38 / 38**: floor, ceiling, wheel/keyboard/button, reset, lanes, Dandenong → Casey → reset / centre / suburb / same-suburb click, keyboard focus at the floor, no page errors |
| WebKit / Firefox | not run locally (not installed in this sandbox); CI runs them on the PR |

### 7. REQUESTs
1. **REQUEST → Agent E (`tests/e2e/`)**: Playwright gates for spec §7 — the floor (wheel, keyboard and − cannot cross it; − disabled there), the ceiling (+ disabled at 19), the reset, a readable CBD/Southbank capture at z19, and the council highlight (pick `lga-326` through `[data-testid="council-index"] button[data-lga-id="lga-326"]`; pixel contrast inside vs a neighbouring council; transfer to a second council; clearing by reset, key centre, centre marker and suburb). My verification script lives outside the repository; it can be adapted.
2. **REQUEST → orchestrator (`orchestrator/CONTRACTS.md`)**: add the `lgas-selected-fill` / `lgas-selected-outline` rows to §5.1, the `.lga-label[data-selected="true"]` hook to §5.2, the exception that the selected council's name stays visible in the locality band to §5.3, the clearing rule, and the zoom floor/ceiling (`MIN_ZOOM` 7, `MAX_ZOOM` 19, slack 0.5) in the camera section.
3. **REQUEST → Agent A (data), only if the owner expects lanes outside the CBD/Southbank box:** all-metro street coverage needs a source, bounds, licence, pipeline and storage of its own; this round did not touch `scripts/data/**` or `public/data/**`.
4. **REQUEST → orchestrator (`src/core/store.ts`) or Agent C:** one residual stale-highlight path remains. `useSelection.select(id)` is a plain `set`, so picking the *already-selected* suburb again from the search box (or a deep link / back navigation) changes no store state and the `selectedId` effect in `CouncilSelectionSync` does not fire; a council picked in between stays highlighted. The map-click path clears it directly (QA follow-up); the search path needs either a `selectionSeq` counter bumped by `select()` in the core store, which `CouncilSelectionSync` can subscribe to, or an event from `SearchBox`. Not changed here: `src/core/**` is orchestrator-owned.

### 8. Risks and follow-up
- A street label can run under the zoom column at the ceiling (labels avoid the header, not the controls) — pre-existing; a registry rect for the controls would fix it.
- On a phone the slack is 0.2 levels (safety floor 7); see §3.
- Park labels are unchanged (ceiling 16) on purpose: raising it would label tiny gardens at z17–19.
- Stale phase-order comments in `MapView.tsx` / `data.ts` (noted by the audit) were left alone to keep this diff focused.

### 9. Next step
Merge this PR, then Agent C's (`agent/c-ui-legend`), then Agent E's gates and the integrated QA (legend vs zoom-column overlap is already measured on both branches: none).

### 10. QA follow-up (read-only review of `451cb98`)
A separate reviewer audited both lane branches against the spec and found no blocking defect; four low-severity findings in this lane were fixed in the follow-up commit:
1. The zoom buttons used the native `disabled` attribute at the limits; a focused button that becomes disabled loses focus, so a keyboard user holding Enter on + was dropped to the top of the tab order at the ceiling. Now `aria-disabled` (same inert styling through `.zoom-button[aria-disabled="true"]`), and `step()` reads the live limits so a press that raced the last zoom event still stops. Tested in `ZoomButtons.test.tsx` (new) and in the browser (focus stays on − at the floor).
2. Clicking the suburb that is already selected left a council highlight in place: `MapCanvas` now clears the council selection in `onClick` whenever a suburb id is hit, in addition to the `selectedId` effect. Verified in the browser at both viewports (the search re-pick of the same suburb is REQUEST 4).
3. The selected council's name was first measured while hidden (0×0 rectangle) when the selection happened in the locality band; under reduced motion the overlap could persist until the next pan. Pass 1 now shows the element for the measurement only.
4. `visibleCouncilNames` was not cleared on frames that hid every council name, so a centre label named like a council ("Frankston") could stay suppressed after zooming past z10.5. The set is cleared at the start of every frame.
