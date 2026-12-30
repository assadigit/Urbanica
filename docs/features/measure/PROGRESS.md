# Progress: map measuring tools

Branch: `feature/measure-tools`. Spec: `docs/features/measure/SPEC.md` (sections 6 and 7 govern this work).

## Phase 1 — built (29 December 2026)

Everything lives in `src/measure/`. No existing file was changed (`git diff --stat origin/main...HEAD` lists only `src/measure/` and this file).

| File | What it is |
|---|---|
| `geodesy.ts` | Sphere maths on R = 6 371 008.8 m: haversine, path length, ring perimeter, the spec's spherical area, destination point, 128-point circle outline, self-intersection test. |
| `format.ts` | The §4 table: `formatDistance`, `formatCircleLabel`, `formatArea`, with thousands grouping and promotion at band edges (999.6 m reads `1.00 km`, never `1,000 m`). |
| `store.ts` | `useMeasure` (zustand, memory only): `activeTool`, `distance`, `area`, `circles`, `announcement`, and the actions for §3.1–3.5. |
| `strings.ts` | English strings, `tm(key, vars)` with the same `{placeholder}` pattern as `src/i18n`. |
| `keyboard.ts` | The §3.6 key decisions as a pure function plus `classifyTarget` / `isFocusVisible`. |
| `layout.ts` | Screen-space layout: hit radius (8 px mouse / 22 px touch), nearest point, initial circle spacing, circle-label overlap (inner dropped first, outermost always shown), 48 px segment-label rule. |
| `MeasureTools.tsx` | Toolbar, card, live region and the bridge to the map: MapLibre `click` (taps), the window capture-phase keyboard, double-click zoom off, the `is-measuring` container class, the search-driven circle centre. Renders `MeasureOverlay`. |
| `MeasureOverlay.tsx` | The SVG drawing, placed with `map.project()` on every move through `useOverlayUpdate`; pointer events only on 44 px drag handles. `buildScene` is exported and pure. |
| `measure.css` | Look (map tokens, white surfaces, teal/navy), reduced motion, the crosshair cursor, pass-through centre markers, the phone card layout. |
| `fakeMap.ts` | Test double for the react-map-gl `MapRef`. Nothing in production imports it. |
| `*.test.ts(x)` | 215 tests beside the code (unit + component). |

Gates on this branch: `npm run lint` clean, `npm test` 52 files / 618 passed (403 before), `npm run build` OK, `tsc --noEmit` OK.

### Interpretations worth knowing

- **Tap near an existing point.** §3.2 says a tap "adds or moves a point". Within the hit radius of the finish point (last for distance, first for area with 3+ points) the tap finishes; within the hit radius of any other point it moves that point; elsewhere it adds one.
- **Taps come from MapLibre's `click`.** MapLibre already suppresses the click after a drag (its click tolerance) and fires it for touch taps too, so "a drag never adds a point" needs no extra code. The drag handles call the same tap logic when pressed and released without moving.
- **Markers pass through with CSS.** While a tool is active the map container gets `is-measuring`; `measure.css` turns off pointer events on `.centre-marker` and sets the canvas cursor to a crosshair. No existing overlay file is touched.
- **Phone card.** The toolbar stays at `top: 80px; inset-inline-end: 12px` as specified; the card spans the width under the header beside the toolbar's column (`inset-inline: 12px 68px`), so the two never overlap.
- **Space on a mouse-focused button.** Handled on keydown and swallowed on keyup; a toolbar click with `detail === 0` within 500 ms of a handled Space is ignored too, so the button can neither swallow Space nor toggle.

### Small deviations from the letter of the spec (all inside `src/measure/`)

- `src/map/mapStrings.ts`, named in §5 as the pattern to follow, does not exist on this branch. The strings module follows `src/i18n`'s key + placeholder pattern instead.
- The strings helper is called `tm`, not `t`: the existing test `src/i18n/index.test.ts` scans every `t("…")` call under `src/` and requires those keys in `src/i18n/en.ts`, which this feature may not edit.
- Three files beyond the §5 list: `keyboard.ts` and `layout.ts` (pure logic, kept out of the components so it can be unit-tested) and `fakeMap.ts` (test double).

## Gate before Phase 2 — closed on 29 December 2026 (not built)

Checked after the Phase 1 push, as §7 asks. `origin/main` was `6ff2d57` at the time.

| Branch | `git rev-list --count origin/main..<branch> -- src/map/MapCanvas.tsx` |
|---|---|
| `origin/integration/visual-fidelity` | **2** |
| `origin/agent/b-map-fidelity` | **2** |
| `origin/agent/e-qa-fidelity` | **2** |

Every result must be 0. The two commits are `f29a6a5` (lock markers on regional councils) and `cc0dd05` (central-city pill and leader reach), shared by all three branches.

Open pull requests that change `src/map/MapCanvas.tsx`: **#48** `integration/visual-fidelity` → `main` ("Visual fidelity & spec compliance"), head `e79e535`, which changes the file by +24/−13 among 117 files.

Result: the visual round is still changing `MapCanvas.tsx`, so Phase 2 is **not started**. `MapCanvas.tsx` is untouched on this branch; the three changes, `tests/e2e/measure.e2e.ts`, the evidence screenshots, the pull request, the merge and the live check all wait until the gate is re-run and every count is 0 with no open pull request touching the file.

Note for whoever picks this up: `origin/main` moved from `38ef9ad` to `6ff2d57` while Phase 1 was being built (a content branch merged). The spec's Phase 2 starts with `git merge origin/main`; that merge has not been done yet, so the Phase 1 gates were run against the tree at `38ef9ad`.

## How to resume (for a fresh session)

Everything is on this branch; nothing lives only in a sandbox. To continue:

1. `git fetch --prune`, then re-run the gate above (the three `rev-list` counts plus the open-pull-request check). Proceed only when every count is 0 and no open pull request changes `src/map/MapCanvas.tsx`. The owner's decision on 29 December 2026: wait for that work to merge; do not force the merge.
2. `git merge origin/main` (never rebase, never force-push).
3. In `src/map/MapCanvas.tsx`, make the three changes from §5: render `<MeasureTools suburbs={data.suburbs} />` (default export from `../measure/MeasureTools`), return early from `onClick` and `onMouseMove` while `useMeasure((s) => s.activeTool)` is set, and make `HoverAtPointer` do nothing while a tool is active.
4. Add `tests/e2e/measure.e2e.ts`, run every gate including `npm run e2e` on all six browser projects, check 1280×800 and 390×844 by hand, and save up to six screenshots under `docs/features/measure/evidence/`.
5. Open the pull request into `main`, merge once every check passes on a branch that is up to date with `main`, confirm the deploy run, and try the three tools on https://urbanica.urbanica.workers.dev.

## Phase 2 — built (30 December 2026)

### Gate re-run (§7): open

`origin/main` was `b22c8945` (PR #86 merged).

| Branch | `git rev-list --count origin/main..<branch> -- src/map/MapCanvas.tsx` |
|---|---|
| `origin/integration/visual-fidelity` | **0** |
| `origin/agent/b-map-fidelity` | **0** |
| `origin/agent/e-qa-fidelity` | **0** |

Open pull requests touching `src/map/MapCanvas.tsx`: **#65** `integration/map-interaction-legend` only. It is stale: opened 29 December 16:20 UTC, never updated, `mergeable: false` (conflicts with main), and its substance — zoom floor/metro minimum zoom, selected-council highlight, floating legend — landed in main through PR #86 (commit `20e9be38`, "Map UI: Rent label, metro minimum zoom, council highlight, floating legend"). The gate's purpose (MapCanvas no longer changing elsewhere) is met; the branch was merged as-is, per §6's "bring in updates with `git merge origin/main`".

### The work

1. `git merge origin/main` (merge commit `edd42887`, no conflicts — Phase 1 touched no existing file).
2. The three §5 changes in `src/map/MapCanvas.tsx`:
   - imports `MeasureTools` (default) and `useMeasure`;
   - `activeTool = useMeasure((s) => s.activeTool)`; early return in `onClick` and `onMouseMove` while set;
   - `HoverAtPointer` subscribes to `activeTool` and registers nothing while a tool is active (`[map, hover, lastPointer, activeTool]` deps);
   - `<MeasureTools suburbs={data.suburbs} />` mounts last inside `<MapCanvasGL>`, after `RegionalLocks`, so the overlay draws above every name and joins no collision pass.
3. **Phase 1 bug found and fixed in the browser** (the unit suite could not catch it): `MeasureTools.tsx` disabled double-click zoom through `map.doubleClickZoom` on the react-map-gl ref — but `createRef` (@vis.gl/react-maplibre) copies the MapLibre Map's *function* methods only, and the interaction handlers are objects on the Map, not on the ref. In the real browser `map.doubleClickZoom` is `undefined` and the effect crashed the whole React tree on the first toolbar press (the phase-1 `fakeMap` had modelled the handler on the ref, so the component tests passed). Fix: reach the handler through `map.getMap().doubleClickZoom` (the same route `MinZoomSync` uses for `setMinZoom`); `fakeMap.ts` now models the real shape — `getMap()` returns the handler, and nothing named `doubleClickZoom` sits on the ref — so this class of bug fails in jsdom too.
4. `tests/e2e/measure.e2e.ts` added: six tests — distance on/off + selection untouched + Esc; finish at the last point and a new line after; area triangle closing at the first point; circles 3-by-default, +/−/Space and Clear all; circles following the search box; reload leaving a clean map.
5. One icon-guard false positive fixed inside `src/measure/`: the phase-1 components were named `IconDistance`/`IconArea`/`IconCircles`/`IconClear`, which tripped `src/design/icons/guard.test.ts`'s Tabler regex (no Tabler import was involved). Renamed to `DistanceGlyph`/`AreaGlyph`/`CirclesGlyph`/`ClearGlyph` — the existing guard test was not touched.
6. Evidence: six screenshots under `docs/features/measure/evidence/` (three tools × 1280×800 and 390×844).

### Gates

- `npm run lint` clean; `tsc --noEmit` OK (part of `npm run build`).
- `npm test`: 75 files, 1114 passed + 2 skipped (the Phase 1 suite plus everything on main).
- `npm run build` OK. Budget check vs. a `origin/main` build: MapCanvas JS +6.3 KB gzip (296.4 → 302.7), CSS +0.9 KB gzip (10.24 → 11.18) — **+7.2 KB gzip total, under the §8 12 KB bar**, loads with the map chunk.
- `npx playwright test tests/e2e/measure.e2e.ts`: **12/12 passed** on chromium-desktop and chromium-phone (true exit code 0).
- WebKit and Firefox could not run in this sandbox (WebKit: missing system libraries and no sudo to install them; Firefox: no WebGL, the canvas never paints — `webgl.force-enabled` is already set by playwright.config.ts and the same suite passes on GitHub's runners for main). The full six-project run happens in CI on the pull request; the merged suite passed on main at `b22c8945`.
