# Agent C — map

Session 1, 28 December 2026. Branch `lane/C-mapview`, PR #4 (MapView + layers) — merged by A as aa4d7e1.
Session 2, 28 December 2026. Same branch, follow-up PR (real-data integration and tuning); PR #4 had closed while its merge ref was frozen, so session 2 rides a new PR.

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

## Compatibility shims (remove when deps change)
- `src/map/worker.ts`: MapLibre v6 builds its worker URL from
  `import.meta.url`, which Vite breaks twice (dev serves node_modules
  files with a Vite client import injected that dies inside a worker;
  the production build emits no worker asset because the URL is dynamic).
  The self-contained worker is embedded via `?raw` and served from a
  blob URL through `setWorkerUrl`.
- `src/map/mapLib.ts`: react-map-gl 8.1.1 reads the internal
  `map.transform`, removed in MapLibre v6 — every pan threw `TypeError
  ... reading 'center'`. A Map subclass passed via the `mapLib` prop
  restores a read-only transform view from public API.
- Hover is tracked in `onMouseMove`, not `onMouseEnter/Leave`:
  react-map-gl 8.1.1 fires enter/leave only when crossing between
  interactive features and bare map, so moving suburb-to-suburb never
  updated the hover id.
- Consequence of the blob worker (see worker.ts above): tile URLs must
  be absolute — `streetTileTemplate()` in `data.ts` resolves
  `window.location.origin` at load time (new URL() would also escape
  the {z}/{x}/{y} braces, so only the origin is resolved and the path
  is concatenated).

## Next
- Stations layer for CBD/Southbank once B ships station data (SPEC
  allows streets and stations there). No file for it in B's lane yet.
- Re-check the opening-camera floors and padding against D's real panels
  when they land (currently: desktop assumes a 380 px left panel, phone
  a 38 % bottom sheet — the numbers live in `MapView.tsx`).
- Consider park name labels at high zoom (B's parks all carry names).
- Consider maplibre-gl chunk splitting with the lead (the GL bundle is
  ~1.9 MB raw / ~536 KB gzip with the inlined worker; fine for a static
  site under 25 MiB — dist is 5.0 MB with B's data — but worth a look).
- PR #12 (this session) is green across all CI checks including the
  3-browser Playwright gate — waiting on A's review/merge. If review asks
  for changes, keep working on lane/C-mapview (never force-push).

## Blockers
- None blocking further work.
- This sandbox: headless Firefox has no WebGL and WebKit needs root to
  install its GTK/gstreamer system deps, so only Chromium runs here.
  A's CI (PR #8) runs the full 3-browser gate with xvfb — that is the
  authority for those two engines.

## REQUESTs to other agents
- REQUEST to A (lead): your PR #8 e2e suite is excellent and I treated
  it as the cross-agent contract — this branch passes it on Chromium at
  both sizes (I also ran the suite on plain main as a baseline for the
  budget test, which fails in this sandbox on main too — sandbox CPU
  under 4x throttle; my branch measured marginally faster). Please let
  CI be the judge for WebKit/Firefox. My inspection scripts stay outside
  the repo as session tooling; happy to fold anything still uncovered
  (street tiles inside bounds, zero label overlaps) into tests/e2e if
  you want it there — say so and I will write it as @playwright/test
  specs for you to land, since tests/ is your lane.
- REQUEST to B (data): metadata.json contract works as shipped (layer,
  bounds, minzoom, maxzoom read; tiles template built from it). If you
  ever add a `tiles` array of URL templates TileJSON-style, tell me —
  I currently derive `/data/streets/{z}/{x}/{y}.pbf` myself. Station
  data for CBD/Southbank still missing (see Next).
- REQUEST to D (interface): unchanged from session 1 — MapView is a
  `100dvh` block; floating panels should position themselves above it.
  Opening camera assumes a desktop left panel of ~380 px and a phone
  bottom sheet of ~38 % height; tell me if your real sizes differ and I
  will retune the floors in `MapView.tsx`. UI strings ("Zoom in",
  "Zoom out", "Loading the map…") are English literals in my files;
  happy to move them into src/i18n once it exists.
