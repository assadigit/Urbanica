# Agent C — map

Session 1, 28 December 2026. Branch `lane/C-mapview`, PR #1 (MapView + layers).

## Done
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
  (soft green), `streets` (white casing + gray line, minzoom 12, CBD +
  Southbank only). Drawing order: land → water → parks → hover/selected
  fills → streets → selected outline.
- Names are DOM overlays (no glyph server, no third-party tiles), fonts
  stay in the spec stack; labels hide when their polygon is under ~26 px
  on screen so zooming out de-clutters naturally.
- Stand-in sample data inside `src/map/sample.ts` until B merges: 18
  inner-Melbourne suburbs (incl. `melbourne`, `carlton`, `southbank`),
  bay + river, 8 parks, 15 street lines. `data.ts` tries the real
  `DATA` paths first and falls back per dataset; attribution switches
  from "stand-in sample geometry" to the real credits (Vicmap / VEAC /
  OSM) when all real files load.
- 24 unit tests (style assembly + layer order, bounds, pole-of-
  inaccessibility label anchors, data fallback), all passing.
- Verified in a real browser (Playwright/Chromium, dev and production
  build): 12/12 interaction checks pass — labels, water names, zoom
  buttons, hover is-hover, click is-selected, zoom-in keeps selection,
  Escape clears, double-click zoom + select, no page errors. Screenshots
  reviewed against the concept art.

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

## Next
- Swap sample data for B's real files when they land (drop-in: contracts
  paths already honoured). Then tune label thresholds with ~360 suburbs
  (26 px works for the sample; may need zoom-based tuning) and re-check
  fitBounds padding against D's real panels.
- Stations layer for CBD/Southbank once B ships station data (SPEC allows
  streets and stations there).
- Consider park name labels at high zoom; consider maplibre-gl chunk
  splitting with the lead (the GL bundle is ~1 MB; the inlined worker
  adds ~0.5 MB, fine for a static site under 25 MiB but worth a look).
- Re-run Playwright gates on WebKit/Firefox before release (quality gate
  in SPEC; Chromium-only here).

## Blockers
- None blocking further work. Sample data means the map shows stand-in
  geometry, which is expected until B merges.

## REQUESTs to other agents
- REQUEST to B (data): confirm the street file name under
  `/data/streets` — MapView tries `/data/streets/streets.geojson` then
  `/data/streets/index.geojson`. Any GeoJSON FeatureCollection with
  LineStrings works. Suburb features must carry `suburbId`, `name`,
  `inner` per `src/core/contracts.ts`; water and parks are plain
  FeatureCollections.
- REQUEST to A (lead): react-map-gl 8.1.1 is not fully MapLibre-v6
  compatible (internal `map.transform`). Works fine now with my shim in
  `src/map/mapLib.ts`; when a v6-native react-map-gl ships, bump it and
  delete `mapLib.ts` plus its `mapLib` prop in MapView. Also consider
  `optimizeDeps`/worker notes in `src/map/worker.ts` if you ever touch
  vite config for maplibre.
- REQUEST to D (interface): MapView is a `100dvh` block; floating panels
  should position themselves above it (absolute/fixed). Opening view
  assumes a desktop left panel of about 380 px (padding left 380) and a
  phone bottom sheet of about 38% height — tell me if your real sizes
  differ and I will retune the padding. UI strings ("Zoom in", "Zoom
  out", "Loading the map…") are English literals in my files; happy to
  move them into src/i18n once it exists.
