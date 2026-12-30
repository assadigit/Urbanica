# Round 4: practical places for newcomers

**Status:** the curated assets now live on the release tree as the **newcomer layer** (`public/data/newcomer.json` + `src/layers/newcomer`, PR `feature/round4-newcomer-layer`) — the owner's consolidation direction of 30 December 2026: *add the data on top of what is established, without clashing, deleting or disrupting*. The full pre-v1.3 implementation (PRs #101/#105/#106, all green on their base) remains preserved on its branches as the record of the complete three-move design; see §7's state note and §8 for the port. · **Base:** `main` at `ef188e5d` → `2df7b81` (pre-v1.3) → `20de4e38` (the release tree). · **Prompt:** the Round 4 kickoff (newcomer-practical categories), implementing the recon of `docs/progress/evidence/ROUND-4/osm-recon-category-ideas.md` (30 December 2026).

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

> **State at close of session (30 December 2026):** the round is implemented in full and green on the pre-v1.3 detail tree (PRs #101 → #105 → #106, all local and CI gates passing), but the #61 release merge landed the authoritative Round 3 while these were in review — a different tile set (12,446 tiles, `roads`/`pois`/`water`/`landuse`), a separate shopping index with the chain-logo sprite, and native MapLibre labels. The three diffs enrich the retired tree and must not be merged as-is; the coordination record on #101 carries the two REQUESTs that unlock the re-landing on the release tree (pois kinds for the newcomer set; a services index). Everything below — the measured yields, the classification rules and their guards, the curated directories with sources, the gate calibration — is the asset base for that port. The label-infrastructure fixes (stable keys, measure-then-hide, the one fractional ruler, the priority-ordered cap) live in the retired DOM-overlay system, but their lessons apply wherever DOM-measured boxes meet a pixel-exact overlap gate.

### PR A — the retail kinds (#101)

Local: lint clean, 899→900 tests green, build OK. Measured yields on the shopping index (unique places, below the recon's raw Overpass element counts — a POI mapped as both node and way counts twice there, once here): cheap_eats 2,819 · budget_supermarket 165 · discount_chemist 213 · middle_east_grocer 39 (every match reviewed; all are genuine halal butchers/bakeries/grocers of the St Albans–Campbellfield–Coburg–Dandenong–Lalor strips) · iranian_grocer 4 (the pipeline's own) · printing 111 · bicycle_shop 166 · op_shop 271 (the chain list recovered ~30 Vinnies/Salvos outlets and, with the church/school guard, excluded the four false positives the first pass caught: two St Vincent de Paul schools, a Catholic church, a Salvation Army church).

Two label-placement defects surfaced in CI and were fixed: unstable element keys (an index in the key remade every label on every late tile, and a fresh label measures 0 px while hidden — the CBD/Box Hill/Footscray/St Kilda overlap gate caught dozens of stacked names) and the unmeasured first placement (a food court's cluster placed as zero-size rectangles that collide with nothing). The point-label pass now keys places by kind + quantised coordinates + name and measures every label as its element appears — shown for the measurement, restored before the paint, the street pass's own trick. The zoom thresholds are unit-checked on the built layer specs (`src/layers/detail/index.test.ts`): `queryRenderedFeatures` does not filter by a layer's minzoom, so a below-threshold absence cannot be expressed as a query.

### PR B — the services and facilities layers (#105)

Local: lint clean, 909 tests green, build OK. Measured yields: medical_centre 1,128 · bank 436 · community_centre 477 · budget_gym 134 · aquatic_centre 100 (services.json places); bbq 924 · outdoor_gym 180 · bicycle_repair 183 · picnic_site 332 · beach 463 (tile features). Tiles 20,563,698 bytes (+265 KB), largest 32,614 — every budget holds. +1 file (services.json).

### PR C — the curated lists

**Government services (19 sites, OSM-sourced):** the Protomaps pois layer carries no office POIs, so the sites come from OpenStreetMap's own office=government data (ODbL, node/way ids in every note) via Overpass: Centrelink, Medicare and Services Australia service centres at Windsor, Melbourne (×2), Springvale, Preston, Clyde North, Dandenong (×2), Endeavour Hills, Melton (×2), Heidelberg, Broadmeadows, Epping, Cranbourne, Frankston, Box Hill, Lalor. Injected through `services.pinned` with kind `government_service`.

**The Iranian directory (27 curated + 4 pipeline = 31 places):** the verified research lives at `docs/progress/evidence/ROUND-4/iranian-directory-research.json` (31 retail entries with source URLs, 57 restaurants logged for a future food round, 18 rejected candidates with reasons, precinct notes). Every entry's coordinates come from its street address via Nominatim (the same service the round-3 pinned places used) or a house/plaza-level fix-up; every note records the source. Injected through `shopping.pinned` with kind `iranian_grocer`, `pinned: true`.

**The geography finding that corrects the kickoff's assumption:** Dandenong's "Little Persia" is a *restaurant* scene — its grocers on Thomas St and Lonsdale St are Afghan-owned or multi-ethnic halal (Sadaqat, Super Fresh, Bestway — all rejected with evidence), and Bibi on Lonsdale St is likely Tajik/Afghan-owned despite "Persian groceries" branding. Springvale, Noble Park, Glen Waverley, Wheelers Hill and the CBD carry **no Persian retail groceries at all** (restaurants only — logged for the future round). The real Iranian grocery geography is the **north-east corridor** — Templestowe/Templestowe Lower, Doncaster East (four shops on Jackson Court alone), Bulleen (a four-shop Persian hub around 101 Manningham Rd and Bulleen Plaza), Box Hill North (the Station Street strip), Forest Hill, Blackburn South, Doncaster, Balwyn, Heidelberg — plus Brunswick/Coburg/Reservoir/Northcote in the north, Sunshine (two stores) in the west, and outliers in Moonee Ponds, Fitzroy, Southbank and Dandenong (Arbab Patisserie). The four Iranian POIs the recon placed in "Dandenong North/South" are, per the businesses' own websites, in Templestowe Lower and Doncaster East — the north-east corridor again. The map now shows this truthfully.

**Give back to OpenStreetMap (after owner approval, not in this PR):** the 27 curated places are exactly the ones OSM lacks. Adding them to OSM from the ODbL-safe sources already collected (the businesses' own websites, community directories) would make future Protomaps builds carry them natively and grow the pipeline yield permanently. The research file's entries are structured for that upload; the owner's approval is the only gate.

### Beach anchors

Named beach anchors (~30 swimming beaches) were "later, optional" in the plan and are deferred: the polygons already cover the geography at zoom 14, and suburb content names the beaches.

## 8. The release-tree port: the newcomer layer (30 December 2026)

The #61 release merge replaced the tree the three-move implementation enriched (12,446 tiles, `roads`/`pois`/`water`/`landuse`, the shopping index as a separate GeoJSON with the chain-logo sprite, native MapLibre labels). The owner's consolidation ruling: **add the data on top of what is established, without clashing, deleting or disrupting** — an enrichment layer, not a rewrite.

What ships on the release tree (`feature/round4-newcomer-layer`):

- **`public/data/newcomer.json`** (+1 file, 8 KB): the 46 curated places — 27 Iranian groceries (the owner's explicit priority, every entry with its ODbL-safe source URL, checked date and coordinate derivation in `config/city.json` → `newcomer.places`) and 19 Centrelink / Medicare / Services Australia centres from OpenStreetMap's own `office=government` data. The published shape is the shopping store's exactly, so a future fold into the shopping index is mechanical. Written by `scripts/data/build-newcomer.mjs` (standalone, the seifa precedent — no `build-all` step, no build-script edits), with the Vicmap locality join and fail-loud metro containment.
- **`src/layers/newcomer/`**: one GeoJSON source, two layers (`detail-newcomer-dot`, `detail-newcomer-label`) in the shopping pair's own conventions — saffron `#c79127` Iranian pins, navy `#1d2f4e` government pins, both the owner-named treatment (dot 14.6, label 15.0), native symbol labels. Loaded lazily from zoom 14.6 (the opening view still fetches nothing), always on — 46 curated pins are landmark-scale, not a dense overlay.
- **Legend**: two symbol rows beneath the shopping group's list (`layers.newcomer.*`), with the tokens mirrored in `tokens.css` / `ui.css` / `tokens.test.ts`.
- **Gates**: layer unit tests (ids, thresholds, colours, source), the `newcomer.json` data-test block (shape, floor, one-to-one with the config, size), DetailLoader lazy-load tests, an e2e pixel gate (Box Hill Iranian pin + the CBD Medicare pin, with two classifier windows in `scripts/e2e/lib/dom.mjs`).

What deliberately does NOT ship here, and where it lives instead:

- **The pipeline-derived kinds** (cheap eats 2,819, medical centres 1,128, banks 436, BBQs 924, beaches 463 fragments, …) need tile `pois` kinds the release build does not write (`fast_food`, `clinic`, `bank`, `community_centre`, `fitness_centre`, `sports_centre`, `bicycle`, `bicycle_repair_station`, `fitness_station`, `bbq`, `picnic_site`, plus `beach` on `landuse`) — the allow-list lives in the release lane's tile build, and rebuilding 12,446 tiles is exactly the disruption the ruling excludes. **REQUEST 1** (on #101, still open to the orchestrator): amend CONTRACTS-DETAIL §1's pois kinds; the classification rules, guards and gate calibrations for all of them are preserved in §7 and the retired branches.
- **Search integration**: the search index has its own active lane; folding the 46 curated places into it is left to that lane (one more input to `build-search-index.mjs`, additive).
- **The give-back to OpenStreetMap** (the 27 curated Iranian places are exactly the ones OSM lacks): still waiting on the owner's approval, unchanged.

The Iranian geography finding (§7) stands: the real scene is the north-east corridor — Templestowe/Templestowe Lower, Doncaster East, Bulleen, Box Hill North — not the kickoff's assumed Dandenong "Little Persia", which is a restaurant scene. The 46 published places show this truthfully.
