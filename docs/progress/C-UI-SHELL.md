# Agent C — Interface: overlay layer control, credits and colour variables

Branch `agent/c-ui-shell` · worktree `worktrees/c-ui-shell` · base: Session 0 tip `b46c6d3` (`integration/map-detail`). Report format: `orchestrator/AGENT-RULES.md` §6.

## Session 1 (2026-12-30) — AGENT C — DONE (session-1 scope; detail-band visual recheck pending Agent B's layers)

### 1. Status

**AGENT C — DONE** for the parallel-safe session-1 scope: the overlay layer control (all seven contract groups, the bus sub-toggle, the shopping symbol list, per-device persistence), the credits naming DTP GTFS and the OSM detail set, the contract §7 colours as CSS variables, the methodology paragraph, and panel/sheet/search/header checks at both viewports over the base map. Deferred by design (session 2, spec §5): the same checks over Agent B's real detail layers once they reach the integration branch, and the exact-zoom-15 capture (see §10).

### 2. Base / branch / worktree

Base `b46c6d3`; branch `agent/c-ui-shell`; worktree `/home/z/projects/draft-51f2fd8d-b21e-4613-8d0d-76bc63615246/Urbanica/worktrees/c-ui-shell`. Lane paths only (`src/design/**`, `src/features/**`, `src/i18n/**`, `src/app/**`, this file, `docs/progress/evidence/C-UI-SHELL/`). `src/core/store.ts` read, never edited (all seven overlay flags were already there — no REQUEST needed).

### 3. Files created / modified

Created: `src/design/icons/Icon.tsx`, `src/design/icons/registry.ts`, `src/design/icons/icons.css` (the icon-system foundation, API-identical to the unmerged `agent/c-icon-system` branch plus seven layer-control glyphs), `src/design/tokens.test.ts`, `src/features/LayerControl.tsx`, `src/features/LayerSwatches.tsx`, `src/features/layerControl.test.tsx`, evidence PNGs (7 files, `docs/progress/evidence/C-UI-SHELL/s1-*`).
Modified: `src/design/tokens.css` (the `--u-detail-*` colour variables), `src/design/ui.css` (layer-control styles + swatch styles), `src/features/ScopeCard.tsx` (mounts the control above the coverage key), `src/features/Credits.tsx` (+ the GTFS line), `src/features/Methodology.tsx` (+ the data-source paragraph), `src/features/useCompactPanel.ts` (+ `usePhoneLayout`), `src/i18n/en.ts` (layers.*, credits rewording, methodology.detail), `src/features/preview.test.tsx` (credit-count 6→7 with the new line asserted), `src/features/methodology.test.tsx` (+ the paragraph).

### 4. Summary and decisions

- **Layer control** (`src/features/LayerControl.tsx`, CONTRACTS-DETAIL §9): one row per group in the contract's order — Streets & roads, Public transport (containing the Bus routes sub-toggle), Affordable shopping (with market / fruit and vegetable shop / discount chain / supermarket / op shop), Landmarks, Parks, Taxi ranks. Each row is a real `input[type=checkbox]` wrapped in its label (native `aria-checked`, keyboard-operable, the whole row a ≥44 px target), writes `setOverlay` from the Session-0 store, and carries its 20 px Tabler icon plus a swatch in the contract colours (`LayerSwatches.tsx`): the road hierarchy (freeway/street/footpath composite), rail+tram+station, the bus line at its 55 % opacity, the two shopping dot classes, the brand-logo tile (owner decision: chains draw their own logo — the tile is the stand-in, the note says so), the landmark dot, the small-park green, the yellow taxi dot with dark outline.
- **Bus sub-toggle**: nested inside the transit row; while transit is off it renders disabled and shows the effective state (the stored choice survives, so re-enabling transit restores the bus routes) — see REQUEST C-2 for the visibility semantics Agent B should apply.
- **Collapsible**: the control is a disclosure inside the scope card, open by default on tall desktop windows, collapsed to its one title row on the compact panel (≤880 px tall, `useCompactPanel`) and on phones (`usePhoneLayout`, the 768 px sheet breakpoint) — my reading of "collapses to the legend's current footprint on a phone", documented in the component.
- **Off state**: a group's icon and swatch dim to 40 % (a 160 ms transition the global reduced-motion rule in tokens.css disables); the label keeps full contrast.
- **Icons**: first Tabler glyphs in the app. `src/design/icons/` mirrors the unmerged `agent/c-icon-system` branch byte-for-byte (wrapper, tokens, first ten registry keys) so the branches merge cleanly; appended: `roads` (IconRoad), `publicTransport` (IconTrain), `busRoute` (IconBus), `affordableShopping` (IconShoppingBag), `landmark` (IconStar), `parks` (IconTrees), `taxiRank` (**IconCar** — the pinned `@tabler/icons-react` 3.63.0 ships no taxi glyph; verified no export matching /taxi|cab/i; substitution recorded in registry.ts. "tree" → IconTrees follows docs/ICON-SYSTEM-SPEC.md §4).
- **Colour variables**: the contract §7 colours land in `tokens.css` as `--u-detail-*` (list in REQUEST C-1); swatches read them, so legend and B's map share one source. The small-park green `#d9edcf` is my "one step lighter than the Vicmap park green (#cfe6c4)" starting value for B to calibrate.
- **Credits**: `credits.transit` ("Public transport lines: Department of Transport and Planning (GTFS Schedule), CC BY 4.0") added; `credits.osm` reworded to "Stops, roads, parks, shops and landmarks: © OpenStreetMap contributors, Open Database Licence (ODbL)" (replaces the CBD-only "streets, stations, landmarks and bays" wording); the one-line summary now names all three sources; the Vicmap lines are untouched.
- **Methodology**: one paragraph — OSM-built tiles for street/park/landmark/shop detail, DTP GTFS for the lines, "rerun about four times a year" (spec §8's quarterly refresh).
- **Tests** (mine, never weakened): `layerControl.test.tsx` (9 tests: rows/labels/order, real labelled checkboxes, store+localStorage writes and restore, the bus sub-toggle's parent-following, the shopping symbols incl. two logo tiles and three dots, disclosure defaults per viewport incl. a compact-panel case, keyboard path); `tokens.test.ts` (21 contract colours pinned to §7 values); methodology and preview tests extended for the new copy. Note: jsdom's `matchMedia` really evaluates queries (its viewport is 1024×768, which matches the compact query) — the tests stub it explicitly.

### 5. Commands run and results (this sandbox, 2 CPUs)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 215 files, 0 errors, 0 warnings (4 `noDescendingSpecificity` warnings I introduced were fixed by selector reordering) |
| `npm test` | exit 0 — 57 files, **756 passed, 2 skipped** (baseline 724 passed; +32: 10 layer-control, 21 token, 1 methodology) |
| `npm run build` | exit 0 — `index-BZQ7DSNO.js` 457.34 kB (base `b46c6d3`: 445.64 kB — **+11.7 kB**, 7 Tabler glyphs + control + strings; the whole Tabler package would be far larger: tree-shaking works), CSS 24.88 kB (base 20.17 kB), `MapCanvas` chunk unchanged at 1,094.96 kB |
| `node scripts/e2e/serve.mjs --port 4175` + Playwright Chromium | visual checks below; server killed after |

### 6. Evidence (docs/progress/evidence/C-UI-SHELL/, commit `adabf0e`)

`s1-1280x800-cbd-locality-layers-open-adabf0e.png` (205 KB), `s1-1280x800-cbd-locality-off-state-adabf0e.png` (210 KB), `s1-1280x800-cbd-transition-panel-adabf0e.png` (338 KB, clipped to 1000 px — the full-width frame was 459 KB, over the cap), `s1-1280x800-footscray-locality-panel-adabf0e.png` (135 KB), `s1-390x844-cbd-locality-sheet-layers-adabf0e.png` (59 KB), `s1-390x844-cbd-transition-sheet-adabf0e.png` (81 KB), `s1-390x844-footscray-locality-sheet-adabf0e.png` (149 KB).

Measured in-page (Playwright, real Chromium, public interfaces only — search box, zoom buttons, disclosures):

- **44 px targets PASS** at both viewports: 7 toggle rows, minimum row height 44 px; checkbox 18×18; search input 420×44; logo 44 px tall (desktop 1280×800 and phone 390×844, sheet expanded).
- **Contrast PASS**: `.u-layer-name` #1d1d1f on the panel 16.83:1; `.u-layer-kind` #6e6e73 5.07:1 (AA 4.5).
- **Persistence PASS**: untick streets+taxi → `localStorage["urbanica.overlays.v1"]` written → reload → both still unticked.
- **Bus sub-toggle PASS**: transit off → bus input disabled and unchecked while its stored flag survives; transit on → bus restored.
- **Zoom bands reached through the public controls**: the Melbourne/Footscray selection flights land in the locality band (≈12.5); three ±1.0 zoom steps reach the transition band (desktop) — the round's "zoom 12.5" checks ran there. See §10 for the zoom-15 gap.

### 7. Sources

Not applicable (interface lane). The credited sources are the contract's: DTP GTFS Schedule (CC BY 4.0), OpenStreetMap contributors (ODbL), Vicmap lines as before.

### 8. Commits and PR

Commits `adabf0e` (implementation + tests) and `766273a` (this report) on `agent/c-ui-shell`; **PR #69** against `integration/map-detail`: https://github.com/assadigit/Urbanica/pull/69

### 9. REQUESTs

- **REQUEST C-1 (Agent B — colour tokens).** `src/design/tokens.css` now publishes the contract §7 colours as CSS variables; please read or mirror them (the existing `style.test.ts` mirror pattern) so the GL paint expressions and the legend swatches cannot drift: `--u-detail-freeway-casing #d9d4c9`, `--u-detail-arterial-casing #dedad2`, `--u-detail-street-casing #e3e1dc`, `--u-detail-road-line #ffffff`, `--u-detail-lane #e8e6e2`, `--u-detail-footpath #d8d6d2`, `--u-detail-rail #9a968f`, `--u-detail-tram-track #c47a5a`, `--u-detail-tram-line #00754a`, `--u-detail-bus-line #e87722`, `--u-detail-station #1d1d1f`, `--u-detail-tram-stop #00754a`, `--u-detail-bus-stop #e87722`, `--u-detail-taxi #f2b705`, `--u-detail-shopping-owner #7a3ea1`, `--u-detail-shopping-other #b58ac9`, `--u-detail-landmark #5b6b7a`, `--u-detail-landmark-label #3f4247`, `--u-detail-road-name-major #7a7a78`, `--u-detail-road-name-minor #8b8b89`, `--u-detail-park-small #d9edcf` (a starting value — calibrate the small-park green and update the variable + `tokens.test.ts` together; train-line colours stay per-line from GTFS, V/Line dashed 4/3, so they have no variable).
- **REQUEST C-2 (Agent B — overlay application).** Apply `useOverlays` (src/core/store.ts) to the §9 layer lists with `setLayoutProperty`, lazy-load the transit files per group, and draw the two bus layers only while **`overlays.transit && overlays.bus`** (bus is a sub-toggle of public transport; my control disables the bus checkbox and shows the effective state while transit is off, and the stored choice survives). E's gate hooks, should E want them: `input[data-testid="overlay-<id>"]` (real checkboxes, `checked`/`disabled`), `.u-layer-row[data-overlay="<id>"][data-off]`, `data-parent-off` on the bus row.
- **REQUEST C-3 (Agent B or orchestrator — map attribution).** The static attribution line in `src/map/MapView.tsx` (B-owned, outside my paths) still reads "Streets, stations, landmarks and bays: © OpenStreetMap contributors (ODbL)" with no GTFS credit. Proposed: append " · Public transport lines: Department of Transport and Planning (GTFS Schedule), CC BY 4.0" and reword the OSM segment to "Stops, roads, parks, shops and landmarks: © OpenStreetMap contributors (ODbL)" to match `src/i18n/en.ts` (`credits.transit` / `credits.osm`). My changes already cover the panel, the sheet, the suburb page and the summary line.

### 10. Risks, limitations, follow-ups

- **The zoom-15 capture is deferred.** The sandbox's GL renderer degraded mid-session: after ~13:00 local, fresh Playwright contexts stopped painting the MapLibre canvas (waitForFunction timed out at 90 s with "GPU stall due to ReadPixels" warnings; the page, data and DOM chrome all load). All seven screenshots and every measurement above were captured while the canvas painted normally, at the locality band (≈12.5, the selection flight's landing) and the transition band. The panel/sheet/target/contrast checks are zoom-independent DOM facts, so they hold at zoom 15; the visual *over-the-detail-map* recheck belongs to session 2 once Agent B's layers make z12.5 and z15 differ anyway.
- Only public controls can drive the camera (zoom buttons step ±1.0; no numeric zoom hook) — exact 12.5/15 targeting is E's measurement problem with B's layers merged; my bands are reported honestly.
- The control defaults collapsed on the compact panel (≤880 px tall windows, which includes 1280×800) and phones. If the owner prefers always-open on desktop, it is a one-line change in `LayerControl.tsx`.
- The shopping symbol list explains the two dot classes and the logo tiles but not every §2 zoom threshold (dot-from/label-from zooms) — the contract's §9 fixes the rows, not a per-symbol zoom table; raise with the orchestrator if more granularity is wanted.
- `agent/c-icon-system` (unmerged) owns the same `src/design/icons/` files; my copy is byte-identical for the shared parts, so the merge should be a trivial extension of the registry.

### 11. Next step for this lane (after A → B merge into `integration/map-detail`)

Merge `integration/map-detail` into `agent/c-ui-shell`, rebuild, and redo the panel/sheet checks over the real detail layers at zoom 12.5 and 15 over the CBD and Footscray at 1280×800 and 390×844 (the fixture area), with the overlay control open and groups toggled off — verifying the swatches against B's calibrated colours and filing any B-side findings as REQUESTs; then hand E the DOM hooks for the §7 overlay-control gate.

### Ready-to-paste prompt for the next session

> You are Agent C (interface) for Round 3 "map detail" of github.com/assadigit/Urbanica. Read `docs/map-detail-round/map-detail-pack/agents/AGENT-C-UI-SHELL.md`, `docs/progress/C-UI-SHELL.md` (your progress file — session 1 built the overlay layer control, credits, colour tokens and the icon foundation) and `orchestrator/CONTRACTS-DETAIL.md` §7 and §9. Work only in your worktree `worktrees/c-ui-shell` on branch `agent/c-ui-shell`; never run npm install; merge `origin/integration/map-detail` (never rebase, never force-push). Session 2 work: (1) merge, rebuild and re-run the panel, sheet, search and header checks at zoom 12.5 and 15 over the CBD and Footscray at 1280×800 and 390×844 now that Agent B's detail layers are on the integration branch — confirm the swatches match B's calibrated colours, filing REQUESTs for anything outside your paths (see REQUESTs C-1..C-3 in the progress file: token mirror, transit&&bus visibility, the MapView.tsx attribution line); (2) check nothing important is hidden behind a panel with the busier map and fix what is yours; (3) update docs/progress/C-UI-SHELL.md with measured results and screenshots under docs/progress/evidence/C-UI-SHELL/ (≤10 files, <400 KB each), commit, push, and open the pull request against `integration/map-detail` with the GitHub API (the `gh` CLI is not installed). End with the AGENT-RULES §6 session report as your final message (AGENT C — DONE or AGENT C — BLOCKED), and print the next session's ready-to-paste prompt.
