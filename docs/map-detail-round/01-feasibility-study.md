# Urbanica map detail — feasibility study on the Cloudflare Workers free plan

Date: 29 December 2026 · Prepared for the owner of Urbanica (github.com/assadigit/urbanica) · Evidence gathered in this session against the live site, the repository at `main` (`e798472`), Cloudflare's documentation and a real OpenStreetMap-derived tile build.

## 1. Verdict

**Yes — it is viable, at $0, with the architecture Urbanica already has.** Streets and landmarks can be shown across all of metropolitan Melbourne when the user zooms in, served as ordinary static files from the same Worker. No R2, no Worker script, no third-party map tiles, no API keys, no new quota.

| Question | Answer | Evidence |
|---|---|---|
| Does it cost anything on the free plan? | No. Requests for static assets are free and unlimited on Workers. | Cloudflare: "Requests to static assets are free and unlimited." [1] |
| Does the data fit? | Yes. 12,446 tile files, 42.7 MB in total, largest file 77 KB — streets of every kind, every train, tram and bus stop, taxi ranks, landmarks, small parks and water. | Built and measured in this session (sections 6 and 9). |
| Which free-plan limits bind? | 20,000 files per version (this uses 62 %) and 25 MiB per file (largest is 0.3 % of that). | Cloudflare limits table [2]. |
| Which zooms? | Tiles for zooms 14 and 15 everywhere; zoom 16 (the map's maximum) is served by overzooming the zoom-15 tiles. | Render test, section 6.4. |
| Can labels be drawn without a glyph server? | Yes. MapLibre 6.23.1 (the project's version) draws text with the browser's fonts when the style has no `glyphs` URL. | Render test and MapLibre changelog [10] [11]. |
| What about train, tram and bus lines? | They come from Victoria's official public-transport data (GTFS, CC BY 4.0) as three small line files totalling about 1 MB, loaded only when needed. | Section 9. |
| Is the current site's speed budget at risk? | No. The tiles only load from zoom 14, so the opening view (the Lighthouse 6 s budget) is untouched. One zoomed screen costs 76–270 KB on desktop. | Section 6.3. |

The map is blank outside the CBD today **by design, not by accident**: `docs/SPEC.md` scopes streets and stations to "the CBD and Southbank", the repository ships street tiles for a 3.5 × 3.8 km CBD box only (102 tiles), and no map layer draws the 80 CBD landmarks that were prepared in Round 2. Showing detail everywhere is therefore a scope change the owner approves, not a bug fix. Section 8 lists the exact specification lines to change.

## 2. What happens today

Measured on the live site with a headless browser on 29 December 2026:

| Where | What the map shows at zoom 14–15 |
|---|---|
| Melbourne (CBD) | Street line-work in grey, the Yarra River, the Southbank and South Wharf labels. No street names until zoom 15.5, no landmarks. |
| Footscray (any suburb outside the CBD box) | Only the pale-blue selected-suburb fill, one green park and the blue selection outline. No streets, no landmarks. |

![Live site today, zoomed into Footscray: no streets, no landmarks](img/before-live-footscray.png)

Findings from the repository (`main` at `e798472`):

1. **Streets exist for the CBD box only.** `public/data/streets/{z}/{x}/{y}.pbf` holds 102 tiles for zooms 13–16, bounds `[144.9405, -37.8358, 144.9758, -37.8015]` (metadata: "CBD and Southbank", 795,767 bytes). The source keeps `bounds` on that box so no other tile is ever requested.
2. **The build pipeline cannot simply be widened.** `scripts/data/build-streets.mjs` fetches OpenStreetMap through the web API (`api.openstreetmap.org/api/0.6/map`) cell by cell with a 1.2 s pause. That suited a few square kilometres; metropolitan Melbourne has about 200,000 road features, which would mean thousands of API calls against a service whose policy is for light interactive use.
3. **Landmarks are prepared but never drawn.** `public/data/landmarks.geojson` holds 80 CBD points (museums, monuments, markets, galleries, places of worship). Its own header says "no map layer consumes the file yet".
4. **Labels are HTML overlays, not map labels.** Suburb, council, park, water and station names are DOM elements positioned over the canvas (`src/layers/*/Labels.tsx`), and street names use `queryRenderedFeatures` plus a collision registry. This was chosen because the specification forbids a glyph server.
5. **The map's zoom range is 7 to 16** (`src/map/MapCanvas.tsx`), streets appear from zoom 14 (`src/layers/streets/index.ts`).
6. **The specification already points here.** `docs/PLAN.md` (Round 2) lists "street names on the map, landmarks on the map" as deliberately not in that round.

## 3. The target

Note: the two images attached to the request (1.png and 2.png) are the same picture, and it shows the target look. The "before" state was therefore verified on the live site instead (section 2).

The target is a light basemap in the style of Apple Maps' light mode: light-grey land, white streets with thin grey casings, street names written along the streets, bold labels for landmarks (a stadium with its footprint, two railway stations, a casino, a convention and exhibition centre, an arts centre, Federation Square), a river name on the water, pale-blue water and pale-green parks.

| Element in the target | Where the data comes from | Status today |
|---|---|---|
| Every street, with minor lanes | OpenStreetMap roads | New tiles needed (CBD only today) |
| Street names along the lines | Same tiles, `name` property | New label layers needed |
| Landmarks: museums, stadiums, stations, casinos, galleries, attractions, arts centres, monuments, markets, universities, hospitals, zoos, libraries | OpenStreetMap points of interest in the same tiles (`kind`, `name`, `min_zoom`) | 80 CBD points exist but are not drawn; nothing elsewhere |
| Water and the river name | Water layer in the tiles (rivers and creeks) plus the existing `water.geojson` (bays and large water) | Rivers partly missing; the name overlay exists |
| Parks | Existing `parks.geojson` (Vicmap reserves) | Exists |
| Stadium footprint icon | Building footprints: optional, a small hand-picked set | Not needed for the first release |

## 4. The free plan: what actually constrains the design

| Limit | Free plan | Consequence for Urbanica | Source |
|---|---|---|---|
| Requests per day | 100,000 per day, Worker invocations only | Irrelevant: an assets-only Worker has no script; asset requests are not counted | [1] [2] |
| Static asset requests | Free and unlimited | Every tile request is free, whatever the traffic | [1] |
| CPU time per request | 10 ms | Irrelevant unless a Worker script is added | [2] |
| Files per Worker version | 20,000 | **The binding limit.** Today about 150 files; the proposed tiles add 12,380 | [2] |
| Size of one file | 25 MiB | Not binding: largest tile is 70 KB | [2] |
| Total size of assets | No limit documented | Not binding | [2] |
| HTTP Range requests on static assets | Not supported: a `Range` request gets `200` with the whole file | Rules out PMTiles archives served as static files | [3] |
| Compression | Applied to text types such as JSON, JS and CSS | `.geojson` is brotli-compressed; `.pbf` tiles are served raw | Live probe below |
| Caching | `ETag` on every file; default `Cache-Control: public, max-age=0, must-revalidate`; a `_headers` file can override | Repeat visits revalidate each tile cheaply (304) | [4] |
| R2 storage | 10 GB free, but the public `r2.dev` address is "rate-limited and should only be used for development"; production needs a custom domain, which needs a domain you own on Cloudflare | Not needed | [5] [6] |
| Workers KV | 100,000 reads per day, 25 MiB per value, 1 GB | Not suitable: fewer reads than static assets allow and no advantage | [7] |

What the live deployment actually does (curl against `urbanica.urbanica.workers.dev`, 29 December 2026):

| Request | Response |
|---|---|
| `GET /data/streets/16/59155/40212.pbf` | `200`, `content-length: 6330`, `etag`, `cache-control: public, max-age=0, must-revalidate`, `cf-cache-status: MISS` then `HIT`; no `content-type`, no compression |
| Same file with `Range: bytes=100-199` | `200` with the full 6,330 bytes — no `206`, no `Content-Range`, no `Accept-Ranges` (repeated on a second file with a fresh request) |
| `GET /data/landmarks.geojson` with `Accept-Encoding: br` | `content-type: application/geo+json`, `content-encoding: br` |
| A tile path that does not exist | `200` with `text/html` — the single-page-application fallback |
| `GET` with the file's `If-None-Match` | `304` |

The SPA fallback matters for the new tiles: any requested tile that is not on disk comes back as HTML with a success code, and MapLibre would try to parse it as a tile. The project design handles this with a small protocol handler (design document, section 3).

## 5. Options considered

| Option | How it works | Verdict | Why |
|---|---|---|---|
| A. Widen the existing OSM web-API pipeline | Keep `build-streets.mjs`, fetch the whole metropolis cell by cell | Not viable | Roughly 200,000 road features through an API meant for light interactive use; days of polite polling, frequent failures. Fine for landmarks alone (about 4,000 points), not for roads. |
| B. One PMTiles archive as a static file | `pmtiles` library in the browser fetches byte ranges | Not viable on static assets | Cloudflare never answers a range request with `206` [3], confirmed live. The browser library does not fall back: it throws "Server returned no content-length header or content-length exceeding request" when the body is larger than the requested range (read from `pmtiles` 4.5.0, `dist/pmtiles.js`). |
| C. PMTiles plus a Worker script for ranges | `run_worker_first` for the archive path; the script returns `206` | Possible but unnecessary | Every tile fetch becomes a Worker invocation counted against the 100,000 per day and the 10 ms CPU limit; it gives up the "static only" design and buys nothing over plain files. |
| D. R2 bucket | Tiles in a bucket behind a custom domain | Not applicable | Needs a domain the owner does not have on Cloudflare; the `r2.dev` address is for development only [6]. The stack audit already set R2 aside. |
| E. A hosted basemap (OpenFreeMap, MapTiler, CARTO, Stadia, OSM raster) | Load tiles and a style from a provider at run time | Works, not recommended | Zero Cloudflare cost, but it breaks the specification rule "No third-party map tiles" and adds a runtime dependency on someone else's free tier: MapTiler 100,000 requests a month and non-commercial only, Stadia 200,000 credits a month and non-commercial only, CARTO asks for a key, OpenFreeMap has no limits but "no SLA guarantees" and may "discontinue it at any time without notice", OSM's raster server is best-effort with no bulk use [8] [9]. Their light styles also carry few landmark layers (OpenFreeMap Positron has none; CARTO Positron shows stadiums and parks only). It remains the fallback if the self-hosted pipeline ever proves too heavy. |
| **F. Plain map tiles as static files, generated once from OpenStreetMap** | A build step turns an OpenStreetMap extract into zoom 14–15 tiles for the 31 councils; the site serves them like today's CBD tiles | **Recommended** | Measured below: 12,380 files, 36.7 MB, no new runtime dependency, no quota, no key, the existing attribution already covers the licence. |

## 6. Measured evidence for option F

### 6.1 How many tiles the metropolis needs

Tiles touching the real metropolitan boundary (`public/data/metro-boundary.geojson`, the 31 councils), counted by scanline:

| Zoom | Tiles in the metropolis | Notes |
|---|---|---|
| 13 | 691 | Streets are not drawn below zoom 14, so not needed |
| 14 | 2,575 | Needed |
| 15 | 9,919 | Needed |
| 16 | 38,858 | Too many to store as files (zoom 14 + 15 + 16 would be about 51,000) |
| 17 | 153,621 | Out of reach as files |

Zooms 14 and 15 together are about 12,500 tiles: under the 20,000-file cap with room to spare. Zoom 16 is delivered by overzooming, which MapLibre does natively ("Data from tiles at the maxzoom are used when displaying the map at higher zoom levels") [12].

### 6.2 Building the data

The data was built for real in this session as a proof of concept (script: `spike/spike-curate-tiles.cjs`):

1. **Extract.** `pmtiles extract` (the open-source PMTiles command-line tool, BSD-3) cut metropolitan Melbourne, zooms 12–15, out of Protomaps' public daily OpenStreetMap build (`https://build.protomaps.com/20261228.pmtiles`, OpenStreetMap data of 28 December 2026, zooms 0–15, Open Database Licence). Result: 13,492 tiles, 107.9 MB, 44 range requests, 7 seconds.
2. **Measure.** Every tile was decoded and each layer re-encoded alone to see where the bytes are:

| Zoom | All layers | Buildings | Roads | Points of interest | Land use | Water |
|---|---|---|---|---|---|---|
| 14 | 31.3 MB | 8.0 MB | 14.7 MB | 1.5 MB | 5.0 MB | 1.6 MB |
| 15 | 135.6 MB | 84.3 MB | 20.3 MB | 18.7 MB | 8.0 MB | 3.2 MB |

Buildings are 62 % of zoom 15. The points of interest look heavy only because OpenStreetMap tags every bus stop, café and hairdresser; the landmarks themselves are a small fraction.

3. **Curate.** Keep the `roads`, `pois` and `water` layers, keep only landmark kinds (museums, stadiums, stations, galleries, attractions, and so on), keep only the properties the map needs, write plain MVT files for zooms 14 and 15:

| Measure | Result |
|---|---|
| Files | 12,380 (zoom 14: 2,598 · zoom 15: 9,782) |
| Total size | 36.70 MB uncompressed (zoom 14: 15.25 MB · zoom 15: 21.45 MB) |
| Average file | 3.0 KB |
| Median file | zoom 14: 1.8 KB · zoom 15: 0.8 KB |
| 99th percentile | zoom 14: 30.8 KB · zoom 15: 11.2 KB |
| Largest file | 70.5 KB (cap: 25 MiB) |
| Time to build from the extract | 17 seconds on 2 CPUs, in Node with libraries already in the project's dev dependencies (`@mapbox/vector-tile`, `pbf`, `vt-pbf`) |

The same build with the widened scope requested after the first draft — every train, tram and bus stop and taxi rank added to the points of interest, the road sub-kind kept for a road hierarchy, and small parks from OpenStreetMap — gives **12,446 files and 42.68 MB** (zoom 14: 2,604 files / 17.04 MB; zoom 15: 9,842 files / 25.64 MB), average 3.4 KB, largest 76.8 KB. Section 9 has the details.

What the curated set contains, counted at zoom 15:

| Roads | Features | | Landmarks | Named places |
|---|---|---|---|---|
| Minor roads (streets, lanes) | 136,359 | | Museums | 80 |
| Footpaths | 32,517 | | Galleries | 92 |
| Major roads | 25,999 | | Attractions | 164 |
| Railway lines | 3,488 | | Railway stations | 255 |
| Highways | 2,142 | | Theatres | 115 |
| | | | Libraries | 188 |
| | | | Stadiums | 37 |
| | | | Arts centres | 38 |
| | | | Universities and colleges | 178 |
| | | | Hospitals | 143 |
| | | | Monuments and memorials | 301 |
| | | | Zoos and aquariums | 13 |
| | | | Other kinds in the list (town halls, markets, wineries, airports, ferry terminals, …) | about 2,600 |

The points of interest also carry a `min_zoom` value that Protomaps derives from Wikidata prominence, which gives the map a ready-made "show the important ones first" ranking: Flinders Street Station 11, the Melbourne Convention and Exhibition Centre and Crown 13, the Melbourne Museum, the MCG and Marvel Stadium 14, Rod Laver Arena 15.

### 6.3 What a visitor downloads

Tiles are only requested from zoom 14, so the opening view and the 6-second budget are unaffected. One zoomed screen at zoom 15, measured from the tile files of the widened scope (section 9):

| Place | Desktop 1280 × 800 (about 12 tiles) | Phone 390 × 844 (about 9 tiles) |
|---|---|---|
| CBD (Flinders Street) | 270 KB | 222 KB |
| Footscray | 141 KB | 105 KB |
| St Kilda | 116 KB | 90 KB |
| Box Hill | 94 KB | 71 KB |
| Frankston | 76 KB | 59 KB |

The streets-and-landmarks set alone is about 15 % smaller (63–221 KB on desktop).

For comparison, the MapLibre bundle the site already loads is about 535 KB gzipped.

### 6.4 Does it render?

The curated tiles were served from a local folder and drawn by MapLibre GL JS 6.23.1 in headless Chromium, with a test style that has **no `glyphs` URL and no font files**. Street names along their lines and landmark labels rendered with the browser's fonts, with no console errors or warnings.

| Live site today (Footscray) | The same place with the curated tiles (zoom 15) |
|---|---|
| ![Live Footscray](img/before-live-footscray.png) | ![Spike Footscray](img/after-spike-footscray-z15.png) |

| CBD at zoom 15.5 | CBD at zoom 16 (zoom-15 tiles overzoomed) |
|---|---|
| ![Spike CBD 15.5](img/after-spike-cbd-z15.5.png) | ![Spike CBD 16 overzoomed](img/after-spike-cbd-z16-overzoom.png) |

Overzooming zoom 15 to zoom 16 stays crisp: the Hoddle Grid lanes, the Yarra and the landmarks all read correctly. The clutter in these test images (too many points of interest, heavy railway yards) comes from the deliberately quick test style, not from the data; the project design gives the map lane the task of ranking points of interest by `min_zoom` and drawing railways thinly.

![St Kilda at zoom 15 with the curated tiles](img/after-spike-st-kilda-z15.png)

The MapLibre changelog confirms the mechanism: since version 5.11.0, "If the stylesheet lacks a `glyphs` property at the root level, interpret the `text-font` property as a cascading fallback list of font names and render all text using local or system fonts" [10]. Version 6 added an optional `font-faces` style property for naming self-hosted font files [11], should the owner want one identical font on every device.

### 6.5 Repository and deployment impact

| Item | Effect |
|---|---|
| Repository size | About +43 MB (the tiles are committed so that they deploy with the site) plus about 1 MB of transit line files |
| Files per deployment | About 12,500 of 20,000 |
| First upload | 12,380 files; later uploads skip unchanged files ("Unmodified files will not be … re-uploaded") [13] |
| Build | Vite copies the tiles unchanged; no code change to the build |
| Runtime dependencies | None. The `pmtiles` reader is needed only at build time |
| Licence | OpenStreetMap contributors, Open Database Licence — already credited in the app footer and `public/data/SOURCES.md` |

## 7. Risks and how the design handles them

| Risk | Likelihood | Handling |
|---|---|---|
| The file count creeps past 20,000 (a later zoom-16 set, more data files) | Medium if unchecked | A CI test fails the build above 15,000 files under `public/data/`. Zoom 16 is served by overzooming, not files. |
| Too many landmarks clutter the map (shops and small galleries are points of interest too) | High without curation | Show a fixed list of kinds, ranked by `min_zoom`, with fewer kinds at lower zooms; visual review at six places. |
| Native street and landmark labels collide with the existing HTML labels (suburb, station and park names) | Medium | The two systems do not know about each other. Acceptance tests measure overlaps at zoom 15 and 16 on desktop and phone; the map lane tunes placement, and may move station names to native labels. |
| A requested tile is missing and the SPA fallback returns HTML | Certain at the coast and the metropolitan edge | A protocol handler turns any HTML or error response into an empty tile; a Playwright test at a coastal suburb checks that nothing is drawn and nothing is logged as an error. |
| Dependence on Protomaps' public build for refreshes | Low; refreshes are quarterly | The same curation step reads any PMTiles archive; an independent route exists (planetiler on the 87 MB BBBike Melbourne OpenStreetMap extract) and is documented in the design. |
| OpenStreetMap misses a specific place the owner wants (Footscray Market and Prahran Market are not recorded as markets) | Certain for some places | A pinned list in the configuration with coordinates checked against the place's own website; the data build fails if a pinned place is missing. |
| Repeat visits revalidate every tile (304 responses) | Low | Optional `_headers` rule with a longer cache time for the tile folder, invalidated by renaming the folder when data is rebuilt. |
| Public transport data goes stale (timetable changes, new lines) | Medium over a year | The three line files are rebuilt from the official GTFS data with the same quarterly refresh as the tiles; the build records the GTFS release date. |
| Too many bus stops and bus routes clutter the map | High if shown too early | Bus stops are unlabelled dots from zoom 16 only; bus routes are thin lines behind a legend switch, off by default on phones. |
| Cloudflare changes the free plan | Low | The output is plain files; it moves to any static host unchanged. |

## 8. Specification changes the owner needs to approve

These are the lines in `docs/SPEC.md` that currently forbid the requested behaviour, with the proposed replacement:

1. **MVP, third bullet** — today: "Streets and stations only in the CBD and Southbank."
   Proposed: "Streets, stations and landmarks across all of metropolitan Melbourne from zoom 14, as self-hosted OpenStreetMap tiles for zooms 14 and 15; zoom 16 overzooms them."
2. **Technology** — today: "… files under 25 MiB. No third-party map tiles."
   Proposed: keep both rules and add: "at most 15,000 files under `public/data/` (the free plan allows 20,000 per version); map tiles are generated from an OpenStreetMap extract by a repeatable build step, never fetched from a third party at run time."
3. **"Not now" list** — add nothing; "server, database" stay excluded, and this design needs neither.
4. **Zoom bands** (`src/map/zoomBands.ts` and `orchestrator/CONTRACTS.md`) — the detail band gains street names and landmark labels; the owner decides whether suburb names remain on the map at zoom 15 and above (recommended: yes, Urbanica is a suburb guide).
5. **Maximum zoom** — keep 16 for this round. Raising it to 17 would show the same zoom-15 data enlarged once more; it can be decided later with a screenshot.
6. **Scope of the detail layer** — add: "From zoom 14 the map also shows the metropolitan train, tram and bus network (lines from the Department of Transport and Planning's GTFS data, CC BY 4.0; stops from OpenStreetMap), taxi ranks, a road hierarchy (freeways, arterials, streets, lanes and alleys, footpaths), and small parks. Affordable shopping chains named by the owner (Costco, Panda Mart) are pinned so they can never drop out of the data; other discount chains are shown by default."
7. **Interactive overlays and logos (decided 29 December 2026).** Add: "The detail layers are grouped overlays — streets, public transport (with a bus sub-toggle), affordable shopping, landmarks, parks, taxi ranks — each switched on and off from the legend with an icon, and the choice persists per device. Supermarket and chain branches are drawn with their own brand logos, never labelled \"affordable\", and appear only while the shopping overlay is on."

Two smaller decisions the design leaves to the owner: whether to keep the 102 existing CBD tiles (recommended: remove them; the new set covers the CBD) and whether landmark labels use the system font stack (recommended) or a self-hosted copy of Inter through `font-faces`.

## 9. Widened scope: public transport, taxi ranks, affordable shopping, road types and parks

Requested by the owner after the first draft. Everything below was measured on 29 December 2026 against the same OpenStreetMap extract and against Victoria's official public-transport data.

| Requested | Where the data comes from | How many (metropolitan Melbourne) | What it costs |
|---|---|---|---|
| Metro stations (Melbourne's "metro" is the suburban train network) | OpenStreetMap points of interest in the tiles, kind `station`; cross-checked against the official data | 279 stations (18 metropolitan train lines, plus V/Line stations inside the metropolis) | Already inside the tiles: 25 KB |
| Tram stops | Same, kind `tram_stop` | 1,825 | 195 KB |
| Bus stops | Same, kind `bus_stop` | 19,589 named stops | 2.1 MB |
| Taxi ranks ("taxi stations") | Same, kind `taxi` | 73 ranks, of which 21 carry a name; the rest show as dots | 6 KB |
| Train, tram and bus lines | **GTFS Schedule**, published by the Department of Transport and Planning, Creative Commons Attribution 4.0, updated 26 December 2026 [16]. The archive is 293 MB of timetable data; the build keeps only the route shapes, de-duplicated per route and simplified | 18 train lines, 24 tram routes, 540 metropolitan bus routes | Three small files: train lines ≈ 0.09 MB, tram lines ≈ 0.04 MB, bus routes ≈ 0.91 MB |
| Highways, streets, alleys — different kinds of roads | The `kind_detail` property of the roads in the tiles | Freeways and highways 2,142 segments; arterials 25,999; residential streets 105,034; service roads, lanes and alleys 21,919; footpaths 32,517; railway lines 2,333; tram tracks 695 | No extra files; the property adds a few percent to the road bytes |
| Tram and train lines (geometry) | Two sources that agree: the route shapes from GTFS (coloured per line, the right source for a network map) and the tracks in the tiles (exact street position of tram tracks and railways) | — | Included above |
| Affordable shopping: all branched supermarkets, shops and markets | OpenStreetMap points of interest grouped by name and shop kind into an index (`spike/affordable-shopping-index.json`), plus a pinned list for the places the data misses | **1,886 places**: Aldi 116, Woolworths 200, Coles 175, IGA 140, Foodworks 51, 286 independent and 76 ethnic supermarkets; 218 fruit and vegetable shops; 40 markets; Kmart 47, Target 22, Big W 20, The Reject Shop 41, Daiso 10, Panda Mart 2, Costco 5; 201 op shops (Salvos 55, Vinnies 38, …); Chemist Warehouse 156 and 54 other discount chemists | About 70 KB in the tiles; the index is 361 KB |
| Parks | Existing Vicmap reserves (over 2 ha) plus small parks, gardens and playgrounds from the OpenStreetMap land-use layer | 31,665 small green spaces (16,354 parks, 6,489 gardens, 3,997 playgrounds, 4,800 nature reserves) | 2.0 MB |

Data gap: OpenStreetMap records Footscray Market only as a fruit and vegetable shop and does not record Prahran Market as a market, so the design pins both with checked coordinates.

Store check: the two chains the owner named are as complete in OpenStreetMap as their public footprint suggests — Time Out reported four Costco warehouses in Victoria in September 2026 [17], and Panda Mart's Preston store was reported as its second Victorian store [18]. The pinned list is therefore a safeguard against future tagging changes, not a fix for missing data.

Notes on the public-transport data:

- The official GTFS archive is organised in feeds: metropolitan trains (35 routes, of which 17 are rail-replacement bus routes that must be filtered out, leaving 18 real lines), trams (24 routes), metropolitan and regional buses (765 routes), V/Line trains and coaches, the Overland and SkyBus. Urbanica needs the first three; V/Line lines and stations inside the metropolis come with them at no extra cost.
- Route geometry in GTFS is stored per trip, so the same tracks appear thousands of times. De-duplicating per route and simplifying to about 10 metres shrinks the whole network to about 1 MB.
- The stops in the tiles and the stops in the official data agree closely (19,589 bus stops in OpenStreetMap against 19,578 in the official data inside the metropolitan box; 1,825 tram stops against 2,535 official stop entries, which count each platform separately).

Effect on the free plan: the tile set grows from 12,380 files / 36.7 MB to **12,446 files / 42.7 MB**, and the three line files add about 1 MB and three files. The 15,000-file budget still holds with about 2,500 files to spare.

What the design does about clutter: bus stops appear only as small unlabelled dots from zoom 16; tram stops get names from zoom 15; stations keep their headliner treatment; bus routes are thin lines behind a legend switch (off by default on phones); train lines are shown from zoom 11.5 and tram lines from zoom 13 as the network view, with the tracks drawn exactly from the tiles when zoomed in.

## 10. Sources

All pages read on 29 December 2026.

1. Cloudflare, Static Assets — billing and limitations: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
2. Cloudflare, Workers platform limits: https://developers.cloudflare.com/workers/platform/limits/
3. Cloudflare, Range requests on static assets (same page as 1): "When a request for a static asset includes a `Range` header, Workers returns `200 OK` with the full file instead of `206 Partial Content`".
4. Cloudflare, Static Assets — headers: https://developers.cloudflare.com/workers/static-assets/headers/
5. Cloudflare, R2 pricing: https://developers.cloudflare.com/r2/pricing/
6. Cloudflare, R2 public buckets: https://developers.cloudflare.com/r2/buckets/public-buckets/
7. Cloudflare, Workers KV limits: https://developers.cloudflare.com/kv/platform/limits/
8. OpenFreeMap: https://openfreemap.org/ and https://github.com/hyperknot/openfreemap ; MapTiler: https://www.maptiler.com/cloud/pricing/ ; Stadia Maps: https://stadiamaps.com/pricing/ ; CARTO: https://carto.com/basemaps
9. OpenStreetMap Foundation tile usage policy: https://operations.osmfoundation.org/policies/tiles/
10. MapLibre GL JS changelog, 5.11.0 entry: https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md
11. MapLibre style specification, `glyphs` and `font-faces`: https://maplibre.org/maplibre-style-spec/root/
12. MapLibre style specification, vector sources (`maxzoom` and overzoom): https://maplibre.org/maplibre-style-spec/sources/
13. Cloudflare, Static Assets — direct upload: https://developers.cloudflare.com/workers/static-assets/direct-upload/
14. Protomaps basemap downloads and layers: https://docs.protomaps.com/basemaps/downloads and https://docs.protomaps.com/basemaps/layers ; PMTiles command-line tool: https://github.com/protomaps/go-pmtiles ; PMTiles browser library: https://github.com/protomaps/PMTiles
15. planetiler (independent build route): https://github.com/onthegomap/planetiler ; BBBike Melbourne extract: https://download.bbbike.org/osm/bbbike/Melbourne/
16. Department of Transport and Planning, GTFS Schedule (all metropolitan and regional trains, buses and trams), Creative Commons Attribution 4.0: https://discover.data.vic.gov.au/dataset/gtfs-schedule and https://opendata.transport.vic.gov.au/dataset/gtfs-schedule
17. Time Out, "Costco Australian expansion plans" (four Victorian warehouses, September 2026): https://www.timeout.com/australia/news/costco-is-set-to-open-20-new-stores-across-australia-in-the-next-5-years-020926
18. Yahoo Finance, Panda Mart's Preston store as its second Victorian store: https://au.finance.yahoo.com/news/new-discount-megastore-panda-mart-opens-in-old-bunnings-warehouse-after-chaotic-aussie-entrance-021430390.html ; Consumer Affairs Victoria on Panda Mart: https://www.consumer.vic.gov.au/latest-news/supreme-court-bid-to-close-panda-mart-stores

Evidence files delivered with this study: `img/` (live and test screenshots), `spike/count-metro-tiles.mjs` (tile counts per zoom), `spike/spike-curate-tiles.cjs` (the extraction-to-tiles step used for the measurements).
