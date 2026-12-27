# Urbanica (working name): MVP Specification (v3)

Date: 27 December 2026. **Source of truth.** Replaces v2 and the handoff in docs/inner-melbourne-handoff/ (kept as background only).

## 1. The idea
Someone who has never been to Melbourne walks through its streets for the first time, and a tour guide tells them the essentials of each area: what it is known for, its price level, what kind of place it is. **The most useful information in the fewest words.**

**For:** first the owner, to learn Melbourne; second, a showcase of AI use, data and map visualisation and product design.

**Constraints:** free (no paid plan or API). All code written by AI agents.

## 2. MVP scope
**Area:** all of metropolitan Melbourne (the 31 metropolitan councils, plus the part of Mitchell Shire inside the urban growth boundary). Separate cities such as Geelong are excluded. The map **opens on inner Melbourne**.

| Tier | Where | What |
|---|---|---|
| Street detail | CBD (suburb "Melbourne", including Flinders Street) and Southbank | streets, major places, stations on zoom |
| Outlines | everywhere else | faint suburb boundaries, names, water, main parks |

Every suburb is clickable with a preview panel or placeholders.

**Content filled first (later):** the Melbourne, Port Phillip and Yarra councils, plus South Yarra, Prahran, Windsor and Toorak.

**Build:**
- The homepage map: the most important deliverable.
- Suburb search.
- Preview panel: tour-guide line, six tiles, placeholders where data is missing.
- A full-page template, demonstrated on **the CBD and Carlton** only.
- Street detail for the CBD and Southbank.
- Phone and desktop.

**Do not build:** home and work, distances, rings, travel times, routing, driving, heatmap, address search, street detail elsewhere, sub-areas, dark mode, favourites, map mode buttons, comparison, accounts, database, server code.

Prepare only: the layer contract, the city configuration folder and an empty `TravelTimeProvider` interface. See LATER-TRAVEL.md.

## 3. Content
### Preview panel
1. Large suburb name.
2. **Tour-guide line**, at most 15 words.
3. Six tiles, each value at most 4 words: Lifestyle, Affordability, Area type, Transport, Known for, Everyday essentials.
4. Button to the full page where one exists.

- Affordability: price level of housing (never of people) and weekly rent with dwelling type, period and source.
- Area type: residential, mixed-use, commercial and so on. No class labels.
- Transport and essentials: facts and counts. Grades only once a written scoring rule exists.

### Full page (template)
Overview, photo, pronunciation (text and device-voice button), 3 landmarks, transport, essentials, housing, sources.

### Data rules
- Every field has a status: `placeholder`, `draft` or `verified`.
- A placeholder shows "Coming later". **Never show an invented number, grade or label.**
- `draft` and `verified` need a source and date; `draft` shows "Not yet checked". Tests enforce this.
- MVP fills what official data gives (names, boundaries), **plus a real, sourced tour-guide line and six tiles for the CBD and Carlton**, as `draft`. Anything without a source stays a placeholder.

## 4. Map and interaction
- Look: calm and Apple-like, as in concept 3 and the City of Melbourne screenshot: pale land, clean boundaries, blue water, green parks, quiet small labels.
- Overview: faint boundaries, names, water and main parks. Street detail appears on close zoom inside the detail area only; its edge must look intentional, not broken.
- Desktop hover previews, click locks, double-click zooms. Phone tap opens a bottom sheet. Always show zoom buttons. Escape clears. Fully usable by keyboard, with a list alternative.
- The boundary layer supports nested sub-areas. Draw none in the MVP.

## 5. Design
- Left floating panel on desktop, map dominant, no three columns. Phone first.
- `-apple-system, BlinkMacSystemFont, "Inter", sans-serif`; never bundle SF Pro. Large sans-serif suburb names.
- Selected area: blue outline, light fill. Layout of the six tiles as in concept 5.
- Ignore invented figures, "class grade", Walk Score and wrong geography in concept images.
- Name shown: Urbanica. English now; text in one file and CSS logical properties so Persian can follow.
- Colours as variables so dark mode can follow. WCAG 2.2 AA, 44 px touch targets.

## 6. Technology
Static site on Cloudflare Workers static assets, free plan, no R2, no database.

| Tool | Version |
|---|---|
| Node.js | 24 LTS |
| TypeScript (strict) | 7.1 |
| React, React Router | 19.3, 8.5 |
| Vite | 8.4 |
| maplibre-gl, react-map-gl | 6.x, 8.1.1 |
| @base-ui/react, Tailwind CSS | 1.x, 4.3 |
| Zustand, Zod | 5, 4 |
| Biome, Vitest, Playwright | 2, 5, 1.66 |
| mapshaper, wrangler | 0.8, 4 |

Read the installed version's documentation before using it; these may be newer than your training.

- Boundaries: Vicmap Admin localities (CC BY 4.0) for the whole coverage area, simplified while keeping shared borders.
- Water and main parks: simplified static layers (parks from the VEAC open space inventory, CC BY 4.0; keep only larger parks).
- Streets: self-hosted vector tiles for the CBD and Southbank only, built from OpenStreetMap (ODbL). The detail area is a polygon in `config/melbourne/`, so widening it is a data change and a rebuild. No third-party tile service.
- Files under 25 MiB, fewer than 20,000.
- Each layer lives in `src/layers/<id>/` with title, data, source, licence, date and map components; adding one never edits `src/core/`. All data joins on a stable `suburbId`.
- City-specific values live in `config/melbourne/`.
- Full-page addresses are `/suburbs/<id>`; direct loading must work.
- Cloudflare Web Analytics only (cookie-free). Credits page lists sources.

## 7. Quality gates (before every deploy)
Type check, Biome, unit tests; data-status tests; Playwright on Chromium, WebKit and Firefox at phone and desktop sizes with screenshots; main content within 2.5 s on a mid-range phone.

## 8. Milestones
- **M0:** prove metropolitan boundaries (file size and phone speed), water and parks, CBD street tiles and MapLibre in all three browsers. Report and wait.
- **M1:** homepage map, search, interactions, preview panel with placeholders, phone layout, deploy.
- **M2:** full-page template for the CBD and Carlton, data schema and status rules, layer proof test, credits page.

**Done when:** a newcomer can open the homepage on a phone, find any of the areas and understand where it sits; and filling real data later needs no code change.

## 9. Owner provides once
Cloudflare API token and account id as GitHub secrets; Web Analytics switched on.
