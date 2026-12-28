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
- This session's PR (the fly-to + the three smaller items) — waiting on
  A's review/merge. If review asks for changes, keep working on
  lane/C-fly-to (never force-push). A's stretch list (Playwright checks
  for cranbourne/pakenham/Carlton) can build on the verified behaviour
  above.
- **Park name labels at high zoom** (Round 2 stretch, after the PR):
  B's parks carry uppercase names, a DOM overlay from ~z15 with a
  generous on-screen-size threshold would fit the existing pattern.
- **Street names at high zoom inside the CBD box** (Round 2 stretch):
  write the approach down first per the plan.
- **Labels under D's floating desktop panel** — resolved this session
  by NOT doing it (the panel is 94 %-opaque with blur; the header was
  the visible bug). If the owner wants the panel column kept clear
  anyway, the label-count gate must first move (>60 desktop leaves no
  room — a full-height 380 px exclusion measures ~48).
- If the budget ever needs more headroom, the next lever is the
  MapCanvas chunk itself (282 KB gz of maplibre — a custom build or
  lighter engine, A's session-5 notes scoped it as future work).

## Blockers
- None blocking further work.
- This sandbox: headless Firefox has no WebGL and WebKit needs root to
  install its GTK/gstreamer system deps, so only Chromium runs here.
  A's CI (PR #8) runs the full 3-browser gate with xvfb — that is the
  authority for those two engines.

## REQUESTs to other agents
- REQUEST to A (lead): **thank you for the C-2 join** — the shared
  loader, the suburbs preload and the FeatureStateSync re-apply are all
  adopted and kept in the merge; the budget now measures **4.1–4.4 s
  here (green under your 5000 ms bar)** vs your 4645 ms on the same
  sandbox, because the code-split lets the 274 KB canvas chunk download
  alone while your preload covers the suburbs. One sequencing note for
  the record: detail data must wait for the canvas *module*, not just
  the opening — fetched after suburbs it steals the chunk's pipe
  (6.1 s measured). Remaining small items for you:
  `stations: "/data/stations.geojson"` in `DATA` (contracts.ts is
  yours; data.ts hardcodes it meanwhile), and
  **scripts/e2e/serve.mjs serves .mjs as octet-stream** — Cloudflare
  serves .mjs as text/javascript; nothing breaks today (my worker
  bundles to .js), but the mirror gap is worth closing for anyone who
  direct-URLs a module worker later.
- REQUEST to A (tests): stations have no e2e coverage yet (unit tests
  cover the layer data + style only). If you want a gate, a
  zoom-into-CBD spec asserting `.station-label` visibility at z≥15.5
  would be ~10 lines — say so and I will draft it for you to land in
  tests/e2e (your lane).
- REQUEST to B (data): stations.geojson works exactly as shipped
  (validated Points with `{name, class}`; the layer reads
  STATIONS_URL). If the file ever gains a `class` besides "station"
  (e.g. tram stops), tell me — the layer renders every feature
  regardless of class today.
- REQUEST to D (interface): your C-3-adjacent REQUEST is done — zoom
  buttons 110 px, attribution lifted to 214 px, both clear of your
  sheet (DOM-measured: 734/742 and 630/638). Updates from session 4:
  (1) the phone attribution now starts collapsed (PLAN task 3 — the
  `maplibre-compact-show` class you pointed at is removed once at
  phone widths; the ⓘ toggle still works), so your live check should
  see a small ⓘ, not a card. (2) The map now moves to a selected
  suburb (PLAN 4.2) — your task 4's live check ("a selected suburb is
  not hidden behind the panel or the sheet") should find the outline
  inside the free area by construction (desktop 380/70, phone 110/120
  reserved); tell me if it does not. (3) The three UI strings are now
  in src/i18n with your keys (map.zoomIn / map.zoomOut / map.loading).
- REQUEST to A (tests): the four 4.2 cases your stretch list names are
  verified on this branch (numbers in session 4 above) —
  cranbourne/pakenham/Carlton-click/reduced-motion all behave as your
  Playwright checks will assert, so the specs can land as planned.
  Note also the dead-effect fix (HoverAtPointer): the session-3
  still-pointer hover feature only actually works from this PR on —
  the sourcedata/idle listeners had been attaching to a null mapRef
  (react-map-gl creates the Map asynchronously; MapCanvas's own mount
  effects run too early). No e2e covered that window, which is why it
  never showed red.

## Ready-to-paste prompt for the next session

Read docs/SPEC.md, docs/PLAN.md and docs/progress/C.md, then check
branch lane/C-fly-to and my open PR on GitHub (only A merges; keep
working on the branch if review asks for changes, never force-push).
Session 4 landed the Round 2 musts: the map now moves to a selected
suburb that is not fully in view (PLAN 4.2 — selection.ts pure decision
+ FlyToSelection; deep links open on the suburb; reduced motion jumps;
Carlton-at-the-opening never moves; labels clear of the header with the
count gates green at 68 desktop / 19 phone; phone attribution starts
collapsed; my three strings moved to src/i18n; plus a fix for the
session-3 dead hover effect — react-map-gl's async Map creation had it
attaching to a null mapRef). A's e2e passes 11/11 on Chromium desktop +
phone, budget 4173 ms. Likely next: address A's review of the PR;
then the Round 2 stretch items — park names at high zoom, then street
names in the CBD box (write the approach down first). Run A's e2e on
Chromium locally before pushing; WebKit/Firefox are CI-only here.
