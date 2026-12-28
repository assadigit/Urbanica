# Urbanica: unified specification and blueprint (v4)
27 December 2026. **The only specification.** docs/archive/ is history, not instructions.

## Product
A tour guide for someone walking Melbourne for the first time: **the most essential facts in the fewest words**. First a personal tool, then a showcase of AI, map and design skill. Free to run; built by AI.

## MVP
- Map of all metropolitan Melbourne: the 31 metropolitan local government areas listed once in `config/city.json` → `metro.lgaNames`, each complete; the displayed perimeter is derived by dissolving their Vicmap Admin polygons (`docs/GEOGRAPHIC-SCOPE.md`). Mitchell Shire, the Urban Growth Boundary, the Metropolitan Planning Levy area and the ABS Greater Melbourne GCCSA are not part of the coverage. Opens on the full metropolitan overview — council names, the Melbourne central-city callout and Metropolitan Activity Centre markers; locality names appear from the locality zoom band (`inner` = Melbourne, Port Phillip, Yarra councils plus South Yarra, Prahran, Windsor, Toorak still flags the inner localities). Interfaces and zoom bands: `orchestrator/CONTRACTS.md`.
- Faint locality outlines and zoom-dependent names, water, main parks everywhere; council (LGA) labels at the overview. Streets and stations only in the CBD and Southbank.
- Suburb search; preview panel for every suburb; full page for the CBD (`melbourne`) and Carlton only.
- Real sourced guide line and six tiles for those two as `draft`; all else placeholders.

**Not now:** home/work, distances, travel times, routing, address search, sub-areas, dark mode, favourites, map modes, accounts, server, database.

### After the MVP (started 29 December 2026)
- The affordability tile for every suburb comes from the Homes Victoria Rental Report (moving annual median weekly rent, CC BY 4.0), shown as "Median rent $N weekly" with its year and source. A hand-written figure is used only where the report has none.
- The 35 inner-Melbourne suburbs get sourced draft content, one council at a time. Everything else stays placeholders.
- The map moves to show a selected suburb that is not fully in view.
- Landmark data for the CBD is prepared from OpenStreetMap for a later map layer.

## Content rules
Guide line up to 15 words; tiles up to 4: lifestyle, affordability (housing price level), area type, transport, known for, essentials.
`placeholder` shows "Coming later". `draft` and `verified` need source and date; `draft` shows "Not yet checked". Never invent a figure or grade; no class labels.

## Experience and design
Follow docs/assets/concepts: the calm overview of 03, the six-tile panel of 05. Ignore their figures, labels, geography, nav links, dark screens and third column.
- Desktop: logo and search on top, floating left panel, map dominant. Phone first: bottom sheet.
- Hover previews, click locks, double-click zooms, tap on phone, zoom buttons, Escape clears, keyboard list alternative.
- Selected suburb: blue outline, pale blue fill. Large sans name. Font `-apple-system, BlinkMacSystemFont, "Inter", sans-serif`; never ship SF Pro.
- Text `#1d1d1f`, accent `#1a5cff` (darken where contrast requires), soft 16 px panels. Colours as variables.
- WCAG 2.2 AA, 44 px targets, reduced motion. English strings in src/i18n, logical CSS properties.

## Technology
TypeScript, React, Vite, React Router, MapLibre (react-map-gl), Zustand, Zod, Base UI, Tailwind, Biome, Vitest, Playwright; exact versions in package.json. Node 24. Read installed docs before using a library.
Static site on Cloudflare's free plan (no R2), SPA fallback for direct page loads, files under 25 MiB. No third-party map tiles. Cloudflare Web Analytics only.
Data: Vicmap Admin bounded localities and LGA polygons (CC BY 4.0; catalogue publisher Department of Transport and Planning) simplified with measured displacement keeping shared borders; strategic-centre points from Vicmap Planning activity-centre zones and gazetted localities (Plan for Victoria names and status); parks from Vicmap Features of Interest reserves (CC BY 4.0) — the VEAC open space inventory it replaced needs a Datashare account; CBD street tiles from OpenStreetMap (ODbL), self-hosted. Credit all. More sources: 13-data-sources.md.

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
