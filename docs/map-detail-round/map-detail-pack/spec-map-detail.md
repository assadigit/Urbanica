# Map detail everywhere — round specification (v2)

29 December 2026, revision 2 (adds public transport, taxi ranks, affordable shopping, the road hierarchy and small parks). The specification for Round 3. It adds to `docs/SPEC.md` for one round; where they disagree on streets, public transport and landmarks, the owner's approval of section 6 makes this file current.

## 1. Goal

From zoom 14, anywhere in the 31 metropolitan councils, the map shows freeways, arterial roads, streets, lanes and alleys, footpaths, railway lines and tram tracks (each kind drawn differently), every railway station, tram stop and bus stop, taxi ranks, rivers, small parks, landmarks (museums, stadiums, galleries, attractions, arts centres, monuments, universities, hospitals, libraries, zoos) and affordable shopping — supermarkets, fruit and vegetable shops, markets, discount stores such as Kmart, op shops and discount chemists. Train lines are visible from zoom 11 and tram lines from zoom 12.5 as a network view. Calm, legible on a phone, served entirely from Urbanica's own static files on the free plan. Every new layer group is an interactive overlay — a tick-untick row in the legend with its icon, above the unchanged base map — and the choice persists per device.

Not in this round: timetables, departures, journey planning, building footprints, landmark or shop search, suburb pages listing places, zoom 17, dark mode, routing.

## 2. Why it fits the free plan (measured 29 December 2026)

- Metropolitan Melbourne at zooms 14 and 15, with roads and their sub-kinds, all stops, taxi ranks, landmarks, shops, water and small parks: 12,446 tiles, 42.7 MB, largest 77 KB.
- Train, tram and bus lines from Victoria's official GTFS data, de-duplicated per route: about 1 MB in three files.
- The free plan allows 20,000 files per version and 25 MiB per file; static-asset requests are free and unlimited.
- Plain tile files are the only packaging that works without a Worker script: Cloudflare's static assets never answer a byte-range request with `206`, so PMTiles archives cannot be served from them.
- One zoomed desktop screen costs 76–270 KB; the opening view loads no tiles and no line files, so the 6-second budget is untouched.
- MapLibre 6.23.1 draws text with the browser's fonts when the style has no `glyphs` URL; labels need no glyph server.

## 3. Architecture

```text
BUILD TIME (Agent A, two commands, about quarterly)                    RUN TIME (static files only)

OpenStreetMap data                                                          public/data/detail/{z}/{x}/{y}.pbf     12,446 files
  Protomaps daily build ─► pmtiles extract ─► build-detail-tiles.mjs       public/data/detail.json
  (alternative: planetiler on the BBBike Melbourne extract)                public/data/transit/train-lines.geojson
                                                                                    tram-lines.geojson
GTFS Schedule (Department of Transport and Planning, CC BY 4.0)                   bus-lines.geojson   ≈ 1 MB together
  ─► build-transit.mjs (de-duplicate per route, simplify)                  public/data/transit/transit.json
                                                                            public/data/shopping.json

BROWSER: source "detail" (minzoom 14, maxzoom 15, bounds from detail.json) through protocol "urbanica-tiles"
         (an HTML or error answer becomes an empty tile); sources transit-train, transit-tram, transit-bus loaded lazily
         road hierarchy: freeway · arterial · street · lane or alley · footpath · railway · tram track
         points: station · tram stop · bus stop · taxi rank · landmark · shopping branch
         zoom 16 = overzoom of the zoom-15 tiles
```

## 4. Contracts

`orchestrator/CONTRACTS-DETAIL.md` is binding: the tile set, the landmark, stop and shop classes, the transit line files, the shopping index, identifiers, zoom thresholds, budgets, colours and the fixture. Agents propose changes with a `REQUEST:` in their progress file; the orchestrator decides.

## 5. Sessions

| Session | Who | What | Exit |
|---|---|---|---|
| 0 | Orchestrator | Baseline; specification amendments (section 6); contract commit (`src/core/contracts.ts`, `CONTRACTS-DETAIL.md`); `pmtiles@4.5.0` as a dev dependency; lane-check update; fixture commit; worktrees and branches | Gates green on the contract commit; every lane can start from its prompt |
| 1 | A, B, C, E in parallel | Foundations: A the tile build and the transit build; B the protocol handler, the road hierarchy, the transit sources with lazy loading, stop dots, against the fixture; C the grouped legend, the bus-route switch, credits, colour variables; E the asset-budget test and the first browser tests | Four pull requests against `integration/map-detail`, each passing lint, tests and build |
| 2 | A, B, C, E in parallel | Implementation: A publishes tiles, line files, the shopping index and metadata and removes the old CBD tiles; B taxi ranks, shopping pins, labels, the switch, calibration; C panels and legend checks; E the six-place scenarios, switch, shop and hierarchy tests, visual captures, the Lighthouse check | Measured results with screenshots in every progress file |
| 3 | Orchestrator with B, C, E | Merge A → B → C → E; tune labels, line colours and the legend; measure label overlaps; record decisions | One release candidate, all gates green |
| 4 | E leads; A, B, C confirm | Full suites on three browsers and two sizes, accessibility, reduced motion, budgets, zoom hierarchy from zoom 11 to 16, credits | Signed-off `docs/QA-REPORT.md` |
| 5 | Orchestrator | Merge to `main` | Deployed from `main` |
| 6 | Orchestrator | Verify live with `curl` and the browser scenarios; update README and progress; keep the rollback | Live site passes the six-place checks |

Every session ends with the repository's session report: `AGENT X — DONE` or `AGENT X — BLOCKED`, base commit and branch, files changed, commands run with results, evidence paths, REQUESTs, risks, and a ready-to-paste prompt for the next session.

## 6. Amendments to `docs/SPEC.md` (owner approves before Session 0)

1. MVP, third bullet: "Streets and stations only in the CBD and Southbank." becomes "From zoom 14, all of metropolitan Melbourne shows roads of every kind, railway lines and tram tracks, every railway station, tram stop and bus stop, taxi ranks, rivers, parks and landmarks, as self-hosted OpenStreetMap tiles for zooms 14 and 15; zoom 16 overzooms them. Train lines are shown from zoom 11 and tram lines from zoom 12.5; bus routes from zoom 14.5 behind a legend switch. Affordable shopping is shown with names: markets (including the pinned Footscray and Prahran markets), fruit and vegetable shops, discount chains (Costco, Panda Mart, Kmart and the chains listed in `config/city.json`), op shops and chemists; supermarkets appear as plain dots."
2. Technology, after "files under 25 MiB. No third-party map tiles." add: "At most 15,000 files under `public/data/` (the free plan allows 20,000 per version). Map tiles and public-transport lines are generated by repeatable build steps from OpenStreetMap and from the Department of Transport and Planning's GTFS data (CC BY 4.0) and are never fetched from a third party at run time."
3. The zoom-band contract gains train lines in the locality band and the full detail set in the detail band; suburb names stay on the map at zoom 15 and above.
4. Owner decisions recorded in `docs/DECISIONS.md` (all decided 29 December 2026): the detail layers are interactive overlays (tick-untick legend rows with icons, persisted per device); supermarkets and chains draw with their own brand logos, never labelled "affordable", only while the shopping overlay is on; bus routes are a sub-toggle of the public-transport overlay (on for desktop, off for phones); the pinned markets are Footscray Market and Prahran Market; V/Line lines drawn dashed, SkyBus omitted; the 102 CBD-only street tiles removed when the new set is live; labels use the system font stack; the maximum zoom stays 16.

## 7. Acceptance criteria and gates

Done when all of these hold:

1. Zooming into any suburb in the 31 councils shows freeways, arterial roads, streets, lanes and alleys, footpaths, railways and tram tracks, each kind recognisable; streets carry names.
2. Every railway station, tram stop and bus stop in the metropolis is on the map at its zoom; train lines are visible from zoom 11 and tram lines from zoom 12.5; bus routes appear when the switch is on.
3. Taxi ranks, rivers, small parks and landmarks are shown; markets (including the pinned Footscray and Prahran markets), fruit and vegetable shops, Costco, Panda Mart, Kmart and the other configured chains, op shops and chemists are shown with names, and supermarkets as plain dots.
4. The opening view is unchanged and still passes the 6-second budget; the locality band shows only the train lines as an addition.
5. The browser fetches tiles, lines, fonts and data from the Urbanica domain only.
6. `public/data/` stays under 15,000 files, the tile set under 70 MB, the transit files under 3 MB, and no file exceeds 1 MB.
7. No console errors at the six test places (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen); a missing tile never draws and never logs an error.
8. Credits name the Department of Transport and Planning (GTFS, CC BY 4.0) and OpenStreetMap contributors (ODbL); the overlay control explains every new symbol; every group can be switched on and off and the choice persists per device.
9. Screenshots at zoom 11, 12.5, 14, 15 and 16, desktop and phone, for the six places are filed under `docs/qa/`, with the overlay control open.
10. Supermarkets and chains draw with their own brand logos (never a label "affordable") and appear only while the shopping overlay is on; independents use class dots.

| Gate | Where | Fails when |
|---|---|---|
| Asset budget | `tests/assets-budget.test.ts` | Any budget of the contract is exceeded, or a zoom outside 14–15 exists under `public/data/detail/` |
| Tile content | `scripts/data/data.test.mjs` | A layer, property or kind outside the contract; a landmark without a name; metadata that disagrees with the files |
| Transit data | `scripts/data/data.test.mjs` | Fewer than 18 train lines, 24 tram routes or 500 bus routes; a rail-replacement route in the train file; geometry outside the metropolis; stop counts more than 10 % away from GTFS per mode (tram 20 % — GTFS counts each platform separately; amended 2026-12-30, measured +11.9 % on the 26 December 2026 feed) |
| Shopping index | `scripts/data/data.test.mjs` | An owner-named place or pinned market missing; fewer than 1,800 places; a place outside the metropolis |
| Protocol handler | unit test in `src/map/` | An HTML or 404 answer is not turned into an empty tile |
| Road hierarchy | `tests/e2e/detail.e2e.ts` | At zoom 15 a freeway is not wider than a street, or a street not wider than a lane |
| Transit rendering | `tests/e2e/detail.e2e.ts` | No train line at zoom 12; a missing station label, tram-stop or bus-stop dot at the contract zooms; bus routes drawn with the switch off; any console error |
| Shops and taxi ranks | `tests/e2e/detail.e2e.ts` | No Costco or Panda Mart pin and no market pin within 300 m of their coordinates; no fruit and vegetable shop or supermarket dot at zoom 16 in the fixture area; no taxi rank at zoom 16 in the fixture area |
| Coast behaviour | `tests/e2e/detail.e2e.ts` | A screen over the bay logs an error or draws geometry |
| Labels | Playwright measurement | A landmark, station or shopping label overlaps an HTML overlay label; street names overlap overlay labels more than twice per screen |
| Overlay control | `tests/e2e/detail.e2e.ts` | A group's layers stay drawn after its toggle is switched off; the choices do not survive a reload; a chain branch draws a text label "affordable" instead of its logo |

## 8. Rollback and refresh

Revert the round's merge commit to roll back; the previous tiles and layers are in git history. Refresh about quarterly by rerunning both builds and opening a pull request; the GTFS release date is recorded in `transit.json`. If the Protomaps build is unavailable, generate an archive with planetiler from the BBBike Melbourne extract and run the same curation step.
