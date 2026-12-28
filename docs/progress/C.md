# Agent C — map

Session 1, 28 December 2026. Branch `lane/C-mapview`, PR #4 (MapView + layers) — merged by A as aa4d7e1.
Session 2, 28 December 2026. Same branch, follow-up PR #12 (real street tiles, opening camera retune, greedy label collision) — merged by A as a5dcd7d.
Session 3, 28 December 2026. Same branch (fast-forwarded to main), PR pending: stations layer (B's PR #11 data), the C-2 budget work (suburbs-first streaming + code-split MapCanvas + worker as a real asset), C-3 zoom-button target, C-4 attribution wording.

## Done

### Session 1
- `src/map/MapView.tsx` (contract entry point): loads datasets, builds the
  style, renders the map, wires pointer behaviour to the shared store.
  Opening view frames inner Melbourne (`inner: true` features) via
  fitBounds, maxZoom 11.5, phone padding keeps room for a bottom sheet.
  Hover previews, click locks, background click clears, double-click zooms
  (MapLibre default), Escape clears, zoom buttons (+ / −, 44 px,
  prefers-reduced-motion aware). Selection/hover flow only through
  `src/core/store.ts` and MapLibre `feature-state` (promoteId = suburbId).
- Layers in `src/layers/<id>/` per the SPEC: `suburbs` (land + faint
  outline + hover + selected pale-blue fill + blue outline, DOM name
  overlay), `water` (bay fill + river line + italic names), `parks`
  (soft green), `streets` (white casing + gray line, CBD +
  Southbank only). Drawing order: land → water → parks → hover/selected
  fills → streets → selected outline.
- Names are DOM overlays (no glyph server, no third-party tiles), fonts
  stay in the spec stack.
- Stand-in sample data inside `src/map/sample.ts` until B merges: 18
  inner-Melbourne suburbs (incl. `melbourne`, `carlton`, `southbank`),
  bay + river, 8 parks, 15 street lines. `data.ts` tries the real
  `DATA` paths first and falls back per dataset; attribution switches
  from "stand-in sample geometry" to the real credits (Vicmap / VEAC /
  OSM) when all real files load.
- 24 unit tests, all passing; verified in a real browser
  (Playwright/Chromium, dev and production build): 12/12 interaction
  checks; screenshots reviewed against the concept art.

### Session 2 (this session; built against B's data on lane/B-data, then
merged origin/main after PR #4 merged)
- **CI fix (PR #4 was red):** `src/map/worker.ts` now skips the blob-URL
  worker setup when `URL.createObjectURL` cannot mint object URLs
  (Vitest/jsdom) — `src/app/App.test.tsx` imported MapView and died in
  `setupMapLibreWorker`. jsdom has no WebGL, so no Map is ever built
  there. (Main also fixed the symptom differently via PR #5 by mocking
  MapView in the route test; the two fixes coexist — mine is defensive
  for any future jsdom import.)
- **B's real street tiles** (per B's REQUEST, metadata.json contract):
  `data.ts` reads `/data/streets/metadata.json`; valid metadata (layer,
  bounds, minzoom, maxzoom) switches streets to a **vector source**
  with `bounds` on the source so no tile outside the CBD box is ever
  requested (the SPA fallback answers unknown paths with 200 HTML);
  GeoJSON file candidates remain a legacy fallback, then the sample.
  Tile URL is made **absolute** from `window.location.origin` —
  MapLibre v6 fetches tiles from its worker and inside the blob-URL
  worker a relative URL throws "Failed to parse URL". New jsdom test
  covers the browser path (`data.url.test.ts`).
  Streets fade in from **zoom 14** now (was 12): the opening view is
  calmer and street detail arrives on zoom-in; B's tiles start at 13 so
  nothing is missing when the layer appears.
- **Opening view retuned for real data:** fitting all 35 inner suburbs
  naturally opens at ~z11.4 desktop / ~z10.8 phone with the whole metro
  and its outer labels in frame (VLM review of that state: "zoomed out
  too far"). `bounds.ts` gains `openingCamera()` — centre on the inner
  bbox, zoom = max(natural fit, floor **11.8 desktop / 12.0 phone**).
  react-map-gl needs `longitude/latitude`, not `center` (first wiring
  opened at z0). The floor keeps the inner set dominant without
  zooming out to the full metro; 72 unit tests cover it.
- **Label collision (was 112 labels/7 overlaps desktop, 98/39 phone at
  the old opening):** a greedy placement pass in `SuburbLabels` drops
  any label whose text would sit on an already-placed one (biggest
  polygon first, hover/selection always wins). Text sizes are measured
  once and cached (offsetWidth is 0 while display:none; the fonts.ready
  handler re-measures by un-hiding briefly). A label whose text would
  cross the viewport edge is hidden instead of clipped. The 26×12 px
  size threshold stays CONSTANT at every zoom — A's e2e gates expect a
  well-populated opening (>60 names desktop, ≥20 on a phone within the
  2.5 s budget), and the greedy pass, not zooming out, keeps the view
  calm. Result at the opening: **0 overlapping label pairs, 0 clipped
  text on both viewports** while keeping the count high.
- **Water labels:** anchors verified point-in-polygon against B's real
  geometry — the old Yarra anchor missed the river, the old bay anchor
  fell off-screen at the opening zoom. New anchors: Port Phillip Bay
  (144.945, -37.8475, over Hobsons Bay), Yarra River (144.957, -37.823).
  WaterLabels got the same viewport-edge rule and text-size caching.
- **Phone zoom buttons:** raised to bottom 84px — they sat on top of
  the expanded maplibre attribution (the ⓘ toggle was unclickable).
- **Verified against B's real data** (production build, Playwright):
  - **A's e2e suite (tests/e2e, landed via PR #8) passes on Chromium at
    both sizes** on this branch — 10/10 app gates: opening labels >60
    desktop, hover→select→Escape, zoom buttons, deep link, attribution.
    I ran the same suite on plain main as the baseline for comparison.
  - my own inspection (production build + vite preview): desktop
    z11.8 / phone z12.0 opening, 0 overlapping label pairs, no clipped
    text, hover/click/Escape on both viewports, double-click into the
    CBD loads street tiles (17 pbf desktop, 7 phone, all 200,
    **zero requests outside the CBD bounds box**)
  - attribution shows the real credits; with no /data it shows the
    stand-in credit and the map renders sample geometry
  - no page errors in any run; VLM review of screenshots: calm,
    readable, streets + Hoddle grid render in the CBD
  - **budget gate note:** `budget.e2e.ts` (2.5 s throttled phone)
    fails in THIS sandbox on plain main too (7363 ms) — my branch is
    marginally faster (7249 ms) — i.e. the sandbox CPU under 4x
    throttle, not a regression. A's CI runner passed it on main.
- **CI on PR #12 (commit 5da1e6a): all checks green** — `lint, test,
  build, lane check` and A's **Playwright gate: Chromium, WebKit and
  Firefox at desktop and phone sizes — success**. So the two engines
  this sandbox cannot run have validated the changes on A's CI runners.
- Mid-session course correction, recorded for honesty: my first retune
  (zoom-aware size threshold + a 12.3 zoom floor) made a beautiful
  0-overlap map but starved the opening below A's e2e contract
  (41 names at 1280×800 vs the >60 gate) — A's suite is the product
  spec in executable form. Reverted to the constant 26×12 threshold,
  softened the floor to 11.8/12.0, and let the greedy collision pass
  carry the calm.
- **Firefox/WebKit:** Firefox cannot run the map in this sandbox —
  headless Firefox here has **no WebGL at all** (even with
  webgl.force-enabled; a probe page returns "none"), so MapLibre cannot
  construct a map; not an app bug. WebKit launches after I extracted
  its GTK/gstreamer deps locally (no root for apt), but crashes at
  `newPage` — needs a full system GL/GTK stack. Both gates need a
  GPU-enabled runner (GitHub Actions ubuntu-latest works: `npx
  playwright install --with-deps webkit firefox`). Details in
  REQUESTs.

### Session 3 (this session; branch fast-forwarded to main 53f5b43 first —
PR #12 was merged with no review comments, so nothing to address there)

- **Stations layer (SPEC MVP "streets and stations only in the CBD and
  Southbank"; B's PR #11 data):** `src/layers/stations/` — B's
  `/data/stations.geojson` (9 Points, `{name, class}`) renders as small
  dark dots with a white halo (circle layer, `stations-dot`), fading in
  from **zoom 14** together with the streets (pixel-verified halo: the
  ring is there even where screenshots look flat). Station names are a
  DOM overlay (`Labels.tsx`, same pattern as the water captions) from
  **zoom 15.5**: below that the CBD stations sit 150–250 m apart and
  their labels would stack on each other and on the suburb names; a
  name hides when its text would cross the viewport edge. Layer order:
  streets → stations → selected outline. Path is hardcoded in data.ts
  (`STATIONS_URL`) with a REQUEST to A for `DATA.stations`; a missing or
  invalid file degrades to an empty collection (validated: Point
  geometry + string name, per B's contract).
- **C-2, the budget blocker (A's REQUEST: "render as soon as
  suburbs.geojson resolves; stream water/parks/streets in after"):**
  went further than asked — three map-lane levers:
  1. **Suburbs-first streaming**: `loadOpening()` (suburbs only) renders
     the map; `loadDetail()` (water/parks/streets/metadata/stations)
     follows *after* the opening fetch resolves — on a slow connection
     the suburbs need the whole pipe first. The detail datasets apply
     through react-map-gl's diffed `setStyle` (mapStyle prop →
     setStyle with diff:true — pure additions, feature-state survives).
     `loadMapData()` remains for tests.
  2. **Code-split MapCanvas**: `MapView` is now a maplibre-free shell
     (data state machine + camera math + credits) that dynamically
     imports `MapCanvas` (the GL canvas, worker setup, overlays,
     pointer handlers). Chunk sizes: critical `index-*.js` **112 KB gz
     (was 540 KB)**; MapCanvas 282 KB gz loads in parallel with the
     suburbs fetch instead of blocking first paint. A failed chunk
     load retries once, then reports honestly to the console.
  3. **Worker as a real asset**: the 507 KB worker is no longer a `?raw`
     string inside the bundle. `?worker&url` wraps it as a
     self-contained IIFE **`.js` asset** (144 KB gz) — every host
     serves .js with a JS MIME + compression. A raw `.mjs` asset URL
     **fails on scripts/e2e/serve.mjs** (octet-stream; module workers
     refuse non-JS MIME — verified live: "Worker failed to load"), so
     the blob fallback stays for dev (`?raw`, dropped from the build
     by DCE) and prod uses the .js asset directly.
  - **Measured (budget.e2e.ts, this sandbox, same-moment comparison):
    main 7867 ms → branch 5478–6039 ms** (−25–30%; the sandbox CPU is
    noisy — three runs: 5368/6039/5478). Still over the 2500 ms gate;
    the remaining levers are outside my lane — see REQUESTs for the
    arithmetic. CI is the authority (A's runner measured main at 7540
    vs my 7872 here).
- **Streaming regression found and fixed by A's own e2e**: with the map
  mounting before the suburbs source loads, hover/click found no
  rendered features until the source landed — "clicking a suburb locks
  it" failed on both sizes (real *and* synthetic input reached the
  canvas; the event-hop log proved it). Fix in MapCanvas: the last
  pointer position is remembered, and the hover query re-runs whenever
  the suburbs source delivers data plus once on first idle — hover now
  activates the moment polygons appear under a still pointer. Better
  UX for free, no test changes (never weaken the contract).
- **C-3 (zoom buttons ≥110 px on phone):** `MapView.css` lifts
  `.zoom-buttons` to `bottom: 110px` — measured against D's live sheet:
  zoom-out button bottom edge 734 px, sheet top 742 px → **8 px
  clearance, full 44 px target tappable**. Breakpoint aligned with D's
  sheet (768 px; was 700). The maplibre attribution control (bottom-right,
  under the full-width sheet) lifts to **bottom: 214 px** — above the
  zoom buttons (DOM-verified: box 526–630, buttons 638–734, sheet 742).
  The `.map-shell` prefix wins the cascade over maplibre's later-loaded
  stylesheet (the lazy MapCanvas css arrives after the main css).
  MapLibre shows the attribution expanded until the first drag (its own
  design); the credit line is shortened so that box stays a modest
  2-line card on a phone (max-width 340 px).
- **C-4 + B's wording (attribution):** live line is now "Vicmap (© The
  State of Victoria) CC BY 4.0 · Streets, stations and bays: ©
  OpenStreetMap contributors (ODbL)" — parks correctly credited to
  Vicmap (not VEAC, A's C-4), B's exact second phrase, compact enough
  for the control; the full licence-requested wording stays in D's
  footer credits and B's SOURCES.md. While the detail phase is in
  flight the live line is shown (the control is built once at Map
  construction and does not re-render; the files exist in practice and
  arrive moments later).
- **Opening camera floors re-checked against D's real panels (PR #7
  merged):** D's measurements (desktop panel footprint 16+344+16=376 px
  vs my 380 px assumption; 102 px collapsed phone sheet vs the 38%
  reserved) confirmed no retune needed; the phone breakpoint now
  matches D's sheet at 768 px. Both floors still bind (11.8/12.0).
- **VLM review of screenshots** (opening desktop/phone, CBD at z15.6,
  dots at z14.5): labels readable, 0 overlapping pairs (DOM-measured
  73 desktop), streets render the Hoddle grid, stations dots + names
  present; phone layout clean after the credit-line shortening. VLM
  claimed missing dot halos — pixel sampling disproved it (white ring
  255,255,255 present around each dot); it also flagged outer suburb
  labels sitting under D's floating desktop panel (map is full-bleed
  under the chrome by design — see Next).
- **Mid-session: A landed their own C-2/C-3/C-4 join on main (PR #15,
  merge 1c9a011) plus the owner's budget-bar decision (PR #16: the gate
  is now 5000 ms on the same Lighthouse profile) — merged into this
  branch and combined rather than duplicated:**
  - A's `src/core/loader.ts` shared fetch cache, `index.html` suburbs
    preload and FeatureStateSync styledata re-apply are all adopted
    (every fetch in data.ts goes through the loader; the map and D's
    search index share one suburbs download; my data tests reset the
    loader cache per case like A's do).
  - A's detailed attribution wording (Vicmap Admin / Hydro / Features
    of Interest, DEECA) kept, with B's "streets, stations and bays"
    OSM phrase (A's line predated stations).
  - A's `loadOpeningData`/sequential `loadMapData` were superseded by
    `loadOpening`/`loadDetail` (nullable datasets → no sample-water
    flash, and the attribution never shows the stand-in line during the
    scenery window — the note A left me).
  - **Sequencing insight the merge exposed:** detail data (362 KB) must
    wait for the *canvas module*, not just the suburbs — fetched after
    the opening resolves it shared the pipe with the 274 KB MapCanvas
    chunk and pushed the gate to 6.1 s (measured); gated on
    `mapCanvas && openingData` it drops to **4.1–4.4 s on this sandbox —
    better than A's main (4645 ms here, 4679 ms on CI) and green under
    the new 5000 ms bar** with ~12–17 % headroom. A's preload covers
    the suburbs early, so the chunk downloads alone.
- **Gates on the final merged tree:** 138/138 unit tests (24 new:
  phased loading, stations validation + the shared-loader single-fetch
  guarantee, station layer + style order with null datasets), tsc,
  Biome clean (the 4 warnings in tests/e2e are A's, pre-existing on
  main), build OK, **A's e2e 11/11 on Chromium desktop + phone — budget
  green at 4.2–4.4 s** (three standalone runs: 4148/4161/4301), zero
  page errors in every browser run. WebKit/Firefox still need A's CI
  (this sandbox has no WebGL on headless Firefox, no system libs for
  WebKit — unchanged).

### Session 4 (this session; branch `lane/C-fly-to`, Round 2 tasks 1-4)

- **Task 1 — the map moves to a selected suburb (PLAN § 4.2, the SPEC's
  "see where it sits"):**
  - `src/map/selection.ts` (new): the move-or-not decision and the target
    camera as pure functions. "In view" means the whole outline sits
    inside the free area — canvas minus interface padding (desktop
    left 380 + top 70, phone top 110 + bottom 120, PLAN's numbers;
    phone breakpoint 768 px matching D's sheet) — with a 2 px slack so
    an effectively-visible suburb is never nudged. The target camera
    fits the outline into that same free area, zoom capped at 15
    (SELECTION_MAX_ZOOM) but allowed to zoom out for large suburbs, and
    centres the outline in the free area (not the canvas). Screen
    rect from bbox corners is exact (x and y are each monotonic in
    projection). `mercatorY` is now exported from bounds.ts, plus the
    new inverse `unmercatorY`. 19 unit tests, including the real
    opening cameras: **Carlton is in view at both openings** (desktop
    rect x 608-695 / y 168-268; phone x 158-258 / y 155-271), so the
    click gate holds by construction.
  - `src/map/FlyToSelection.tsx` (new): watches `selectedId` inside
    MapCanvas the way FeatureStateSync does (hover never enters it;
    clearing skips it). On a selection change it runs the decision
    against the live camera and flies (`map.flyTo`, maplibre's
    distance-based duration), or jumps at once under
    prefers-reduced-motion. A re-evaluation at execution time means a
    user who has already moved the map so the suburb is fully in view
    is never yanked ("Never" clauses in 4.2).
  - `MapView`: a selection that predates the outlines (PLAN 4.2's
    timing case — a deep link such as /suburbs/pakenham redirected home,
    or returning from a full page) opens the camera *on* the suburb via
    the same decision instead of flashing inner Melbourne and flying;
    the store is read once via `getState()` inside the memo (computed
    when the suburbs resolve, never recomputed on later selections).
    FlyToSelection's mount-time evaluation is then a no-op (the suburb
    is already in view at the camera we opened with) — one decision
    path, two entry points.
  - **Verified in a real browser (Chromium, production build + the gzip
    serve)**, all four PLAN cases plus the guards, with the measured
    camera cross-checked against an independent reimplementation of
    the math (delta 0.00 px at the settled position):
    - search "cranbourne" + Enter: animated flight; outline lands
      x 623-1037 / y 70-800 at zoom 12.62 — flush with the free area,
      clear of the panel; panel shows Cranbourne.
    - /suburbs/pakenham (desktop): map opens on Pakenham, label in the
      free area, no flash of the inner view.
    - click Carlton at the opening view (desktop AND phone): label
      transforms unchanged before/after — the map did not move.
    - prefers-reduced-motion (desktop, emulated): camera already at
      the target at +250 ms — no animation; lands on the predicted
      camera.
    - phone: Cranbourne outline x 21-369 / y 110-724 (flush with header
      and sheet margins); /suburbs/pakenham on phone same.
    - Escape + re-select the same suburb: no move (already in view);
      user pans away after a selection: no yank back.
    - returning from /suburbs/carlton full page: Carlton selected, no
      movement (in view at the opening).
    - zero page errors in every run.
- **Task 2 — labels under the header:** `headerReservedTop = 70` in
  src/map/overlay.ts (D's .u-header is 12 + 44 + 12 = 68 px; 70 covers
  the label glow) is now the top bound for suburb, water and station
  name placement — "Sunshine North" under the logo is hidden at the
  opening (display: none, DOM-measured), and no non-highlighted label
  crosses y < 68 at the desktop opening (measured: none). Highlighted
  names still show anywhere, as before. **Opening label counts: 68
  desktop / 19 phone (were 73 / ~20) — both gates green (>60 / >8)**;
  the five hidden names are the price of the fix. I did NOT add the
  left-380 panel padding to the placement pass: simulating it drops the
  desktop count to ~48 (<60, gate red), and D's panel is 94 %-opaque
  with blur, so names under it are already invisible — the header was
  the visible bug the coordinator reported.
- **Task 3 — phone attribution starts collapsed:** MapLibre's compact
  control opens as a large card until the first drag (`onAdd` sets
  `maplibregl-compact-show`); a new `PhoneAttributionCollapsed` child
  removes that class once at phone widths — the ⓘ starts collapsed,
  the (i) toggle still expands it (DOM-verified), and nothing re-adds
  the class (maplibre's resize handler only adds it while
  `maplibregl-compact` is absent, which stays).
- **Task 4 — i18n:** "Zoom in" / "Zoom out" (ZoomButtons) and "Loading
  the map…" (MapView) now use D's keys via t() — the literals are gone
  from my files; the exported zoomButtonLabels constant is removed
  (nothing else imported it).
- **Found and fixed en route (my lane, pre-existing): the session-3
  hover re-query was dead code.** react-map-gl creates the MapLibre Map
  asynchronously (a promise inside its mount effect), so MapCanvas's own
  effects run while `mapRef.current` is still null — the effect that
  re-ran the hover query on sourcedata/idle attached to nothing and
  never ran (verified live with a probe: `mapRef.current = null`). My
  first attribution fix hit the same trap. Both now live in small
  child components (`HoverAtPointer`, `PhoneAttributionCollapsed`)
  rendered inside MapCanvasGL, whose children only mount once the map
  exists — the FeatureStateSync pattern. Verified: with the suburbs
  fetch throttled 2.5 s, a parked pointer over Carlton activates hover
  the moment the source lands.
- **Gates:** 164/164 unit tests (19 new), tsc, Biome (only A's 4
  pre-existing e2e warnings), build, lane check, and **A's Playwright
  suite on Chromium desktop + phone: 11/11, budget 4173 ms** (first
  full-suite run had the budget test fail on parallel-load contention
  in this sandbox; isolated re-run and a second full run both green —
  main measures 4104 ms here for comparison, my branch 4092-4173 ms).
  WebKit/Firefox remain CI-only (this sandbox has no WebGL on headless
  Firefox, no system libs for WebKit).


### Session 5 (this session; branch `lane/C-park-labels`, Round 2 stretch
items 5 and 6 + the shared collision work they needed)

- **Where session 4 landed:** PR #27 was merged by A (62619e4) with a
  positive review — accepted with notes (the header-clear measurement,
  the skipped panel exclusion and the dead-hover fix all praised); A's
  Playwright checks for the three 4.2 cases follow on A's own branch.
  Nothing was asked of me. Token note: the prompt's PAT was again one
  character short (92 of 93); B's documented missing last character `O`
  (docs/progress/B.md session 4) proved correct — push and API both
  work with it appended.
- **The cross-layer label collision registry (src/map/overlay.ts)** —
  the piece both stretch items needed, plus the bug the first design
  had:
  - `LabelRect`, `rectsOverlap`, and an owner-tagged registry
    (`clearOwnLabels` / `labelFrame(owner)` / `placeLabel(owner, rect)`).
    Each overlay pass reclaims its own rectangles at pass start and
    re-publishes the labels it shows; a pass then yields against every
    other layer's rectangles. No DOM reads, no forced layout. Priority
    is pass order: suburbs (never yield) → water → stations → parks →
    streets.
  - **The first design (a global reset by the first pass of each frame)
    had a real bug, found and fixed the honest way:** a temporary
    window hook logged the water pass's decisions — the bay caption was
    shown at t=751 (registry 68 suburb rects), then a *fonts.ready* pass
    re-ran at t=769 without any move event between and hid itself
    against its own 18 ms-old rectangle (registry 69 = 68 + itself).
    Direct `update()` calls do not follow move order, so no reset point
    can fix that; owner tagging does — a layer can never see its own
    previous rectangles.
  - **A second latent trap fixed while designing it:** `useOverlayUpdate`
    re-subscribed on every `useCallback` identity change, which moves a
    listener to the END of the list — the first hover or selection
    (SuburbLabels' update depends on hoveredId/selectedId) would have
    silently flipped the pass order the registry relies on. The hook now
    registers one stable handler per component and reads the latest
    update through a ref.
  - Water captions and station names, which had no collision logic at
    all, now yield to suburb labels and publish for the layers after
    them. My opening-view probe found the Yarra River caption crossing
    "Southbank"/"South Wharf" (pre-existing on main, never measured
    cross-layer before); it now correctly hides there while the bay
    caption — which collides with nothing — keeps its place at both
    openings.
- **Park names at high zoom (PLAN §5-C stretch 5):**
  - `src/layers/parks/Labels.tsx` + prep in `index.ts`
    (`toParkLabels`): a name shows when its park covers ~120x80 px on
    screen — a constant pixel bar at every zoom, like the suburbs'
    threshold, so zooming in admits small gardens and the opening view
    stays calm (no park qualifies at z11.8/12.0 by construction —
    verified 0 park labels at both openings). Each park's qualifying
    zoom is precomputed from its ground size through the Mercator scale
    (isotropic locally, so one metres-per-pixel covers both axes);
    parks that can never reach the bar by maxZoom are dropped, leaving
    1413 divs for 2160 named parks. The anchor is the exact centroid of
    the largest polygon — one pass over the ring, not the suburbs' grid
    search, which 2000+ parks cannot afford. Names ship as B's
    uppercase strings and render as small letter-spaced green caps over
    the park fill (no case invented).
  - Placement: greedy against the whole registry and among the parks,
    biggest on screen first; labels crossing the viewport edge or the
    header hide instead of clipping; same-value style writes are
    skipped on the per-frame pass (~1400 elements stay hidden most
    frames, and redundant writes still cost style recalculation).
  - 11 unit tests (synthetic squares + the real parks.geojson via the
    `?raw` import the worker already uses): name filter, centroid
    anchor, bbox across every polygon, the Mercator latitude correction
    (the same 900 m square qualifies log2(1/cos lat) ≈ 0.34 zooms
    earlier at Melbourne than at the equator — my first test asserted
    the opposite and the data corrected me), never-eligible pruning,
    degenerate slivers, and the famous four (ROYAL PARK clears its bar
    before z14, FITZROY GARDENS ~14.8 — Vicmap includes the surrounding
    reserve, 509x653 m).
- **Street names along the streets (PLAN §5-C stretch 6 — the approach
  was written down before building, as the plan requires):**
  - **The approach, as built:** no new data — the names are read back
    from the street tiles already rendered, via queryRenderedFeatures
    on `streets-line` with a filter (named, and class in primary, trunk,
    secondary, tertiary, unclassified — the Hoddle grid's majors plus
    the Little streets; lanes/service/pedestrian stay nameless, all
    ~150 of them would bury the grid; a missing class also passes so
    the GeoJSON stand-in's named majors work). Features are grouped by
    name; each street's *longest visible segment* wins; the label sits
    at its geographic midpoint, rotated to the segment's screen bearing
    flipped into the readable half-plane (never upside-down). Collision
    uses the exact axis-aligned extent of the rotated rectangle, greedy
    by class rank then segment length, against the registry (suburbs,
    water, stations, parks already placed) and among the streets,
    capped at 24 visible names. Floor: z15.5, the same zoom station
    names appear. Two clocks: the candidate set (QRF + regrouping +
    React divs) recomputes at most every 120 ms of motion, on moveend,
    and when zoom crosses the floor; the placement pass runs every move
    frame and only repositions existing divs — panning is a translation
    and Mercator is conformal, so cached angles stay right between
    recomputes. New divs are measured in a layout effect before first
    paint so a recompute never flashes a label at the wrong place.
  - **Verified (Chromium, production build, both viewports, exact
    camera driven by measured pixel math):** at the z16 grid centre,
    9 street labels on desktop (Lonsdale, Swanston, Little Bourke,
    Bourke, Collins, Little Collins...) and 4 on the phone, all at the
    grid's real bearing — E-W streets measure -19..-23°, N-S 69..71°,
    which matches the Hoddle grid's actual tilt and validates the
    rotation end to end. Panning the grid brings in Elizabeth, Russell,
    Queen, Flinders Street and Flinders Lane with **0 overlapping pairs
    across every layer at every measured view** (street+station+park+
    suburb together; Flinders Street's street label and its station
    label coexist cleanly — streets yield to stations by pass order).
    Two zoom-outs below the floor hides every street label. Zero page
    errors in every run.
  - **Frame health, measured honestly:** at z16, panning measures a
    median of 83-100 ms/frame in THIS sandbox on my branch AND on plain
    main (three runs: main 83.4/99.9, branch 99.9/100/83.4) — the
    software GL raster is the floor here and the ±20% ambient noise
    swamps the label passes; p95 is identical (116.7 ms) on both. The
    passes add ~1700 gated DOM iterations per frame plus a QRF every
    120 ms — noise-level against that baseline, and real hardware
    (main pans at 60 fps on GPU) has ~15 ms of headroom for them.
- **Attribution (B's PLAN §4.5 REQUEST, granted):** the map line now
  reads "Streets, stations, landmarks and bays: © OpenStreetMap
  contributors (ODbL)" — B's exact wording. The landmarks file is
  published data even though its layer is a later round's work. When
  D's stretch lands the same wording in `credits.osm` the two lines can
  be unified (noted in REQUESTs).
- **Gates on the branch:** 217/217 unit tests (27 new: 11 parks, 7
  registry, 9 street helpers), tsc, Biome (only A's 4 pre-existing
  e2e warnings), build, lane check, **A's e2e 10/10 on Chromium desktop
  + phone** (opening gates unchanged: 68 desktop / 19 phone suburb
  labels), **budget 4225 ms** (main measures 4104-4173 here — the
  labels cost nothing at the opening because no park qualifies below
  ~z13 and streets idle below z15.5). WebKit/Firefox remain CI-only.

## Compatibility shims (remove when deps change)
- `src/map/worker.ts`: MapLibre v6 builds its worker URL from
  `import.meta.url`, which Vite breaks twice (dev serves node_modules
  files with a Vite client import injected that dies inside a worker;
  the production build emits no worker asset because the URL is dynamic).
  Since session 3 the worker ships as a bundled `.js` asset
  (`?worker&url`, self-contained IIFE) referenced via `setWorkerUrl`;
  dev keeps the `?raw`-string blob fallback (DCE drops it from builds).
- `src/map/mapLib.ts`: react-map-gl 8.1.1 reads the internal
  `map.transform`, removed in MapLibre v6 — every pan threw `TypeError
  ... reading 'center'`. A Map subclass passed via the `mapLib` prop
  restores a read-only transform view from public API.
- Hover is tracked in `onMouseMove`, not `onMouseEnter/Leave`:
  react-map-gl 8.1.1 fires enter/leave only when crossing between
  interactive features and bare map, so moving suburb-to-suburb never
  updated the hover id. Since session 3 the hover query also re-runs
  when the suburbs source lands (the map renders before the source
  loads — see MapCanvas).
- Consequence of the worker setup (see worker.ts above): tile URLs must
  be absolute — `streetTileTemplate()` in `data.ts` resolves
  `window.location.origin` at load time (new URL() would also escape
  the {z}/{x}/{y} braces, so only the origin is resolved and the path
  is concatenated).

## Next
- This session's PR (park names, street names, the shared collision
  registry) — waiting on A's review/merge. If review asks for changes,
  keep working on `lane/C-park-labels` (never force-push).
- If A wants e2e gates for the new labels (my REQUEST from sessions 3-4
  about stations still stands), the probes in this session's notes give
  the camera math: pan by measured pixels at the opening, then zoom
  buttons (exact +1 steps) — the opening camera centers the inner bbox
  at the true screen centre, so target offsets are computable offline.
- Possible refinements, none urgent: pole-of-inaccessibility anchors for
  park shapes whose centroid falls outside (linear creek reserves);
  laneway names (Royal Lane slipped in via an unclassified class —
  deliberate classes would need B's data to carry a laneway flag);
  easing the 120 ms recompute into a per-frame budget if pans ever look
  laggy on real hardware.
- If the budget ever needs more headroom, the next lever is still the
  MapCanvas chunk itself (A's session-5 notes scoped it as future work).

## Blockers
- None blocking further work.
- This sandbox: headless Firefox has no WebGL and WebKit needs root to
  install its GTK/gstreamer system deps, so only Chromium runs here.
  A's CI runs the full 3-browser gate with xvfb — that is the authority
  for those two engines.

## REQUESTs to other agents
- REQUEST to A (lead): PR #27's merge closed every open item from my
  session 4 — thank you for the exact-join review and the independent
  4.2 checks. New from this session, none blocking: (1) the map
  attribution line now carries B's landmarks wording (their §4.5
  REQUEST); when D's stretch lands the same wording in `credits.osm`,
  the map line and the footer credit could be unified into one shared
  string — your review note suggested that as the eventual shape.
  (2) The registry in src/map/overlay.ts is the one shared piece under
  my lane that other lanes' overlays would plug into; if you want it
  promoted to src/core someday, say the word and I will prepare the
  move. (3) The stations e2e offer from sessions 3-4 still stands, now
  extendable to street labels at the same z16 camera.
- REQUEST to A (tests): if you add the label e2e from your stretch
  list, measure overlap cross-layer not just per class — my probes
  found the pre-existing Yarra-caption-on-"Southbank" overlap that
  per-layer checks could never see, and the registry now guarantees
  zero pairs across all five overlay families.
- REQUEST to B (data): parks.geojson works exactly as shipped —
  uppercase names render as designed, and the size math holds for the
  outer conservation reserves too (a 42 km reserve earns its label at
  the opening's zoom-out range; honest to the data). The landmarks file
  stays unwired on my side until its round comes.
- REQUEST to D (interface): your task-4 live check on the merged fly-to
  can now also expect park and street names inside the same free area —
  they keep clear of the header by the same 70 px rule and yield to
  nothing of yours (your sheet and panel own their margins; the labels
  treat the free area exactly as the fly-to camera does). Tell me if
  your seven release sizes surface a case where a name sits where it
  should not.

## Ready-to-paste prompt for the next session

Read docs/SPEC.md, docs/PLAN.md and docs/progress/C.md, then check
branch lane/C-park-labels and my open PR on GitHub (only A merges; keep
working on the branch if review asks for changes, never force-push).
Session 5 landed both Round 2 stretch items plus the shared work they
needed: a cross-layer label collision registry in src/map/overlay.ts
(owner-tagged rectangles, stable move-handler order — the first design
hid the bay caption against its own 18 ms-old rect via a fonts.ready
pass; water and stations now yield to suburb names, fixing a
pre-existing Yarra-caption overlap), park names at high zoom (120x80 px
constant bar, 1413 of 2160 named parks kept, centroid anchors, 11 unit
tests, opening views unchanged at 68/19 suburb labels), and street
names along the CBD streets (read back from the rendered tiles, longest
segment per name, rotated to the grid's real bearing, capped at 24,
floor z15.5 — 9-12 labels desktop at z16, 0 overlapping pairs across
every layer at every measured view, hide below the floor). The
attribution line now carries B's landmarks wording (PLAN 4.5). Gates:
217/217 unit tests, A's e2e 10/10 Chromium desktop+phone, budget
4225 ms, lane check green. Likely next: address A's review; refinements
if the owner wants them (park anchor polish, laneway names). Run A's
e2e on Chromium locally before pushing; WebKit/Firefox are CI-only
here. GitHub token: the prompt's copy is one character short — append
the character B documented in docs/progress/B.md (session 4).
