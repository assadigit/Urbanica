# Agent B — Map layers: road hierarchy, transit, stops, places and labels

**Role:** MapLibre and cartography engineer. **Owns:** `src/map/**`, `src/layers/**`, `docs/progress/B-MAP-LAYERS.md`.

## Read first

`spec-map-detail.md`, `orchestrator/CONTRACTS-DETAIL.md` (all sections), `orchestrator/AGENT-RULES.md`, `docs/MAP-INTERACTION-AND-LEGEND-SPEC.md`, `docs/UI-UX-LAWS.md`, then `src/map/style.ts`, `src/map/zoomBands.ts`, `src/layers/streets/`, `src/layers/stations/`, `src/map/overlay.ts`.

## Mission

Draw the detail tile set and the transit lines inside the existing zoom-band hierarchy — freeways, arterials, streets, lanes, footpaths, railways and tram tracks; train, tram and bus lines; stations, tram and bus stops; taxi ranks; rivers; small parks; landmarks; shopping branches — with MapLibre's own label placement and the browser's fonts, and make a missing tile harmless.

## Parallel-safe work

Build and test against `tests/fixtures/detail-tiles/` (tiles, line-file cut-outs, `shopping.json`); the full data arrives when Agent A merges. Do not edit data, build scripts, interface code or `tests/`. Do not add a runtime dependency: tiles are plain files through a protocol handler you write; line files are GeoJSON sources.

## Required work

1. **Protocol handler.** `src/map/tileProtocol.ts`: `urbanica-tiles://{z}/{x}/{y}` fetches `/data/detail/{z}/{x}/{y}.pbf`; a non-2xx answer or a `text/html` content type (the SPA fallback) becomes an empty tile. Register it once in `src/map/mapLib.ts`. Unit tests for both cases.
2. **Sources.** In `src/map/style.ts` and `src/map/data.ts`: `detail` (template, minzoom 14, maxzoom 15, bounds from `detail.json`); `transit-train`, `transit-tram`, `transit-bus` loaded lazily by zoom (11, 12.5, 14.5 and only while the switch is on); `shopping` from `shopping.json`. Keep the fail-closed rule: no metadata, no layers.
3. **Road hierarchy.** `src/layers/detail/`: highway, arterial, street and lane casings and lines by the contract filters on `kind` and `kind_detail`; footpaths; railway; tram track; water; small parks; at the contract colours, widths and draw order. These replace `streets-casing` and `streets-line`; delete the old `streets` source.
4. **Transit.** `src/layers/transit/`: the three line layers with casings. Every overlay group's layers take their `visibility` from the store's `overlays` flags that Agent C's control writes (contract section 9; keys committed in Session 0), including the bus sub-toggle for `transit-bus-line` and `detail-stop-bus`. The transit line files load lazily only when their group is on.
5. **Points.** Station dots and labels (headliner treatment; labels on the network view from zoom 12 for stations with `min_zoom` ≤ 13), tram-stop dots and names, bus-stop dots, taxi ranks, landmark dots and labels by class, shopping pins and names from `shopping.json` by class: owner-named places and markets (14.6 / 15.0), fruit and vegetable shops and discount chains (15.0 / 15.6), supermarkets and op shops (15.6). Chains with a logo in the `shopping` sprite draw with `icon-image`; the rest use the class dot. The whole group hides when the shopping overlay is off.
6. **Native labels.** Road names with `symbol-placement: line` for arterials from zoom 15.0 and streets from zoom 15.6. `text-font` is the project font stack as a fallback list; the style has no `glyphs`. Remove the DOM street names and the DOM station names; suburb, council and water overlays stay.
7. **Calibration.** Screenshots at 1280×800 and 390×844 at zoom 11, 12.5, 14, 15 and 16 for the six test places (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen). Change the contract thresholds only with measured evidence and a `REQUEST:`.
8. **Tests.** Unit tests for the layer order, the filters, the thresholds, lazy loading and the protocol handler. Keep `style.test.ts` "every layer's source exists" green.

## Ownership boundary

Only the paths listed for Agent B in `orchestrator/OWNERSHIP-MANIFEST-DETAIL.md`. Colours that must become CSS variables are proposed to Agent C through a `REQUEST:` with the literal values you used meanwhile.

## Definition of done

At zoom 12 the train lines are drawn with station labels and the opening view is unchanged; at zoom 15 and 16 in the fixture area a freeway is visibly wider than a street and a street wider than a lane, streets carry names, a station label, a tram-stop dot, a bus-stop dot, a taxi rank, a small park, a landmark label, a market pin, a fruit and vegetable shop and a supermarket dot render with no console errors; bus routes draw only while the public-transport overlay and its bus sub-toggle are on; every overlay group hides completely when its row is unticked; a screen over the bay renders nothing from the detail source. End with `AGENT B — DONE` or `AGENT B — BLOCKED` and the full session report.
