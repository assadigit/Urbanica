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

## Gate before Phase 2

Not checked yet — this file is written at the end of Phase 1.

## Phase 2

Not started.
