# Urbanica (working name): MVP Specification (v2)

First city: Melbourne. **Status: final for build** (owner answers in docs/08-questions-and-answers.md).

Date: 27 December 2026. Replaces the earlier version. Reasons for each technical choice: STACK-AUDIT.md.

## 1. What this is

One map of metropolitan Melbourne built on its **official suburb boundaries**. Everything else is a **module (layer)** on that map.

**Users, in order:** the owner's household learning the city; urban planning professionals viewing it as a portfolio piece; possibly newcomers and visitors later.

**The one job:** show where a suburb is, what it is like, and how it relates to home or work.

**Success test:** someone who does not know Melbourne enters a job location and a possible home suburb, and within 30 seconds can say where each is, how far apart they are and how to travel between them.

**Hard constraints:** free, with no paid plan and no paid API. All code is written by AI agents; no person writes or reviews code.

## 2. Scope

### In the MVP
- Map: suburb boundaries and names, water, faint train lines, region names, council names, city centre, airport.
- On/off switches: suburb names, council names, train lines, distance rings.
- Instant search for suburbs and train stations; addresses and places when the address service is available.
- One home and two workplaces (Work 1, Work 2): set, change, clear. Straight-line distance and direction to each.
- Distance rings (5, 10, 20, 30 km), scale bar, shareable link.
- Suburb card: photo, name, pronunciation, region, short description, up to 3 landmarks, nearest train station, tram routes, best public transport to the city.
- Home to work: driving distance and time; up to 3 public transport options with the best highlighted.
- Public transport travel-time heatmap from any point (0 to 60+ minutes).

### Not in the MVP (do not build)
Cycling times, saved favourites with notes, accounts, database, server code, comments, "report a mistake", safety ratings, rent, density maps, shops or cafés, 3D, map warping, live vehicle positions, search engine pages per suburb, dark mode, other languages.

### Later, as new layers
Access compared with distance from the centre; 20-minute neighbourhoods; official activity centres compared with real street life; growth and housing; café density; shops; rent.

## 3. Architecture: a static site

No application server, database or secret in the browser. Data is prepared by scheduled jobs and published as files. Routing for public transport runs in the visitor's browser.

```
GitHub Actions (free allowance)
  official data -> TypeScript scripts -> static files -> tests -> deploy
Browser
  React app + MapLibre map + Web Worker (journey routing)
```

### Versions (pin exactly and commit the lockfile)

| Tool | Version | Use |
|---|---|---|
| Node.js | 24 LTS, at least 24.15 | build and data scripts |
| TypeScript | 7.1, `strict` | all app and data code |
| React | 19.3 | interface |
| Vite + @vitejs/plugin-react | 8.4 + 6 | build |
| maplibre-gl | 6.x (6.23 or later) | map |
| react-map-gl (maplibre entry) | 8.1.1 | React map components |
| h3-js | 4 | heatmap hexagons |
| minotor | 13.0.5, exact | public transport routing |
| @base-ui/react | 1.x | bottom sheet, search box, switches |
| Tailwind CSS | 4.3 | styling |
| Zustand | 5 | interface state |
| Zod | 4 | validate every data file and external response |
| Biome | 2 | lint and format |
| Vitest, Playwright | 5, 1.66 | tests |
| mapshaper | 0.8 | simplify boundaries while keeping shared borders |
| wrangler | 4 | deploy |

Rules for agents:
- These versions may be newer than your training. **Before using a library, read the installed version's README, type definitions and migration guide.** Do not write its API from memory.
- MapLibre 6 is ES modules only: use named imports and set the worker URL as its v5-to-v6 guide describes.
- Do not upgrade a major version during the MVP. Do not add a dependency without recording why in docs/DECISIONS.md.

### Hosting and portability
Cloudflare Workers static assets (no Worker script), **free plan only**. Do not use R2. No database is needed; do not add D1 without the owner's approval. Keep every built file under 25 MiB and the whole site under 20,000 files (the build checks both). Split any larger future layer into smaller files. The same output folder must work on any static host (Vercel, S3 with CloudFront, a plain web server). Nothing in `src/` may depend on Cloudflare.

### Folder layout
```
src/core/       map, search, pins, panels, state, layer registry
src/layers/     one folder per layer
src/routing/    TravelTimeProvider interface, Web Worker, minotor adapter
scripts/        data scripts (TypeScript), each with a configuration block at the top
public/data/    generated files
content/        suburb text, photo list, review decisions
tests/          unit, browser and accuracy tests
docs/           spec, audit, decisions, progress
```

## 4. Two contracts that protect future changes

### Layer module
Each `src/layers/<id>/` exports one manifest: `id`, `title`, `kind`, `dataUrl` (loaded on first use), `source`, `licence`, `dataDate`, `defaultOn`, `userToggle`, `order`, a `MapLayers` React component, optional `Legend`, optional `CardSection(suburbId)`.
The registry discovers layers automatically. **Adding a layer must not require editing `src/core/`.** All data joins on a stable `suburbId`. A test adds a throwaway layer to prove this.

### Travel-time provider
The interface gets travel times only through:
- `surface(origin, period) -> time per map cell`
- `journeys(from, to, period) -> up to 3 options with legs`

minotor is the first implementation. Only `src/routing/` may import it, so it can be replaced without touching the interface.

### City configuration
The brand may later cover other cities (see BRAND-NAMING-STRATEGY.md). Keep every Melbourne-specific value (bounds, councils, regions, data sources, time zone, anchors) in `config/melbourne/`. Do **not** build city switching or a second city in the MVP.

## 5. Data

Verify each source, licence and format at build time. If one has changed, stop and report.

| Data | Source | Notes |
|---|---|---|
| Suburb boundaries | Vicmap Admin localities, Data Vic, CC BY 4.0 | official |
| Regions | Plan Melbourne's six metropolitan regions, by council | verify list below |
| Water | page background is water colour, land is drawn from all Victorian localities | if the bay or lakes render wrongly, use OpenStreetMap water polygons |
| Timetables | Transport Victoria "GTFS Schedule", CC BY 4.0, no key | see below |
| Roads for driving | OpenStreetMap extract (Geofabrik), clipped to Melbourne | ODbL |
| Landmarks and facts | Wikipedia, Wikidata, OpenStreetMap | attribute |
| Photos | Wikimedia Commons | free licences only |
| Address search (live, optional) | photon.komoot.io | no availability guarantee |

No third-party map tiles. Data for later layers: see docs/13-data-sources.md (not part of the MVP).

**Scope: everything called Melbourne**, meaning metropolitan Melbourne (the 31 metropolitan councils, plus the part of Mitchell Shire inside the urban growth boundary, as Plan Melbourne does). Not only the City of Melbourne council. Separate cities such as Geelong are excluded. Coverage is every locality in these councils:
- **Inner:** Melbourne, Port Phillip, Yarra
- **Inner South East:** Bayside, Boroondara, Glen Eira, Stonnington
- **Eastern:** Knox, Manningham, Maroondah, Monash, Whitehorse, Yarra Ranges
- **Southern:** Cardinia, Casey, Frankston, Greater Dandenong, Kingston, Mornington Peninsula
- **Western:** Brimbank, Hobsons Bay, Maribyrnong, Melton, Moonee Valley, Wyndham
- **Northern:** Banyule, Darebin, Hume, Merri-bek, Mitchell (metropolitan part), Nillumbik, Whittlesea

### Timetable rules
- The download is large and is **a zip of zips, one per transport mode**. Use metro train, tram, metro bus and regional train. Merge them, keeping ids unique across modes.
- The feed covers only a limited period ahead. Build one timetable each for a weekday, a Saturday and a Sunday inside that period. **Skip public holidays and, where the feed allows, school holidays**; record the dates used and show them to users.
- A weekly GitHub Actions job rebuilds, tests and deploys. It **commits `data-status.json` on every successful run**, because GitHub disables schedules in public repositories after 60 days without activity.
- If a rebuild fails, keep the last good version and open a GitHub issue. If the timetable has expired, show a visible warning in the app.

### Driving
Compute a suburb-centre to suburb-centre matrix (distance and time) with OSRM inside GitHub Actions. Show it as "typical drive between suburb centres, without traffic", with an "Open in Google Maps" link for the exact addresses. Publish data derived from OpenStreetMap under ODbL.

### Content rules
- All suburbs get a card. Write in batches by region; unreviewed ones are labelled.
- The coding agent writes descriptions during the build session. **No paid or live AI service.**
- Description: 50 to 80 words about the suburb's character, main street and main role in the city (for example shopping and cafés), plain English, only from collected facts, no judgements about residents, safety or wealth, source linked. Text based on Wikipedia is CC BY-SA.
- Landmarks: places inside the boundary with a Wikipedia article, ranked by 12 months of page views; no schools, stations or post offices; fewer than 3 when there are fewer; never invent one. The review tool lets the owner pin or remove landmarks (popularity plus manual choice).
- Pronunciation: written respelling from a reliable source, plus a play button using the device's voice. Hide the text if unsourced; hide the button if no suitable voice exists or it says the name badly.
- Photo: Wikimedia now; the owner's photos in `content/photos/` override later. Credit and licence shown, resized, self-hosted. No AI images or Street View. None available: show the suburb outline.
- `npm run review` opens a local page to Approve, Edit or Reject text and photos. Unreviewed text shows "Not yet checked"; unapproved photos are hidden.

## 6. Features and checks

### Map and search
- Always opens on the whole of metropolitan Melbourne with a title, legend and the prompt "Search where you work". The title changes to the region or suburb under the mouse (on a phone, the tapped one).
- Names appear by importance without overlapping. Tapping a suburb highlights it and opens its card; Esc closes it.
- Suburb and station search is local and instant. Address search starts at 3 characters after 300 ms, limited to Melbourne, cancels stale requests, and fails quietly. Everything is usable by keyboard.

### Home, work, distance, link
- Set, change and clear home, Work 1 and Work 2. The comparison card shows home to each workplace. Straight-line km and compass direction, labelled "not travel distance".
- Rings centre on the city, and on Work 1 once set; the user can switch them to Work 2.
- The link holds suburb ids only, never an exact address. Opening it restores the view.

### Public transport and heatmap
- Runs in a Web Worker with timetables loaded on first use.
- Any map point is an origin: query from nearby stops (up to 8 within the walking limit: 15 minutes by default, adjustable to 20), add walking time (4.8 km/h, straight line x 1.3), keep the best. Values are configurable.
- Periods: weekday morning, departing 8:00 (default), weekday midday, weekday evening, Saturday, Sunday. For each, sample several departures in the hour and use the median.
- Heatmap direction is "where can I go from here". Reverse (arrive by a time) is later.
- Heatmap: H3 hexagons, colour-blind-safe scale, legend, tap a second point for time and legs. No stop dots at city zoom.
- Home to work: up to 3 distinct options (fastest, fewest changes, train and tram only) with total time, changes, walking time and line names.
- Label "estimated from the timetable, not live". Show "no reasonable route" rather than a guess.

## 7. Design
- Phone first; desktop second. The app is named Urbanica.
- English only now, prepared for Persian later: all interface text in one file, and CSS logical properties so right-to-left works.
- Apple-like: calm, generous space, 14 px rounded panels, soft shadow, slight translucency, short transitions, reduced motion respected.
- Font: `-apple-system, BlinkMacSystemFont, "Inter", sans-serif`, Inter self-hosted. **Never bundle SF Pro.**
- Text `#1d1d1f`, secondary `#636366`, one accent `#0a66d8`.
- Desktop: 360 px left panel (search and suburb card), switches top right, comparison card bottom right, legend, scale and credits bottom left.
- Phone: full-screen map, search on top, bottom sheet opening low (name, pronunciation, Home/Work); swipe up for the rest; "Compare" view when both pins are set.
- Design the states: first visit, loading, no result, no photo, fewer than 3 landmarks, no station or tram, expired timetable.
- WCAG 2.1 AA, 44 px touch targets, never colour alone.
- Visual style, not code, comes from this project's mockup. Do not copy SwissReach's SBB styling.

## 8. Automated quality gates (no human code review)

Deploy only when all pass in GitHub Actions:
1. Type check, Biome, unit tests.
2. Data tests: every suburb has one valid record, files under size limits, known landmarks inside their suburbs.
3. Playwright on Chromium, WebKit and Firefox, desktop and phone sizes, with screenshot comparison.
4. Routing accuracy against **r5py** (Python, JDK 21, test only) on 200 fixed trips: median difference at most 5 minutes, 90% within 15 minutes. Investigate failures; never widen limits without recording why.
5. Performance budget: main content within 2.5 s on a mid-range phone over 4G, panels respond within 200 ms.

Every bug fix adds a test.

## 9. Publishing
Open to anyone with the link, on the free Cloudflare address. No accounts. Statistics only through Cloudflare Web Analytics (free, cookie-free). "About and credits" lists data sources, licences, dates and says that typed addresses go to Photon. One title, description and link preview image. Code licence MIT. The repository is private while the project is planned; see docs/11-open-questions.md before making anything public.

## 10. Milestones

Priority: the owner's daily use first, portfolio polish second. Target: ready to show employers within 2027.

**M0. Prove the risks before building the interface.**
a. Parse the real Victorian feed with minotor and find known trips.
b. Each timetable file is under 25 MiB and reaches the browser compressed (target under 8 MB; decompress in the worker if the host does not).
c. Heatmap from an arbitrary point under 1.5 s with 4x CPU slowdown.
d. r5py comparison within the limits in section 8.
e. MapLibre 6 with react-map-gl builds and renders on all three browsers.
Report the numbers. **If a, c or d fails and cannot be fixed, stop** and propose plan B: precompute travel times with r5py into static files behind the same TravelTimeProvider interface.

**M1. Find and compare.** Boundaries, regions, train lines, search, pins, distance, rings, scale, link, phone layout, layer test, automatic deploy.
**M2. Suburb cards.** Content scripts, review tool, photos, landmarks, pronunciation, station and tram routes. Spot-check 20 suburbs against sources and report.
**M3. Getting around.** Heatmap, journey options, best to city, driving matrix, weekly rebuild, failure states, credits page.

Each milestone: all gates pass on the deployed site, then record progress.

## 11. Reuse of prior work
- **Reuse with credit (MIT):** github.com/filippofinke/swissreach (worker, minotor use, hexagon heatmap, journey panel) and github.com/aubryio/minotor. SwissReach has no tests: port what you need and test it here. Keep licence notices.
- **Ideas only (no licence found):** abhilashvenkatesh/melbourne-cartogram, FlorentB974/mini-melb, ClayborneYeounjunLee/tonggeun-mel, KataLiu/suburban-insight. Read their documentation; do not copy or translate code.
- Recheck licences before reusing anything.

## 12. What the owner provides, once
A Cloudflare API token and account id, saved as GitHub secrets, and Web Analytics switched on. The agent gives click-by-click instructions. Reviewing photos and text is optional and does not block release.
