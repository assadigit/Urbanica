# Progress: the GIS toolkit bar

Branch: `feature/toolkit`. Spec: `docs/features/toolkit/SPEC.md` (§7 phases and gates govern this work). Nothing is built yet — this file records the ground truth the spec was written on, so a fresh session can start at Phase 1 without re-deriving anything.

## Verified on 30 December 2026 (before any build)

- `origin/main` was `8d7c253b` (PR #90 merged: the attribution is never gated on the map load event — this fixed the WebKit e2e flake of the previous round).
- **Gate clear:** four pull requests open (#102 agent/c-ui-shell, #101 feature/round4-a-retail, #88 feature/agent-workflow-kit, #61 integration/map-detail); none touches `src/map/MapCanvas.tsx` or `src/measure/`. #61 is the stale map-detail round from 29 December.
- **MGA94 zone 55 vectors** (spec §6): computed with Snyder's transverse Mercator series on GRS80 and cross-checked to <0.01 m against an independent implementation. CBD (144.9671, −37.8183) → E 321 068, N 5 812 398.
- **Bearing vectors** (spec §6): the 90.30° along-parallel row is the one that catches a rhumb-line implementation — it is the honest worst case for the great-circle/rhumb difference.
- **Terrarium DEM, verified live:** `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` → HTTP 200, `image/png`, 36 KB per 256×256 tile, **`Access-Control-Allow-Origin: *` on GET** (HEAD does not return CORS headers — do not re-test with HEAD and conclude wrongly). `12/3697/2513` covers the CBD and decodes (el = R·256 + G + B/256 − 32768) to ~14 m at its centre, ~45 m to the north-west.
- **Corridor closed form:** 1 km line, 100 m buffer → 231 416 m² planar; accept 228 000–234 000 m² (the 32-segment caps shave ~0.6%).
- **Layout facts** (from the live CSS, for the bar's clearances): zoom buttons bottom-right (`inset-inline-end:12px; bottom:44px`; phones `bottom:110px`); floating legend bottom-right (`inset-inline-end:68px; bottom:44px`, 198 px wide; phones `bottom:112px`); Agent D's collapsed phone sheet is 102 px tall, full width, breakpoint `max-width:768px`; the attribution control bottom-right, lifted on phones. The measure overlay draws segment labels for **both** distance and area (`MeasureOverlay.tsx` builds `segmentLabels` outside the isArea branches) — the bearing pill applies to both.
- The measure round's two lessons are law here: name icon components `…Glyph` (the icon guard's Tabler regex), and reach interaction handlers through `map.getMap()` (the react-map-gl ref exposes function methods only — the `doubleClickZoom` crash).

## Gate re-run (§7): BLOCKED on PR #61 — 30 December 2026, before Phase 1

`git fetch --prune`; `origin/main` still `8d7c253b` (no move since the spec). Six pull requests open now — the four from the spec-time check plus #104 `agent/fix-sidebar-overflow` and #103 `agent/a-tiles` (both opened today); #102's base moved to `integration/map-detail`.

| PR | branch → base | guarded files (`src/map/MapCanvas.tsx`, `src/measure/**`) |
|---|---|---|
| #104 | agent/fix-sidebar-overflow → main | clear (3 files) |
| #103 | agent/a-tiles → integration/map-detail | clear (1 file) |
| #102 | agent/c-ui-shell → integration/map-detail | clear (25 files) |
| #101 | feature/round4-a-retail → main | clear (1,068 files, full list) |
| #88 | feature/agent-workflow-kit → main | clear (18 files) |
| #61 | integration/map-detail → main | **changes `src/map/MapCanvas.tsx` +116/−68** (12,764 files total) |

**Correction of the spec-time check:** the "all four open PRs were clear" above was a false negative for #61. The GitHub API's PR-files listing caps at 3,000 files; #61 changes 12,764, and `src/map/MapCanvas.tsx` sat beyond the cap. A local merge-base diff (`git diff origin/main...origin/integration/map-detail -- src/map/MapCanvas.tsx`) shows the branch already changed the file +112/−65 at `1091b024` — before the spec was committed. **The reliable gate check is the local merge-base diff, not the API files list**; any future check of a four-digit-file PR must use it.

Facts about #61 for the decision: the Round 3 "map detail everywhere" release (roads, rail, transit, stops, landmarks, shopping — native MapLibre symbol layers replacing several DOM label overlays); mergeable with main (`mergeable: true`); updated today (04:50 UTC); its tip commit is "docs(qa): the orchestrator's release sign-off — Session 4 exit, the §7 gate table green", so it looks close to merging. It does **not** touch `src/measure/` and does **not** create `src/toolkit/`. Its restructure of `MapCanvas.tsx` keeps the toolkit's integration points (the `activeTool` subscription, `HoverAtPointer`, the `MeasureTools` mount) but moves the surrounding code substantially (props, data flow, `MinZoomSync` removed, `TestHook` relocated).

Per SPEC §7 ("if one is not, record it in PROGRESS.md and wait: do not force the merge") and the owner's instruction ("a PR starts touching MapCanvas.tsx → record it in PROGRESS.md and ask the owner"), no phase is started. The owner was asked on 30 December 2026; the answer and the resulting plan are recorded below when they come.

**Owner decision (30 December 2026): the hybrid.** Build everything that cannot conflict with any open pull request now — all of `src/toolkit/**` (new files) and the `src/measure/**` bearing edits (§5's list minus `src/map/MapCanvas.tsx`; verified no open PR touches them) — with the full unit gates per phase. Defer only the single `MapCanvas.tsx` integration (render `<MapToolkit>` after `MeasureTools` + widen the `onClick`/`onMouseMove`/`HoverAtPointer` early returns) and the e2e gates that need the bar mounted, until PR #61 merges; then `git merge origin/main`, re-verify against the post-#61 `MapCanvas.tsx`, add `tests/e2e/toolkit.e2e.ts`, and release per §7 step 6. Two integration-time consequences of #61 to re-check after the merge: (1) #61 replaces the station/landmark/shopping/street DOM label overlays with native MapLibre symbols, so `collectScene`'s OVERLAY_LABELS set must be re-verified against the merged DOM (labels that became canvas-painted are already inside the PNG capture; missing DOM classes simply contribute nothing); (2) the corridor/profile drawings and the bar must be smoke-tested against the restructured render tree.

**Baseline before any build (this session):** `npm run lint` clean; `npm test` 77 files / 1,124 passed + 2 skipped; `npm run build` OK — MapCanvas JS 302.89 KB gzip, MapCanvas CSS 11,449 B gzip (77,067 B raw). The chunk-delta budget (≤20 KB gzip) is measured against these numbers at integration time, when the toolkit actually joins the map chunk; per-phase source sizes are recorded below meanwhile.

## Phase 1 — the bar, readout and scale — built (30 December 2026, hybrid part 1)

All new code in `src/toolkit/`; **no existing file touched** (`git diff --stat origin/main...HEAD` lists only `src/toolkit/` and this file). The MapCanvas render is deferred per the owner's hybrid decision above.

| File | What it is |
|---|---|
| `mg94.ts` | Snyder's transverse Mercator forward on GRS80 (k0 0.9996, CM per zone, FE 500 000, FN 10 000 000), `mgaZone` = floor((lng+180)/6)+1, `formatMga94` with the measure grouping. Hits the §6 vectors within 0.5 m (they are whole-metre roundings). |
| `scale.ts` | The 1-2-5 bar chooser (largest distance ≤140 px; the ≥56 px minimum is structural — no ladder gap exceeds the 140/56 = 2.5 window ratio, proven by test across z8–z16 at Melbourne's latitude) and the RF `N = m_per_px × 96 / 0.0254`, two significant figures. |
| `store.ts` | `useToolkit` (zustand, memory only): activeTool, coordinateFormat, corridor/profile line state (drawings persist across tool switches, §3.2), exportOpen, announcements. `toggleTool` calls `useMeasure.getState().turnOff()` per §3.2's letter. |
| `strings.ts` | `tk()` with all phases' keys (corridor/export/elevation strings land with their phases). |
| `keyboard.ts` | `decideToolkitKey` in the measure `decideKey` pattern; reuses `classifyTarget`/`isFocusVisible` from measure (imported, not copied). No Space binding → no focus-visible rule. |
| `readout.tsx` | `CoordinateReadout` + `formatDd`/`formatPosition`: rAF-gated single DOM write per frame, cursor on fine pointers / centre on coarse, mouseout → centre, immediate rewrite on format change, no aria-live. |
| `ScaleBar.tsx` | Two-segment 1-2-5 bar + label; `metresPerPixel` = haversine(unproject([0,0]), unproject([100,0]))/100; DOM writes through `useOverlayUpdate` (move is already frame-aligned — the same one-write-per-frame gate). |
| `ToolkitBar.tsx` | `MapToolkit` (default export, the §5 props signature): the `.toolkit-ui` wrapper (pointer-events none, z-index 3), the `<fieldset>` bar with visually-hidden legend, the measure-store subscription that deactivates the toolkit's tool when a measure tool activates (drawing kept). Tool buttons and cards come with phases 3–5. |
| `toolkit.css` | The bar (bottom 12px desktop / 110px phones, two rows on phones), readout, format toggle, scale bar; the phone rule `body:has(.u-sheet[data-expanded="true"]) .toolkit-ui { display:none }` hides the bar while the sheet is expanded — the sheet's state lives in Home's React state, so CSS `:has()` is the one route that needs no prop plumbing across the tree (scoped to ≤768px so a stale expanded flag can never hide the desktop bar). |

Tests beside the code: 34 so far (mg94 §6 vectors incl. CM easting = 500 000 exactly and the zone-boundary rows; scale §6 worked rows incl. the 56–140 px window across the whole zoom range and the 1-2-5-only invariant; readout rAF/cursor/centre/coarse/toggle/no-live-region; ScaleBar wiring).

**Gates:** `npm run lint` clean; `npm test` 81 files / 1,158 passed + 2 skipped (was 77/1,124); `npm run build` OK; lane-check OK. **Chunk delta: 0** — the MapCanvas chunk hash is byte-identical to baseline (the toolkit joins the bundle only at the MapCanvas integration). Phase-1 source: ~12.9 KB gzip raw (mg94 1.6 + scale 1.2 + store 2.6 + strings 1.3 + keyboard 0.9 + readout 1.8 + ScaleBar 1.0 + ToolkitBar 0.9 + css 1.6), which minifies well under that before tree-shaking — the real delta is measured at integration. The phase's e2e (bar visible at both viewports, no overlap) waits for the MapCanvas render with the other e2e gates.

## Phase 2 — bearings — built and e2e-gated (30 December 2026, hybrid part 1)

The §5 measure-file edits only; no other existing file touched.

- `src/measure/geodesy.ts` — `initialBearing` (the §4.1 atan2 great-circle azimuth, normalised 0–360) and `compass16` (the 16-point abbreviation, `round(deg/22.5) % 16`). The §6 vectors pass to ±0.005°, including the 90.30° along-parallel row that catches a rhumb-line implementation.
- `src/measure/layout.ts` — `segmentLabels` gains an optional third `bearings` parameter; the `bearing` key is **present only when bearings were passed**, so the original two-argument output shape (and the existing `toEqual` assertions) is byte-identical. New `segmentLabelText` composes the pill: `1.24 km · 344° NNW` (distance, middot, integer degrees, compass).
- `src/measure/strings.ts` — `measure.segment` ("{distance} · {bearing}") and `measure.bearing` ("{deg}° {compass}").
- `src/measure/MeasureOverlay.tsx` — `buildScene` computes per-segment bearings (distance and area both) and the pill renders `segmentLabelText`. The 48 px show/hide rule, the total pill and the card are untouched.
- Interpretation, recorded: §4.1 says "degrees true as a 3-digit integer" but §6's display rows and §8's done-check show `0° N` / `90° E` — the vectors win, degrees are **not zero-padded**.
- One existing assertion amended, unavoidably: `strings.test.ts`'s exact-key-list test gained the two new keys (its intent — the table holds exactly the keys the code uses — is unchanged; there is no way to add spec-mandated strings without listing them). Every other existing assertion passed untouched.
- **Degrees display**: `Math.round(bearing) % 360` (359.7° shows `0° N`); the compass index uses the unrounded bearing.

**Gates:** `npm run lint` clean; `npm test` 81 files / 1,173 passed + 2 skipped (+15); `npm run build` OK — MapCanvas JS 302.89 → **303.12 KB gzip (+0.23)**, CSS unchanged; `npx playwright test tests/e2e/measure.e2e.ts --project=chromium-desktop --project=chromium-phone`: **14/14 passed, true exit 0** — the 12 pre-existing measure tests green with the bearing pill live, plus the new meridian test (`· 180° S`, and a second eastward segment's compass form) on both viewports. (Playwright's chromium had to be installed in the fresh sandbox first; the first run's "passed" tail hid a missing-executable failure — the piped-exit house rule caught it.)

## Phase 3 — the corridor buffer — built (30 December 2026, hybrid part 1)

All new code in `src/toolkit/` — no existing file touched.

| File | What it is |
|---|---|
| `corridor.ts` | `corridorRing(points, width)`: every offset is `destinationPoint(vertex, bearing ± 90°, width)` (bevel joins — both the incoming and outgoing offsets at interior vertices), round caps as 16-segment arcs, one closed ring. **The end cap must sweep decreasing angles through the direction of travel** — the first draft swept it through the back, carving the start cap's area out again and landing exactly the 200 000 m² strip; the §6 area gate caught it. |
| `CorridorTool.tsx` | The card (centred above the bar): width `<select>` (50 m…2 km, the circles pattern), Wider/Narrower step buttons, Undo, Done, ×; `describeCorridor` gives length + area (formatDistance/formatArea) for the card and the live region. |
| `ToolkitBar.tsx` (grown) | The corridor button (`CorridorGlyph`, aria-pressed), the SVG drawing overlay (`buildToolkitScene`, pure + exported: ring with evenodd teal fill, dashed navy centerline, dots and crosshair while active), and the full map bridge in the MeasureTools pattern: `makeToolkitTap` (add/move/finish with the measure `layout.ts` rules imported), the window capture-phase keyboard (`decideToolkitKey`), double-click zoom off through `map.getMap()`, the shared `is-measuring` container class, canvas focus tracking. Cards sit in a `.toolkit-stack` flex column above the bar — the card rides the bar's real height however the bar wraps. |
| `toolkit.css` (grown) | The stack, the tool button (44 px), the overlay drawings (corridor fill teal 12 % + evenodd, dashed centerline, profile line), the card in the measure card's language, the phone row layout (row 2 wraps further rather than reaching the zoom column; the stack stays clear of the zoom column with `max-inline-size: calc(100% − 80px)`). Every control is 44 px per §3.1 — the format toggle grew from 28 px to 44 px with this phase. |
| `store.ts` | (from Phase 1, exercised now) `toggleTool` calls the measure `turnOff()` per §3.2's letter; drawings persist across tool switches; width steps clamped. |

Store interpretation recorded: pressing the active tool's button again = × = Esc (drawing removed); a measure tool activating = `deactivate()` (drawing kept, card hidden, dots hidden); re-activating keeps the existing drawing and width (the measure toggle rule). The toolkit has no Clear-all of its own — a corridor left by a measure takeover is removed by re-activating corridor and pressing × (the measure Clear-all clears measure drawings only, per its own spec).

Tests beside the code: 45 new (corridor §6 closed form incl. the 250 m row and a bend; store 16; ToolkitBar 17 incl. the §3.2 coordination both ways, Esc/×, taps, widths, keyboard; keyboard 6). The fakeMap's canvas is attached to `document.body` in the test setup — the measure tests' own trick; without it jsdom's `focus()` is a no-op and the map-focused Enter test lies.

**Gates:** `npm run lint` clean; `npm test` 85 files / 1,218 passed + 2 skipped (+45); `npm run build` OK — MapCanvas chunk unchanged at 303.12 KB gzip (still awaiting the MapCanvas integration); lane-check OK. The phase's e2e (draw, change width, area text, Esc leaves nothing) is deferred to the integration round with the other mounted-bar gates.

## Phase 4 — export: PNG, SVG and print — built (30 December 2026, hybrid part 1)

All new code in `src/toolkit/export/` plus ToolkitBar/toolkit.css growth; no existing file touched.

| File | What it is |
|---|---|
| `export/scene.ts` | `collectScene` (pure, jsdom-tested): the captured canvas data URL + every visible label from the OVERLAY_LABELS selectors (rect relative to the canvas, computed font/weight/colour, text; display:none / visibility:hidden / opacity < 0.1 / empty-box labels skipped) + the drawings rebuilt from the stores — `buildScene` from MeasureOverlay (rings, fill, line, dots, segment pills with bearings via `segmentLabelText`, the total) and the corridor ring/profile line — with explicit hex attributes (the CSS tokens' values: teal `#1f7a8c`, navy `#4a5f73`) + the footer. `buildFooter` is shared with the print header: title (the selected suburb's name, else "Metropolitan Melbourne"), the date, `≈ 1:N` two significant figures from the honest m/px, the view centre in the current format, the `credits` prop verbatim + "Map data © OpenStreetMap contributors". |
| `export/compose-png.ts` | The offscreen-canvas composer at device-pixel resolution (labels' rects scaled by DPR, each with its own computed font, drawing texts with the white halo via strokeText); `footerHeight`/`wrapText` handle the credits paragraph verbatim — the band grows past the ~56 px minimum to fit every line (the live credits line is ~1 500 chars; clipping it would break "verbatim"). |
| `export/compose-svg.ts` | The same scene as an SVG document in CSS pixels: the PNG in `<image>`, labels as `<text>` with their fonts, drawings as `<path>` with explicit stroke/fill, XML-escaped text, the footer band. Pure string building. |
| `ToolkitBar.tsx` (grown) | `captureCanvas` (§4.3's `triggerRepaint` → `once("render")` → `toDataURL`, through `getMap()`), `downloadBlob` (the blob anchor), `exportFilename` (`urbanica-<suburb\|map>-YYYYMMDD.ext`, slugged), the Export button (aria-expanded disclosure — the card's three actions are one-shot buttons, no aria-pressed anywhere in it) and the print header block, filled imperatively at print time (the component re-renders on nothing per move, so the header must be written when Print is pressed). A failed capture or compose announces "Export failed" honestly. |
| `toolkit.css` (grown) | The print block (§4.3): `@media print` hides the chrome — header (with search), panel, sheet, legend, zoom buttons, both toolbars' buttons (`.measure-toolbar`/`.measure-card` and the whole `.toolkit-stack`), the attribution control (one `!important`, ignored with justification: it must beat the lazily-loaded MapLibre stylesheet) — and shows the print header over the map's top edge, where the screen chrome sat. The drawings print (both overlays stay). |

The preserveDrawingBuffer fallback (§4.3's CI contingency) is NOT added: the capture path is exactly the spec's letter, and whether any CI engine needs the fallback is only knowable from the PR's six-engine run — add it then if required, per the spec.

Tests beside the code: 16 new (scene 11: labels gathered/hidden-skipped/all-selectors, drawings from both stores, the footer's every field incl. the RF's honest 1:420,000 on the fake projection and the fallback title; composeSvg's document shape, escaping, explicit attributes, size; exportFilename's slug and fallback; the component's export card 5: open/close, one-shot-ness, the SVG path end-to-end with a stubbed capture, the honest failure announcement, print filling the header and calling window.print). jsdom cannot run canvas 2D or Image.decode, so the PNG composer itself is e2e-only, per the spec's "unit tests on collectScene and the SVG string".

**Gates:** `npm run lint` clean; `npm test` 86 files / 1,234 passed + 2 skipped (+16); `npm run build` OK — MapCanvas chunk unchanged at 303.12 KB gzip (the integration has not happened). The phase's e2e (download events with the right names, `emulateMedia print`, both viewports by hand) is deferred to the integration round.

## Phase 5 — the elevation profile — built (30 December 2026, hybrid part 1)

All new code in `src/toolkit/elevation/` plus ToolkitBar/toolkit.css growth; no existing file touched.

| File | What it is |
|---|---|
| `elevation/tiles.ts` | The terrarium client: `profileZoom` (z13 under 20 km, z12 at/above), `tilesForLine` (the line's bbox, deduplicated, row-major, capped at MAX_TILES = 24), `decodeTerrarium` (R·256 + G + B/256 − 32768, pure — the §6 vectors are tests), `fetchTile`/`fetchTiles` (fetch → createImageBitmap → canvas 2D → decode, through the session `Map` cache). Browser-only plumbing; jsdom tests cover the decode and the tile maths. `tileOf` puts the CBD in the spec's verified tiles 12/3697/2513 and 13/7394/5026. |
| `elevation/profile.ts` | `sampleStep` (min(30 m, length/200)), `elevationAt` (bilinear between tile pixels, clamped at tile edges — the seam is under a metre at a 30 m step), `pointAtDistance` (linear along the path by great-circle distance), `sampleProfile` (every step plus the line's end; samples no tile covers are dropped — an empty set is "unavailable", never partial), `profileStats` (distance, min, max, ascent, descent; bathymetry stays negative), and `buildProfile` (the pipeline: zoom → cap check → fetch → sample → stats; every failure is "unavailable"). |
| `elevation/Chart.tsx` | The profile card: the drawing controls (help, Undo, Done, ×) while unfinished, then the fetched state — the SVG chart (viewBox 280×120, X cumulative distance, Y elevation, min/max gridlines with labels, the navy polyline), the stats row, the attribution "Terrain: Mapzen terrarium tiles via AWS Open Data", "Elevation data unavailable" + Retry, or "Line too long for the profile". `describeProfile` feeds the live region. |
| `ToolkitBar.tsx` (grown) | The elevation button (`ElevationGlyph`), the card, and the fetch effect: a finished line with status "drawing" fires `buildProfile` once; the staleness guard is the **points array's identity** (the status updates replace the state object but keep the array — the first draft guarded on the object and dropped every result of its own fetch, and a cleanup `live` flag cancelled the fetch on the effect's own "loading" re-run; both caught by the component tests). Retry returns the status to "drawing" and the effect refires. |
| `toolkit.css` (grown) | The chart (full-width ≤280 px on cards), gridlines, labels, the stats row with tabular numerals, the attribution line. |

Tests beside the code: 33 new (tiles 12: the three §6 decode vectors, the CBD tile rows, the bbox gathering and the >24-tile refusal; profile 11: the step rule, bilinear reads, the path interpolation, sampling with the end, the coverage gap, the stats incl. bathymetry; Chart component 10: the drawing phase, the ready chart with recomputed stats, unavailable + Retry landing on the second fetch, tooLong, the stale-fetch drop, and that a failure never touches the map or the other tools). The fetch pipeline is mocked at `buildProfile`; the live endpoint behaviour is the e2e's business (chart or the honest message, no hang, no page error — deferred to the integration round with the other mounted gates).

**Gates:** `npm run lint` clean; `npm test` 89 files / 1,262 passed + 2 skipped (+28 over Phases 4+5's own count, 123 of them in `src/toolkit/`); `tsc --noEmit` OK; `npm run build` OK — MapCanvas chunk unchanged at 303.12 KB gzip.

## Main moved; merged — 30 December 2026 (after Phase 5)

`origin/main` advanced `8d7c253b` → `fd37064b` (PRs #104 and #107: sidebar/legend overflow fixes; then the council-selection round: the picked council in blue, `src/map/CouncilSelection.tsx`, `MapCanvas.tsx` +13/−1). `git merge origin/main` — no conflicts (this branch has never touched a file outside `src/toolkit/` + the §5 measure list). PR #61 remains **open** (still changing `MapCanvas.tsx` at `d15acecf`), so per the owner's hybrid decision the MapCanvas render and the e2e stay deferred.

The merged tree re-gated: `npm run lint` clean; `npm test` 89 files / 1,264 passed + 2 skipped; `npm run build` OK — MapCanvas JS 303.32 KB gzip, CSS 11.63 KB (main's council work, the new pre-integration baseline); `npx playwright test tests/e2e/measure.e2e.ts` both chromium projects **14/14, true exit 0** — the council-selection overlay does not disturb the measure tools. Main's MapCanvas change is orthogonal to the toolkit's integration points (the `MeasureTools` render, the `onClick`/`onMouseMove` early returns and `HoverAtPointer` are untouched; a `CouncilSelection` sibling and a `phone` flag in `buildStyle` were added).

Budget projection ahead of integration: `src/toolkit/`'s shipped sources total ~38 KB gzip *raw* (ToolkitBar 7.0, scene 3.4, css 3.4, store 2.6, profile 2.4, Chart 2.3, tiles 2.2, compose-png 1.9, the rest under 1.8 each). That number is pre-minification — the sources are comment-heavy, and Phase 2's bearing edits (~2 KB of source) landed as +0.23 KB on the chunk — so the honest expectation is well under the 20 KB gate. The measured delta is recorded after the MapCanvas integration, per the budget rule.

**State of the round:** Phases 1–5 built, gated and pushed (`a8596bc1` phase 1 → `5cd93fde` bearings → `00c3320a` corridor → `8f79d924` export → `5897e83a` elevation, plus this merge). 123 unit/component tests in `src/toolkit/`, the measure suite's 14 e2e green with the bearing pill live. What remains, all gated on PR #61 merging: the one `MapCanvas.tsx` integration (render `<MapToolkit credits={credits} suburbs={data.suburbs} />` after `MeasureTools`; widen the `onClick`/`onMouseMove`/`HoverAtPointer` early returns to `useToolkit.getState().activeTool`), `tests/e2e/toolkit.e2e.ts` (SPEC §7's per-phase e2e gates: bar visible at both viewports, format toggle, scale form, no overlap; corridor draw/width/Esc; export download events + print media; elevation chart-or-message with attribution), the chunk-delta measurement, the six-engine PR, the merge with a merge commit, the deploy watch, the live check on https://urbanica.urbanica.workers.dev and up to six screenshots under `docs/features/toolkit/evidence/`.

## Gate re-run (§7), session 2 — 31 December 2026: TRIPPED on PR #116

`git fetch --prune`; `origin/main` advanced `fd37064b` → `ccd89c84` (PR #118, landmarks-mvp). Four pull requests open; the local merge-base diff (`git diff --stat origin/main...origin/<branch> -- src/map/MapCanvas.tsx src/measure src/toolkit`), never the API's PR-files listing:

| PR | branch → base | guarded files |
|---|---|---|
| #119 | agent/landmarks-smaller-animated → main | clear (6 files, +199/−21: landmarks visuals, an e2e, and a manual-dispatch one-off workflow that deletes the old `urbanica` worker — hard-guarded to that name) |
| #116 | feature/round4-newcomer-layer → main | **changes `src/map/MapCanvas.tsx` +11/−1** (29 files, +2,169/−11 total; nothing else in the guarded set) |
| #111 | agent/c-ui-shell → integration/map-detail | clear (base already merged via #61) |
| #88 | feature/agent-workflow-kit → main | clear |

**The gate is tripped on the same PR as at the session-1 close.** Per SPEC §7 and the owner's standing rule the integration is not started; the owner is asked. Facts for the decision:

- #116's `MapCanvas.tsx` changes are **additive, four small hunks**: `emptyDetailLazy` gains a `newcomer` field (~line 82), an `onNewcomer` callback (~138), `newcomer: lazy.newcomer` into the style data (~195), `<DetailLoader>` gains the `onNewcomer` prop (~293). Not a restructure — nothing like #61's +116/−68.
- **Hunk overlap with the §5 integration points: none.** The integration touches the imports (~46), the `activeTool` subscription area (~126), the `onClick`/`onMouseMove` early returns (~212/232), the `<MeasureTools>` render (~332, where `<MapToolkit>` renders after it) and `HoverAtPointer`'s guard (~345). The closest pair is #116's `<DetailLoader>` hunk (~293) and the `<MeasureTools>` render (~332) — 39 lines apart, far outside any conflict window; git auto-merges non-overlapping hunks in either merge order.
- #116 state: `mergeable: true`, `mergeable_state: unstable` (checks failing or pending), updated 2026-12-31 01:07 UTC — an active round. It touches nothing under `src/measure/` (no `src/toolkit/` exists on main).
- The two `MapToolkit` props are verified present on current main's `MapCanvas.tsx`: `credits` (a prop since #86's attribution round) and `data.suburbs` (rendered today at lines 268–332).

**Deploy address change (owner decision 2026-12-31, recorded in PR #119's workflow comment): `wrangler.jsonc` on main names the worker `melbourne` — CI deploys to https://melbourne.urbanica.workers.dev**, and the old https://urbanica.urbanica.workers.dev worker is being deleted (PR #119's manual-dispatch workflow, guarded to the old name only). SPEC §7 step 6's live check and every reference below use the melbourne address from here on.

**Owner decision (31 December 2026): proceed now.** Asked with the facts above (the same ask the standing rule mandates); the owner chose to proceed with the integration on the current tree rather than wait for #116 — accepting that #116's additive, non-overlapping hunks will auto-merge with ours in whichever order the two PRs land (and that any surprise lands as a small, contained conflict, not a restructure). Recorded per the contract before any integration edit.

## How to resume (for a fresh session — updated at the session-1 close, see FINALIZATION.md)

**PR #61 has merged** — the hybrid's blocker is gone. Phases 1–5 are built, gated and pushed through `26e5f09d`; what remains is the integration + e2e + release round (SPEC §7 step 6, §8's checklist). The full session record is `docs/features/toolkit/FINALIZATION.md` beside this file.

1. `git fetch --prune`; re-run the §7 gate: for every open pull request, `git diff --stat origin/main...origin/<branch> -- src/map/MapCanvas.tsx src/measure src/toolkit` — **the local merge-base diff, never the GitHub API's PR-files listing** (it caps at 3,000 files; that false negative cost this round its first gate, see the top of this file). At the close of session 1, PR #116 (`feature/round4-newcomer-layer`) was touching `MapCanvas.tsx` +11/−1; if it is still open and touching the file, record it here and ask the owner — never improvise past the contract.
2. `git merge origin/main` (never rebase, never force-push, never push to main). The post-#61 `MapCanvas.tsx` keeps every integration point: the `MeasureTools` import/render, the `useMeasure((s) => s.activeTool)` subscription, the `onMouseMove`/`onClick` early returns and `HoverAtPointer` (verified on `origin/main` at the close of session 1; also `src/measure/measure.css` gained a benign landmark-marker pass-through under `is-measuring`).
3. The §5 `MapCanvas.tsx` integration: render `<MapToolkit credits={credits} suburbs={data.suburbs} />` (default export from `../toolkit/ToolkitBar`) after `MeasureTools`; widen the `onClick`/`onMouseMove` early returns and `HoverAtPointer`'s registration guard to also check `useToolkit((s) => s.activeTool)`.
4. Add `tests/e2e/toolkit.e2e.ts` — §7's per-phase e2e gates (bar visible at both viewports, format toggle, scale label form, no overlap with legend/zoom/sheet; corridor draw/width/area/Esc; export download events with `urbanica-<suburb|map>-YYYYMMDD` names + `page.emulateMedia({media:"print"})` hides the chrome; elevation chart-or-unavailable-message with the terrain attribution, no hang, no page error). Run it on both chromium projects locally (WebKit and Firefox cannot launch in this sandbox); all six run in CI on the PR.
5. Measure the chunk delta (baseline on the tree merged with main: MapCanvas JS 303.32 KB gzip, CSS 11.63 KB gzip; budget ≤20 KB gzip added) and record it here.
6. Release per §7 step 6: PR into `main`, every check green on all six browser projects on a branch up to date with `main`, merge with a merge commit, watch the deploy to https://urbanica.urbanica.workers.dev, drive a real browser through every tool (the measure round's 12-live-check pattern), save up to six screenshots under `docs/features/toolkit/evidence/`, tick §8.
