# Urbanica: unified specification and blueprint (v4)
27 December 2026. **The only specification.** docs/archive/ is history, not instructions.

## Product
A tour guide for someone walking Melbourne for the first time: **the most essential facts in the fewest words**. First a personal tool, then a showcase of AI, map and design skill. Free to run; built by AI.

## MVP
- Map of all metropolitan Melbourne: the 31 metropolitan local government areas listed once in `config/city.json` → `metro.lgaNames`, each complete; the displayed perimeter is derived by dissolving their Vicmap Admin polygons (`docs/GEOGRAPHIC-SCOPE.md`). Mitchell Shire, the Urban Growth Boundary, the Metropolitan Planning Levy area and the ABS Greater Melbourne GCCSA are not part of the coverage. Opens on the full metropolitan overview, which is also the minimum zoom (the fit for the current viewport; the map cannot zoom out further — owner request) — council names, the Melbourne central-city callout and Metropolitan Activity Centre markers; locality names appear from the locality zoom band (`inner` = Melbourne, Port Phillip, Yarra councils plus South Yarra, Prahran, Windsor, Toorak still flags the inner localities). Interfaces and zoom bands: `orchestrator/CONTRACTS.md`.
- Faint locality outlines and zoom-dependent names, water, main parks everywhere; council (LGA) labels at the overview. From zoom 14, all of metropolitan Melbourne shows roads of every kind, railway lines and tram tracks, every railway station, tram stop and bus stop, taxi ranks, rivers, parks and landmarks, as self-hosted OpenStreetMap tiles for zooms 14 and 15; zoom 16 overzooms them. Train lines are shown from zoom 11 and tram lines from zoom 12.5; bus routes from zoom 14.5, behind the public-transport overlay's bus sub-toggle. Every detail layer group is an interactive overlay — a tick-untick legend row with an icon — above the unchanged base map, and the choice persists per device. Affordable shopping is shown with names: markets (including the pinned Footscray and Prahran markets), fruit and vegetable shops, discount chains (Costco, Panda Mart, Kmart and the chains listed in `config/city.json`), op shops and chemists; supermarkets and chains draw with their own brand logos (self-hosted sprite), never labelled "affordable", and only while the shopping overlay is on; independents use class dots.
- Suburb search; preview panel for every suburb; full page for the CBD (`melbourne`) and Carlton only.
- Real sourced guide line and six tiles for those two as `draft`; all else placeholders.

**Not now:** home/work, distances, travel times, routing, address search, sub-areas, dark mode, favourites, map modes, accounts, server, database.

### After the MVP (started 29 December 2026)
- The affordability tile (labelled "Rent") for every suburb comes from the Homes Victoria Rental Report (moving annual median weekly rent, CC BY 4.0), shown as "Median rent $N weekly" with its year and source. A hand-written figure is used only where the report has none.
- The 35 inner-Melbourne suburbs get sourced draft content, one council at a time. Everything else stays placeholders.
- The map moves to show a selected suburb that is not fully in view.
- Landmark data for the CBD is prepared from OpenStreetMap for a later map layer.
- Socio-economic profile (owner-approved 30 December 2026): ABS SEIFA 2021 IRSAD deciles by suburb/locality (CC BY 4.0; `public/data/seifa.json`, built by `scripts/data/build-seifa.mjs` from the ABS web service). The suburb preview shows a labelled stars row under the guide line — one-line heading "Socio-economic profile" with an information icon, stars = decile ÷ 2 with half-stars, and an income grade under the stars (Upper-income / Upper-middle-income / Middle-income / Lower-middle-income / Lower-income for deciles 9–10 / 7–8 / 5–6 / 3–4 / 1–2; legend bands use the same grades). No subtitle or numeric score is shown in the row; the information disclosure explains that the grade summarises income, education, occupation and housing in the 2021 Census (ABS SEIFA IRSAD), that the "income" wording is shorthand for that full profile, that it is relative to Australian suburbs and describes the area, not individual residents, and gives the numeric detail and source. An off-by-default map layer shades suburbs in five teal bands (deciles 9–10 darkest to 1–2 palest; no ABS score = neutral grey), controlled from the floating map key, where its legend section appears only while on. Suburbs with no ABS score show "Not available", never an invented value.
- Land-use character (owner-approved 30 December 2026): planning-scheme zone area shares by suburb (Vicmap Planning PLAN_ZONE, CC BY 4.0, updated weekly; `public/data/land-use.json`, built by `scripts/data/build-land-use.mjs`, which intersects the zones of the 31 metropolitan LGAs plus the Port of Melbourne scheme with the suburb polygons at build time; all 546 suburbs covered). Categories: residential, commercial, green, industrial, rural and other (public/special use, future urban, transport, water/unzoned); mixed-use and precinct zones (MUZ, PDZ, PRZ, CDZ) split 50/50 residential/commercial. The suburb preview shows a "Land-use character" row under the socio-economic profile — one-line heading with an information icon, the dominant label on the right ("Mostly X" at 50% or more, "Largely X" at 35% or more and 15 points clear, otherwise "Mixed"), and a stacked composition bar with each material category's percentage; never stars. The information disclosure explains that planning zones are permitted use, not observed use, and gives the retrieval date, the split rule and the source. An off-by-default map layer shades each suburb by its dominant category (sand residential, amber commercial, green, grey-purple industrial, pale olive rural, muted mixed), stronger as the dominant share grows, controlled from the floating map key's "Area character" group; it is mutually exclusive with the socio-economic profile layer — one choropleth at a time, switching swaps the legend section and keeps the camera and selection.

## Content rules
Guide line up to 15 words; tiles up to 4: lifestyle, affordability (housing price level), area type, transport, known for, essentials.
`placeholder` shows "Coming later". `draft` and `verified` need source and date; `draft` shows "Not yet checked". Never invent a figure or grade; no subjective class labels in content (no "working-class", "affluent", "poor", "old money" or similar). The one approved exception is the measured ABS socio-economic profile above, shown only with its neutral label, income-grade shorthand and information disclosure explaining the full measure and its date.

## Experience and design
Follow docs/assets/concepts: the calm overview of 03, the six-tile panel of 05. Ignore their figures, labels, geography, nav links, dark screens and third column.
- Desktop: logo and search on top, floating left panel, map dominant. Phone first: bottom sheet.
- Hover previews, click locks, double-click zooms, tap on phone, zoom buttons, Escape clears, keyboard list alternative. The map key floats compactly at the bottom-right (roads, public transport, stops, places; no coverage/centres group); areas beyond the 31 councils are labelled "Outside metropolitan Melbourne"; choosing a council highlights its area with a bold, larger name; lengthy data credits sit behind an information disclosure.
- Selected suburb: blue outline, pale blue fill. Large sans name. Font `-apple-system, BlinkMacSystemFont, "Inter", sans-serif`; never ship SF Pro.
- Text `#1d1d1f`, accent `#1a5cff` (darken where contrast requires), soft 16 px panels. Colours as variables.
- WCAG 2.2 AA, 44 px targets, reduced motion. English strings in src/i18n, logical CSS properties.

## Technology
TypeScript, React, Vite, React Router, MapLibre (react-map-gl), Zustand, Zod, Base UI, Tailwind, Biome, Vitest, Playwright; exact versions in package.json. Node 24. Read installed docs before using a library.
Static site on Cloudflare's free plan (no R2), SPA fallback for direct page loads, files under 25 MiB. No third-party map tiles. At most 15,000 files under `public/data/` (the free plan allows 20,000 per version) and no file over 1 MB there (the searchable index is its one exception, ≤ 3 MB — orchestrator/CONTRACTS-DETAIL.md §6). Map tiles and public-transport lines are generated by repeatable build steps from OpenStreetMap and from the Department of Transport and Planning's GTFS data (CC BY 4.0) and are never fetched from a third party at run time. Cloudflare Web Analytics only.
Data: Vicmap Admin bounded localities and LGA polygons (CC BY 4.0; catalogue publisher Department of Transport and Planning) simplified with measured displacement keeping shared borders; strategic-centre points from Vicmap Planning activity-centre zones and gazetted localities (Plan for Victoria names and status); parks from Vicmap Features of Interest reserves (CC BY 4.0) — the VEAC open space inventory it replaced needs a Datashare account; Map detail tiles (roads, rail, water, parks, stops, landmarks, shopping) from OpenStreetMap (ODbL) through the Protomaps daily build, self-hosted; train, tram and bus lines from the Department of Transport and Planning's GTFS Schedule (CC BY 4.0); socio-economic profile from ABS SEIFA 2021 IRSAD by suburb/locality (CC BY 4.0); land-use character from Vicmap Planning planning-scheme zones (CC BY 4.0). Credit all. More sources: 13-data-sources.md.

## Contracts
src/core/contracts.ts (content schema, polygon properties, data paths) and src/core/store.ts (hover and selection) connect the parts. `suburbId` = lowercase name with hyphens; CBD is `melbourne`. Content: content/<suburbId>.json matching `suburbContent`; missing file means placeholders. Entry points: src/map/MapView.tsx, src/features/Home.tsx, src/features/SuburbPage.tsx (default exports).
Each map layer lives in src/layers/<id>/; adding one must not edit src/core.

## Agents and ownership
| Agent | Owns |
|---|---|
| A lead | root files, src/app, src/core, scripts/ci, .github, tests, docs |
| B data | scripts/data, config, public/data |
| C map | src/map, src/layers |
| D interface | src/design, src/features, src/i18n |
| E content | content |
| Coordinator | `docs/PLAN.md`. Writes the round plan and reviews the work; merges no code. |

Every agent also owns docs/progress/<letter>.md. **Only A merges.**

## Quality gates
Type check, Biome, tests, build and lane check on every pull request, and every `content/*.json` must pass the content schema in CI. Before release: Playwright on Chromium, WebKit and Firefox at phone and desktop sizes; main content within 6 s on the Lighthouse mid-range-phone profile (4× CPU throttle, Slow 4G 1.6 Mbps / 150 ms RTT). The MapLibre bundle (~535 KB gzip ≈ 2.7 s wire on that profile) puts the physical floor near 3.2 s, and GitHub runners add ±10 % noise (the same code measured 4664–5162 ms), so the 6 s bar stays green on a slow runner while catching data-path regressions (double fetches +1 s, sequential loads +2.5 s) rather than engine size. Owner decisions 28 December 2026; the original 2.5 s bar predates the MapLibre bundle measurement.

## Done
A first-time visitor on a phone can find any suburb and see where it sits; the CBD and Carlton show real sourced content; adding content needs no code change.
