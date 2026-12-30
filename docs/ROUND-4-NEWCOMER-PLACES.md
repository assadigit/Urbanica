# Round 4: practical places for newcomers

**Status:** in progress (PR A shipped first; PR B and PR C follow). · **Base:** `main` at `ef188e5d` (the deployed 8,223-tile detail set). · **Prompt:** the Round 4 kickoff (newcomer-practical categories), implementing the recon of `download/urbanica-osm-recon-category-ideas.md` (30 December 2026).

## 1. Goal

A newcomer opens the map at zoom 15 anywhere in metropolitan Melbourne and sees the practical, money-saving places: cheap eats, ALDI/Foodworks, Chemist Warehouse-class chemists, Middle-Eastern and Iranian grocers, medical centres, banks, community centres, budget gyms, aquatic centres, government service sites, free BBQs and outdoor gyms — with beaches drawn on the coast and libraries re-framed — while the deployment stays at ~9,780 of 20,000 files and every gate stays green.

## 2. The iron law: enrich, never multiply

All new POI kinds go **inside the existing z14/z15 tiles**. No new tile pyramids, no zoom-16 tiles, no per-suburb data files. Expected cost: +1–2 files (`services.json`, this note), tiles grow ~+425 KB inside the existing 20.1 MB (gate allows 70 MB), largest tile ~45–50 KB (gate allows 1 MB). The opening view fetches no tiles, so the 6-second budget is untouched (all new layers draw from zoom ≥ 14 for beaches/polygons, ≥ 15 for points).

## 3. The three moves (three PRs, smallest blast radius first)

- **PR A — retail kinds (Move 1).** Six new `shopping` kinds through the existing pipeline (`shoppingKind()`, `shopping.json`, search index, pinning, dedup): `cheap_eats` (fast food + food courts, ~2,830), `budget_supermarket` (ALDI/Foodworks, ~310), `discount_chemist` (~210), `middle_east_grocer` (~50–90, reviewed), `iranian_grocer` (pipeline ~4; the curated 40–60 land with PR C), `printing` (~110), `bicycle_shop` (~140). Plus the op-shop chain list (Vinnies, Salvos, Savers, Red Cross, RSPCA, Uniquely — recovering ~150 misclassified outlets) and Best & Less, Daiso, Miniso, Typo on the discount chains. High-count kinds draw as named dots from zoom 15.5 (the fruit_veg pattern); the curated grocers are pins with their own colours (Middle-Eastern crimson, Iranian saffron).
- **PR B — services + facilities layers (Move 2).** Two new z15-only tile layers: `services` (named: medical_centre ~900–1,050, bank ~431, community_centre ~457, budget_gym ~120, aquatic_centre ~100, government_service curated) and `facilities` (nameless dots: bbq ~841, outdoor_gym ~291, bicycle_repair ~162, picnic_site ~354). Beach polygons join the parks scenery layer (`kind=beach`, sand fill, z14). A `services.json` index (+1 file) for gate parity. Libraries are a legend/i18n reframe only.
- **PR C — curated lists (Move 3).** The `shopping.pinned` / `services.pinned` mechanisms inject: the government services directory (~35 Centrelink/Services Australia sites, from OSM's own office data — the Protomaps `pois` layer carries no offices), and the Iranian business directory (the owner's explicit priority, target 40–60 verified groceries/bakeries/butchers/sweets/spice shops around Stud Road–Dandenong "Little Persia", Springvale, Noble Park, Endeavour Hills, Glen Waverley, Wheelers Hill, Coburg/Fawkner, CBD; every entry with an ODbL-safe source and coordinate derivation). Iranian restaurants (cuisine=persian) are logged for a future food round. After owner approval, the verified places go back into OpenStreetMap itself — the only way "as much as possible" compounds.

## 4. Ground truth this round respects (recon §8, verified against 20261228.pmtiles)

- The `pois` layer carries only `name`, `kind`, `kind_detail`, `min_zoom` — no brand, cuisine, diet, access or fee. All chain matching is name-based (the `shoppingKind()` pattern proven by Kmart/Panda Mart).
- `kind_detail` on `sports_centre` carries the sport (aquatic centres derive from `swimming`).
- Office POIs do not exist in the build — government services can only be curated.
- `cuisine` does not survive — Iranian matching is name-only with word-boundary-safe patterns (`\b(persian|iranian|iran|tehran|…)\b`; never bare `ir[ao]n` — "Ironman 4x4", "Flatiron", "Clothing And Ironing" are real false positives; "saffron" is curated-only).
- Beaches exist as nameless `landuse` polygons — scenery, not POIs.

## 5. Out of scope (explicit)

ATMs (fee-free status is not derivable), bulk-billing claims (the label says "medical centre", never "bulk billing", until an external dataset is sourced), picnic tables (too dense), schools/childcare, halal restaurant markers, zoom-16 anything, per-suburb files, a second tile pyramid.

## 6. Gates

`scripts/data/data.test.mjs` gains per-kind minimums (metropolitan only): >2,500 cheap_eats, >250 budget_supermarket, >180 discount_chemist, >40 middle_east_grocer, >30 iranian_grocer (raised from >0 by PR C), >80 printing, >100 bicycle_shop, >300 op_shop, >800 medical_centre, >350 bank, >400 community_centre, >700 bbq, >250 outdoor_gym. `tests/e2e/detail.e2e.ts` gains the newcomer pin/dot gates at the contract zooms. `tests/assets-budget.test.ts` is unchanged — the budgets hold by construction.

## 7. Verification record

(to be filled as each PR lands)
