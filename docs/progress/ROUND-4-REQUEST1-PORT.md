# Round 4 — the REQUEST-1 port: the newcomer kinds on the release tree's tile build

**Lane:** the Round 4 continuation 3 (the owner's ruling of 31 December 2026: REQUEST 1 is **ruled YES — do the port now**, the headline work before the next sprint) · **Round doc:** `docs/ROUND-4-NEWCOMER-PLACES.md` (§7 the rules/guards/yields — the port's source of truth; §9 this port) · **Branch:** `feature/round4-request1-port`, off `main` at `23e293dc` · **Contract:** `orchestrator/CONTRACTS-DETAIL.md` §1/§2/§4/§6/§9 amended with the ruling (REQUEST 1's ask, filed on #101).

## What this lane is

The release build's kind allow-lists gain the ruled REQUEST-1 kinds plus the §7 rule kinds, the tiles are rebuilt from the same 20261228 Protomaps build, and the newcomer kinds are re-derived onto the release tree following round-doc §7 exactly. The port is **additive in effect**: no new tile pyramid, no zoom-16 tiles, no per-suburb files, and every pre-existing count gated against the published set.

## What ships

| Piece | Where | Notes |
|---|---|---|
| The ruled allow-lists | `config/city.json` → `detail` | `serviceKinds` (fast_food, clinic, doctors, bank, community_centre, social_centre, fitness_centre, sports_centre, bicycle — named), `facilityKinds` (bicycle_repair_station, fitness_station, bbq, picnic_site — name-optional, joined to `nameOptionalKinds`), `newcomerShopKinds` (food_court, copyshop, print_shop, deli, butcher, bakery, seafood, frozen_food, clothes, stationery, furniture, op_shop — the §7 rules' kinds), `landuseKinds` += `beach`; schema'd in `city.schema.json` |
| The rebuild | `public/data/detail/` + `detail.json` | 12,446 tiles (unchanged), 42,949,098 bytes (+795 KB), largest 76,114; **every pre-existing kind count identical to the published set** (measured: the only `counts` diffs are the new kinds, 0 → N; `stopCounts` byte-identical) |
| The retail categories | `shopping.json` + `config/city.json` → `shopping` | cheap eats, middle eastern grocer, iranian grocer, printing, bicycle shop (§7's rules verbatim: `notName` negative patterns — the op-shop church/school guard, the ME grocers' negatives; Iranian word-boundary keywords; the discount chains Best & Less, Cheap as Chips, Dimmeys, Miniso, Typo; the chemist brands PharmaSave, Discount Drug Stores) |
| The curated integration | the build reads `newcomer.places` | the 27 curated Iranian groceries join the shopping index as `pinned: true` from the SAME config array `newcomer.json` publishes from — the index counts the full category (31), the shopping layer skips pinned Iranian grocers (the newcomer layer already draws them): every place draws once |
| The services index | `public/data/services.json` (+1 file, 488 KB) + `config/city.json` → `services` | medical_centre, bank, community_centre, budget_gym, aquatic_centre; the shopping store's published shape; written by the tile build from a source-side scan (the aquatic classification reads `kind_detail` on `sports_centre` — a source property the published pois layer does not carry, so §1's property list is unchanged) |
| The layers | `src/layers/services` (dot 15.0 / label 15.6, one tone per kind), the facility dots in `src/layers/detail` (from zoom 15, nameless, the `facilities` group), `detail-beach` (sand fill, zoom 14, the parks group), five new shopping classes at the fruit-veg thresholds | plain-terms legend: "Essential services", "Free facilities", "Cheap eats — fast food and food courts", …; the map says "medical centre", never "bulk billing" |
| The gates | `scripts/data/data.test.mjs` (newcomer retail floors, services gates, the ruled-kind presence, the z15 facility floors, the no-regression baselines against the published counts), `tests/assets-budget.test.ts` (§6 amendment: shopping.json 1.5 MB, services.json 600 KB), layer unit tests, a Chromium-desktop pixel gate (the medical-centre dot at its services.json coordinate, the supermarket gate's own no-drag zoom-16 pattern) | the §7 floors are floors under the measured yields, the pre-v1.3 calibration style |
| The records | CONTRACTS-DETAIL §1/§2/§4/§6/§9 amendments, round doc §9, this file, the finalization addendum 5 | the ruling recorded in-repo as ruled |

## Measured yields vs round-doc §7 (unique places; the tiles from the same 20261228 Protomaps build)

| Kind | §7 measured | This port | Floor gated |
|---|---|---|---|
| cheap_eats | 2,819 | **2,851** | >2,700 |
| budget_supermarket (ALDI + Foodworks, established categories) | 165 | **167** | ≥165 |
| discount_chemist (discount pharmacy) | 213 | **240** | >235 |
| middle_east_grocer | 39 | **39** | >35 |
| iranian_grocer (4 pipeline + 27 curated) | 31 | **31** | >30 |
| printing | 111 | **111** | >100 |
| bicycle_shop | 166 | **169** | >150 |
| op_shop | 271 | **229** | >210 |
| medical_centre | 1,128 | **1,143** | >1,100 |
| bank | 436 | **451** | >430 |
| community_centre | 477 | **503** | >470 |
| budget_gym | 134 | **138** | >130 |
| aquatic_centre | 100 | **103** | >95 |
| bbq (z15 fragments) | 924 | **962** | >900 |
| outdoor_gym | 180 | **180** | >170 |
| bicycle_repair | 183 | **186** | >180 |
| picnic_site | 332 | **364** | >350 |
| beach (fragments) | 463 | **626** | >450 |

**The one deliberate difference — op_shop 229 vs 271:** §7's 271 was measured by the pre-v1.3 kind-agnostic chain matcher, which also counted non-shops named for the chains ("Spec Savers" opticians — 14 of them, `shop=optician`; "Salvation Army" hospitals and housing; chain-named bus stops and social facilities — the church/school guard caught only the schools and churches). This tree's rule engine is kind-scoped (an established design this port must not rewrite): the recovery rules cover the shop kinds an op shop can carry (`second_hand`, `charity`, `variety_store`, `department_store`, `houseware`, `doityourself`, `clothes`, `furniture`, `convenience`, `op_shop`), with §7's guard verbatim. The published baseline was 201: the recovery is +28 with zero loss, and no hospital or bus stop is called an op shop. Two smaller disclosures: one Miniso carries `shop=anime` (not worth a tile kind — excluded), and one Officeworks carries `shop=retail` (excluded; the 41 real `stationery` stores make printing exactly 111).

## The iron law, held

- **No new pyramid, no zoom-16 tiles, no per-suburb files**: the same z14/z15 set, 12,446 tiles unchanged in count; file count under `public/data` grows by exactly one (services.json).
- **The rebuild is additive in effect**: pre-existing kind counts identical (gated as floors against the published values); established shopping categories at or above their published counts — except `ethnic supermarket` (76 → 69) and `other supermarket` (286 → 283), where §7's own priority moves halal/Persian-named supermarkets into the new grocer categories (10 places, nothing lost — gated at ≥65/≥280 with the story in the gate).
- **Budgets**: tiles 42.95 MB of 70 MB; largest tile 76 KB of 1 MB; `shopping.json` 1.02 MB — over its old 500 KB row, so §6 is amended with the ruling (1.5 MB, the index tripled by the ruled kinds; still one lazy fetch off the opening view, gzipped on the wire); `services.json` 488 KB of its 600 KB row; the sprite 39 KB of 150 KB. The 6-second opening budget is untouched: every new file loads lazily from the camera, never on the opening view.

## The diff's clash surface (the consolidation ruling)

Source, config, docs and tests: **40 files, 1,764 insertions, 107 deletions** — every deletion a line rewritten as part of an additive insert (the budget rows' numbers, the shopping class union and filters extended in place, the pinned-count gate's expectation line, the sprite JSONs regenerated). New files: `src/layers/services/index.ts` + its test, `public/data/services.json`, this note. Data: the 12,446-tile set rebuilt (2,685 tile files changed byte-wise — the new kinds join them; pre-existing content identical), `shopping.json` grown in place, `detail.json` regenerated. No established layer, threshold, test or legend row was removed; the preserved branches (#101/#105/#106) are untouched.

## REQUESTs carried

1. **REQUEST 1 — ruled YES and done** (this port; the amendment recorded in CONTRACTS-DETAIL §1).
2. **REQUEST 2 (the search fold-in) — still deferred to the search lane**: no search file was touched; the published `search-index.json` is now one rebuild behind the tile set (its rebuild belongs to the search lane's fold-in). **A found defect is recorded for that lane:** the §14 metropolitan floors are structurally skipped — `data.test.mjs`'s `metropolitan` reads a `fixture` flag the release build never writes; healed, 11/12 floors pass on the published index (landmarks 889 < 1,100 needs the lane's recalibration). Fixing the flag turns a red search floor on, so it stays with the search gates.
3. **The OSM give-back — declined by the owner on 31 December 2026**: the 27 curated Iranian places stay only on Urbanica; do not upload them to OpenStreetMap (finalization addendum 6).

## Verification (local sandbox, this branch)

- `tsc --noEmit` clean · biome lint clean · vitest **1,501 passed / 2 skipped** · `vite build` OK · `node scripts/ci/lane-check.mjs` OK (non-lane branch).
- Local browser e2e ran with the sandbox's cached Chromium (desktop + phone): the full detail suite green, including the new services pixel gate. Firefox/WebKit and the main-only budget/deploy jobs run in CI.
- Sprite: 21 icons, 39 KB — seven placeholder squares for the new chains (best-less, cheap-as-chips, dimmeys, discount-drug-stores, miniso, pharmasave, typo); the owner supplies `assets/shopping-logos/<chainId>.png` and reruns `node scripts/data/build-shopping-sprite.mjs` — the placeholder is never a trademark.

## Op-shop recovery follow-up (31 December 2026, owner-requested fix)

Measured against the raw source tiles: of the old 271 kind-agnostic matches, the excluded remainder is non-shops (6 hospitals, 8 social facilities, 7 bus stops, 9 places of worship, 3 veterinary, 3 car-rental "Thrifty", parking, clinic, school, kindergarten, mall, cafe, hardware, dry-cleaning, tobacco, fast-food, park, residential, religious, commercial duplicate) plus guard hits. Two genuine op shops were missed by kind scoping and are now recovered: **RSPCA Shop** (kind `pet`, Burwood East) and **All Saints Anglican Op Shop** (kind `gift`, Belgrave) — `pet`/`gift` joined `newcomerShopKinds` and the respective rules. The generic name rule was tightened to word boundaries (`\bop shop\b`), dropping two false positives ("Chop Shoppe" clothes, "Top Shop" convenience) while keeping "Thrifter" (second_hand). Net count stays **229**, now with honest composition: +2 genuine, −2 false. Chasing 271 would require counting hospitals, bus stops and churches as op shops.
