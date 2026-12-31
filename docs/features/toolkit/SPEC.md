# Spec: the GIS toolkit — the bottom bar with coordinates, scale, bearings, corridors, export and elevation profiles

Owner: Ali. Approved 30 December 2026. Branch: `feature/toolkit`. Status: ready to build.

This is an owner-approved addition, chosen from the ideation round of 30 December 2026. It follows the measure feature's pattern and rules (`docs/features/measure/SPEC.md` §6 coordination rules apply here too, with the file list amended by §5 below). The identify tool and the "what's inside" query are **not** part of this round. The measure tools are shipped and stay where they are; this round extends them in the one place listed in §5.

## 1. Problem

A visitor cannot see where they are on the ground (no coordinates, no scale), a planner cannot orient a segment (no bearings), and nobody can take the map away (no export). The tools that would fix this are the classic GIS furniture: a live coordinate readout with a grid toggle, a scale bar, bearings on measured lines, a corridor buffer, a map image export and an elevation profile along a drawn line. They all run from data already in the browser — plus one free, keyless public DEM source for elevation, verified reachable and CORS-open on 30 December 2026 (§4.4).

## 2. Out of scope

- The identify tool, "what's inside" queries, snapping to streets, routing, isochrones, travel time.
- DMS coordinate format (decimal degrees and MGA94 only), elevation tooltips on hover.
- Saving anything: no localStorage, no URL state, nothing survives a reload (memory only, like the measure store).
- New npm dependencies: none. New shipped data files: none (elevation tiles are fetched at runtime, never shipped).
- Editing any lane-owned file beyond §5's list.

## 3. The Toolkit bar

### 3.1 Placement and shape

- A floating bar at the **bottom-centre of the map shell**: `position:absolute; left:50%; transform:translateX(-50%); bottom:12px` on desktop; on phones (the sheet's `max-width:768px` breakpoint) `bottom:110px`, the same lift the zoom buttons use, because Agent D's collapsed bottom sheet is 102 px tall and spans the full width.
- Clearances, verified against the live CSS: the zoom buttons sit bottom-right (`inset-inline-end:12px; bottom:44px`), the floating legend bottom-right (`inset-inline-end:68px`, 198 px wide, `bottom:44px`; phones `bottom:112px`), the attribution bottom-right. The bar is centred and must not overlap any of them at ≥1024 px; if it would on a narrow desktop, it shrinks per §3.3/§3.4 before it overlaps.
- Phone layout wraps to **two rows**: row 1 the coordinate readout and its format toggle, row 2 the scale bar and the tool buttons. The bar never covers the collapsed sheet; it **hides while the phone sheet is expanded** (the sheet is a focus surface — the same "yields to the sheet" rule as the measure card).
- It renders inside `<MapCanvasGL>` after `MeasureTools`, `pointer-events:none` on its wrapper, `pointer-events:auto` on the bar itself, `z-index:3` (above the measure overlay's drawings, reachable at all times — coordinates and scale are useful *while* measuring).
- Accessibility: a `<fieldset>` with a visually-hidden `<legend>` "Map toolkit"; every control 44 px, `aria-pressed` toggles for tools, `title` tooltips, `aria-live` never on the readouts (tool state changes announce politely through the measure live region's pattern). Focus-visible, reduced motion and 4.5:1 contrast follow `docs/UI-UX-LAWS.md` and the measure CSS conventions.

### 3.2 One pointer tool at a time

At most one pointer-owning tool may be active across the whole map: measure distance, measure area, measure circles, corridor, or elevation profile. Activating a toolkit tool calls `useMeasure.getState().turnOff()`; the toolkit component subscribes to `useMeasure((s) => s.activeTool)` and turns its own tools off when a measure tool activates. Drawings persist while another tool is active (the circles rule): the corridor ring and the profile line stay visible while measuring distance, and vice versa. Taps while a toolkit pointer tool is active never select, hover or move the camera — extend `MapCanvas.tsx`'s early returns to cover them (§5).

### 3.3 Coordinate readout

- Desktop (fine pointer): shows the position under the cursor, from the map's `mousemove` events; when the pointer leaves the map, the map centre. Phones (coarse pointer): always the map centre. Update via `requestAnimationFrame` throttling — **at most one DOM write per frame, and no React re-render of any overlay** (subscribe narrowly; the label passes must not re-run on pointer moves).
- Two formats, a two-button segmented control (each `aria-pressed`):
  - **DD** — `37.8183°S 144.9671°E` (4 decimals, ≈11 m).
  - **MGA94** — `55 E 323,150 N 5,811,450`: zone, grouped easting and northing, metre precision. Always zone 55 for metropolitan Melbourne, but compute the zone properly (`floor((lng+180)/6)+1`) rather than hard-coding it.
- The MGA94 math is pure: transverse Mercator on the GRS80 ellipsoid, `k0=0.9996`, central meridian 147°E, false easting 500 000 m, false northing 10 000 000 m (§6 vectors). GPS (WGS84) is treated as GDA94 — the difference is under ~1.5 m today and out of scope for a readout (§9).
- Thousands grouping reuses the measure `format.ts` grouping pattern. A `title` tooltip on the MGA mode: "MGA94 zone 55 (GDA94)".

### 3.4 Scale bar

- Computed honestly from the projection: `m_per_px = haversine(map.unproject([0,0]), map.unproject([100,0])) / 100` at the current view (this absorbs zoom, and any pitch, without approximations).
- Choose the largest **1-2-5** round distance whose bar length is ≤140 px, requiring ≥56 px (`zoom 9 → 242 m/px → "20 km" at 83 px`; §6 has more worked rows). Label with the measure `formatDistance`.
- Draw a two-segment alternating bar (dark | light, 1 px border, 4 px tall) with end ticks and the label to the right. Recomputed on `move` through the same rAF gate as the readout. The scale is exact at the centre line of the view and drifts with latitude across the viewport — ≤1% across the width at Melbourne latitudes; state nothing, that is the universal convention (§9).

## 4. The tools

### 4.1 Bearing on measure segments

- Every segment label the overlay already draws (`segmentLabels` runs for both distance and area) gains the segment's bearing: the pill reads `1.24 km · 344° NNW` — distance, a middot, degrees true as a 3-digit integer, then the 16-point compass abbreviation.
- The bearing is the **initial great-circle azimuth** from the segment's first point to its second, matching the haversine distance family: `atan2(sin Δλ · cos φ2, cos φ1 · sin φ2 − sin φ1 · cos φ2 · cos Δλ)`, normalised to 0–360, rounded to the nearest degree. Compass index `round(deg / 22.5) % 16`.
- The existing 48 px show/hide rule for segment pills applies unchanged (bearing hides with the distance, never alone). The total pill and the card gain nothing in this round.
- The math lives in `src/measure/geodesy.ts` (exported `initialBearing` + `compass16`), the label composition in `src/measure/layout.ts`, the strings in `src/measure/strings.ts` (§5 lists exactly these files).

### 4.2 Corridor buffer

- A toolbar button (aria-pressed, tooltip "Corridor buffer") activates a tap-to-draw line exactly like the distance tool: taps add points (add/move/finish within the hit radius reuse the measure `layout.ts` rules — import them, do not copy), **Done** or a tap on the last point finishes, **Undo**/Backspace/Delete removes the last point, Enter (map focused) adds a point at the view centre, **×** and Esc turn the tool off leaving nothing behind. No vertex dragging in v1.
- A card above the bar (centred, the measure card's visual language) holds: the buffer width selector — a `<select>` with **50 m, 100 m, 250 m, 500 m, 1 km, 2 km** (the circles spacing pattern) — the keys **+**/`=` step up and **−** steps down through the same list, the centerline length (`formatDistance`), and the corridor area (`formatArea`).
- The corridor is the region within the width of the drawn line: offset points at `destinationPoint(bearing ± 90°, width)` along every vertex, round end caps as 16-point arcs (`circleOutline`-style sampling; the two caps are one 32-segment ring), one closed ring, drawn in the overlay SVG with the measure fill tokens (teal, ~12% opacity, `fill-rule:evenodd` so a self-overlapping bend does not double-darken) over a dashed navy centerline.
- Closed-form gate: a straight 1 km line buffered by 100 m is 200 000 m² of strip + π·100² of caps = **231 416 m²** planar; the spherical area of the generated ring must land in **228 000–234 000 m²** (§6). Sharp concave bends may overlap themselves — visible, honest, out of scope to repair (§9).

### 4.3 Export: PNG, SVG and print

- An **Export** button opens a small card with three actions: **Download PNG**, **Download SVG**, **Print**. None of them is a toggle; each is a one-shot.
- Capture the canvas without `preserveDrawingBuffer`: `getMap().triggerRepaint()`, then `once("render", …)` and read `canvas.toDataURL("image/png")` inside the callback. If any engine fails this in CI, add `preserveDrawingBuffer` to `<MapCanvasGL>` as a fallback and note it in PROGRESS.md — that is the only permitted extra `MapCanvas.tsx` change.
- **collectScene** (pure, testable in jsdom) gathers one snapshot: the canvas PNG, every visible overlay label (the OVERLAY_LABELS set: lga, suburb, centre, precinct, cbd-callout, park, water, station, landmark, shopping, street — each with its `getBoundingClientRect()` relative to the canvas rect, computed font, weight and colour, and text), the drawings **rebuilt as vectors from the stores** (reuse `buildScene` from `MeasureOverlay` and the corridor ring — never serialize the live SVG, whose look lives in CSS), and the footer metadata.
- **Footer band** (~56 px, white, drawn under the map in every output): title (the selected suburb's name, else "Metropolitan Melbourne"), the date, the representative fraction `≈ 1:N` (from `m_per_px` at capture: `N = m_per_px × 96 / 0.0254`, two significant figures), the view centre in the current coordinate format, and the `credits` prop verbatim plus "Map data © OpenStreetMap contributors". Attribution is never omitted.
- **PNG**: compose on an offscreen canvas at device-pixel resolution (labels' rect positions scaled by DPR; fonts drawn with `ctx.fillText`), then trigger a download named `urbanica-<suburb|map>-YYYYMMDD.png` (blob anchor). **SVG**: the same scene as an SVG document in CSS pixels — the PNG embedded as `<image>`, labels as `<text>` with their fonts, drawings as `<path>` with explicit stroke/fill attributes — downloaded the same way. Everything in the compose path is memory-only; nothing is uploaded anywhere.
- **Print**: `window.print()` plus a `@media print` block in `toolkit.css` that hides the chrome (header, search, panel, sheet, legend, zoom buttons, both toolbars' buttons, the attribution control) and prints the map with the same footer text as a header block. If WebKit or Firefox print a blank canvas, fall back to printing the composed PNG view (an on-screen print preview showing the composed image) — decide at implementation, record in PROGRESS.md, keep the Chromium path either way.
- Charts and cards (the elevation chart included) are UI, not map content — they do not export (§9).

### 4.4 Elevation profile

- A toolbar button (aria-pressed, tooltip "Elevation profile") activates tap-to-draw, identical rules to the corridor line (§4.2's keyboard and finish rules), minimum 2 points. On **Done** the profile is fetched and a chart panel opens above the bar: an SVG ~280×120 (full-width on phones), X = cumulative ground distance, Y = elevation with min/max gridline labels, the polyline in navy, plus a stats row: distance, min, max, ascent, descent. An attribution line inside the panel: "Terrain: Mapzen terrarium tiles via AWS Open Data".
- Data source, **verified 30 December 2026**: `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` — public, keyless, free, `Access-Control-Allow-Origin: *` on GET (36 KB per 256×256 tile). Choose **z13** for lines <20 km, **z12** above, capped at **24 tiles**; more (too long a line) is refused with "Line too long for the profile" in the panel. Fetch tiles intersecting the line's bbox only; keep them in a session `Map` (memory).
- Terrarium decode: `elevation = R·256 + G + B/256 − 32768` metres (RGB of the PNG pixel). Verified sample: the CBD tile `12/3697/2513` decodes to ~14 m at its centre, ~45 m to the north-west — plausible ground. Sample the line every `min(30 m, length/200)`, bilinear between tile pixels, linear along the path. Water is bathymetry (negative values in the bay are correct and shown as-is).
- Failure: any tile fails or the endpoint is unreachable → the panel shows "Elevation data unavailable" and a **Retry** button; the map and every other tool continue untouched. The e2e gate asserts either the chart or the unavailable message (never a hang, never a page error).

## 5. Build design

- All new code in `src/toolkit/`: `mg94.ts` (TM forward + zone), `scale.ts` (bar chooser + representative fraction), `bearing.ts` — no: bearing lives in `src/measure/geodesy.ts` (§4.1) — `corridor.ts` (buffer ring builder), `export/scene.ts`, `export/compose-png.ts`, `export/compose-svg.ts`, `elevation/tiles.ts` (fetch + decode + cache), `elevation/profile.ts` (sample + stats), `elevation/Chart.tsx`, `store.ts` (zustand, memory only: active tool, corridor line and width, profile line and samples, coordinate format), `strings.ts` (`tk()`, the measure `tm()` pattern — never `t()`, which the i18n completeness test scans), `keyboard.ts` (the measure `decideKey` pattern), `ToolkitBar.tsx`, `ScaleBar.tsx`, `readout.tsx`, `CorridorTool.tsx`, `toolkit.css`, and tests beside them. Component tests reuse `src/measure/fakeMap.ts` (import it; do not copy it).
- **The only existing files to change:** `src/map/MapCanvas.tsx` (render `<MapToolkit credits={credits} suburbs={data.suburbs} />` after `MeasureTools`; widen the `onClick`/`onMouseMove`/`HoverAtPointer` early returns to also check the toolkit's active tool), `src/measure/geodesy.ts`, `src/measure/layout.ts`, `src/measure/strings.ts`, `src/measure/MeasureOverlay.tsx` (bearing pill text). Their existing test files may **gain** cases (bearing, corridor vectors); existing assertions must keep passing unchanged. Anything else needed inside an existing file: stop and report.
- Icon components are named `…Glyph` (the icon guard's Tabler regex matched `Icon*` names during the measure round — that lesson is now law). No hand-drawn SVG outside `src/toolkit` and `src/measure`.
- The bar, cards, drawings and chart join no collision registry and add no MapLibre sources or layers.
- **Budget:** all six items together ≤ **20 KB gzip** on the map chunk (the measure round's bar was 12 KB for three tools; PROGRESS.md records the delta per phase). The readout and scale updates must not re-render the overlay trees (§3.3's rAF gate is a gate, not advice).
- Lane check: `feature/` is outside the lane prefixes, like the measure branch. Never push to `main`, never force-push, never rebase; bring in updates with `git merge origin/main`.

## 6. Numbers and test vectors

**MGA94 zone 55** (GRS80: a=6 378 137, 1/f=298.257222101; k0=0.9996; CM 147°E; FE 500 000; FN 10 000 000). Cross-checked to <0.01 m against an independent implementation on 30 December 2026:

| WGS84/GDA94 (lng, lat) | MGA94 z55 easting | northing |
|---|---|---|
| 144.9671, −37.8183 (CBD) | 321 068 | 5 812 398 |
| 145.2000, −37.8500 (east) | 341 637 | 5 809 301 |
| 144.6500, −37.9000 (west) | 293 382 | 5 802 676 |

Readout accuracy ≤1 m across the metropolitan extent. On the central meridian easting is exactly 500 000 (a test).

**Bearing** (initial great-circle azimuth, ±0.5°, integer display):

| From → to | Azimuth | Displays |
|---|---|---|
| (145, −37) → (145, −38) | 180.00° | `180° S` |
| (145, −38) → (145, −37) | 0.00° | `0° N` |
| (144.9671, −37.8183) → (144.9631, −37.8076) | 343.55° | `344° NNW` |
| (145, −37) → (146, −37) | 90.30° | `90° E` |

`112°` reads `ESE`. Note the fourth row: along a parallel the great-circle azimuth is not 90° — it is 90.30° at −37°, the convergence this display is honest about.

**Corridor**: 1 km straight east line, buffer 100 m → planar 231 416 m²; the tool's spherical area of the generated 32-cap-segment ring must be within **228 000–234 000 m²** (the inscribed ring shaves ~0.6%, the sphere adds ~0.1%).

**Terrarium decode**: `(R,G,B) = (0,0,0) → −32768 m`; `(255,255,255) → +32768 m`; `(128,14,0) → 14.0 m`. Tiles: `12/3697/2513` and `13/7394/5026` cover the CBD.

**Scale/RF worked rows**: z8 → 483 m/px → "50 km" bar, RF ≈ 1:1 800 000; z9 → 242 m/px → "20 km" at 83 px, RF ≈ 1:913 000; z12 → 30 m/px → "2 km" at 66 px, RF ≈ 1:114 000.

## 7. Phases and gates

Run `git fetch --prune`, then for each open pull request confirm it does not change `src/map/MapCanvas.tsx` or anything under `src/measure/` (the files this round touches) — checked once on 30 December 2026: all four open PRs were clear. If one is not, record it in PROGRESS.md and wait: do not force the merge.

1. **Phase 1 — the bar, readout and scale.** `mg94.ts`, `scale.ts`, the bar shell, the readout, `toolkit.css`. Gates: lint, unit tests (the §6 vectors are the tests), build, chunk delta recorded, e2e smoke on chromium (bar visible at both viewports, format toggle, scale label form, no overlap with legend/zoom/sheet).
2. **Phase 2 — bearings.** The measure files in §5, unit vectors, e2e: a two-point vertical line shows `0° N`/`180° S` as appropriate.
3. **Phase 3 — corridor.** Store, taps, ring, card, keyboard; unit tests incl. the closed-form range; e2e: draw, change width, area text, Esc leaves nothing.
4. **Phase 4 — export.** scene/composers, footer, print CSS; unit tests on `collectScene` and the SVG string; e2e: PNG and SVG download events fire with the right names, `page.emulateMedia({media:"print"})` hides the chrome; verify by hand at 1280×800 and 390×844.
5. **Phase 5 — elevation.** Tiles client, decoder, profile, chart; unit tests (decode vectors, sampling, ascent/descent); e2e tolerant to the endpoint being unreachable (chart or unavailable message, no page error); attribution present.
6. **Release.** Open the pull request into `main`. When every check passes on all six browser projects on a branch up to date with `main`, merge (merge commit), confirm the deploy run, and try every tool on https://urbanica.urbanica.workers.dev. Keep up to six screenshots under `docs/features/toolkit/evidence/`.

## 8. Done when

- [ ] The bar floats bottom-centre on desktop and above the sheet on phones, never covering the sheet, legend, zoom buttons or attribution, and hides while the phone sheet is expanded.
- [ ] The readout follows the cursor on desktop and the centre on phones, toggles DD ↔ MGA94, and the MGA values match §6 within 1 m.
- [ ] The scale bar always shows a 1-2-5 distance with a 56–140 px bar, correct after zoom, pan and fly-to.
- [ ] Every drawn segment label carries a bearing; a meridian line reads exactly `0° N` / `180° S`.
- [ ] A 1 km + 100 m corridor's area is within §6's range; width keys and select work; Esc and × leave nothing behind; the ring survives switching tools.
- [ ] PNG and SVG downloads carry the map, every visible label, the drawings, and a footer with title, date, RF, coordinates and credits; the filename matches the pattern.
- [ ] Print hides the chrome and keeps the footer block; verified by hand at both viewports.
- [ ] An elevation line draws a profile with stats and attribution, or the honest unavailable message — never a hang, never an error.
- [ ] No tool ever selects, hovers or moves the camera; one pointer tool at a time across measure and toolkit.
- [ ] All existing tests pass unchanged (measure test files may only gain cases); no new dependency; ≤20 KB gzip added; reduced motion honoured.

## 9. Known limits

- Great-circle vs grid: the displayed bearing is the geodesic azimuth (matches the haversine distances); the drawn segment is straight in Web Mercator (a rhumb line). Over any segment short enough to keep a label on screen they differ by well under a degree at Melbourne latitudes (the 90.30° vector is the honest worst case at 1° of longitude).
- WGS84 is treated as GDA94 for the MGA readout (<1.5 m today); survey-grade work is out of scope.
- The corridor is a buffer of the drawn line, not of streets or rail (detail geometry exists only around the CBD); concave self-overlaps are drawn with `evenodd`, not repaired.
- Elevation is the one external fetch: free, keyless and CORS-open (verified), but a network hiccup shows "unavailable" rather than partial profiles; bathymetry is shown in the bay.
- The elevation chart does not export with the map; a CSV/PNG profile export is a natural follow-up, out of scope here.
- If engine-specific quirks appear (Safari canvas capture, print in Firefox), the fallbacks in §4.3 are decided at implementation and recorded in PROGRESS.md.
