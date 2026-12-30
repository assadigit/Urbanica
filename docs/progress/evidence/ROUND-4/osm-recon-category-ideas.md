# Urbanica × OpenStreetMap recon — category ideation for the Newcomer phase

**Date:** 30 December 2026 · **Author:** recon agent
**Method:** live Overpass queries (mirror endpoints) over the Urbanica coverage bbox `[144.53, −38.35, 145.55, −37.3]`, then point-in-polygon filtering to the actual 31-LGA metropolitan boundary (`public/data/metro-boundary.geojson`). ~229,000 OSM objects classified: `amenity` 137,707 · `shop` 19,017 · `leisure` 61,348 · `tourism` 3,829 · `office` 3,417 · `healthcare` 3,441 · `social_facility` 459 · `natural=beach` 84. Cross-tabs on `brand`, `cuisine`, `religion`, `vending`, `access`, diet tags and opening-hours coverage.

**Caveats:** counts are approximate (a POI mapped as both node and way can count twice; tag practice drifts; the metro polygon is simplified). Good enough to rank ideas, not for the shipped data itself — the build pipeline (Protomaps) would do the real extraction. ODbL applies to everything derived, exactly as the existing tiles already handle.

---

## 1. Baseline — what Urbanica already takes from OSM

| Layer | What it shows today (kind values) |
|---|---|
| `shopping` (2,458 named places) | market 38 · fruit_veg 195 · discount_chain 297 (Costco, Panda Mart, Kmart, Big W, Target, Reject Shop, Cheap as Chips, Dimmeys) · op_shop 239 · chemist 678 · supermarket 1,011 (plain dots) |
| `landmarks` | museum · stadium · gallery · attraction · arts_centre · monument · university · hospital · library · zoo |
| `stops` | station · tram_stop · bus_stop · taxi_rank |
| geometry | roads, rail, water/waterways, parks, golf courses, woods |
| CBD-only extras | place_of_worship, marketplace, gallery, museum, monument, attraction |

So the whole *budget* story today is one layer: groceries + chemists + op shops + discount department stores. Everything else below is unexploited OSM.

---

## 2. Quick wins on data we ALREADY show (fix before adding new)

These came straight out of the brand/name cross-tabs:

1. **Op shops are under-counted and partly misclassified.** Urbanica takes op shops from `shop=charity` (196) + `shop=second_hand` (54). But the big op-shop networks are tagged inconsistently in Melbourne: **Vinnies 69 · Salvos 64 · Savers 15 · Red Cross shops · RSPCA op shops · Uniquely** — many sit under `shop=variety_store`, `department_store` or `clothes`. Worse: `variety_store → discount_chain` means a "Red Cross Shop" or "Salvos" tagged `variety_store` is currently shown as a *discount chain*, not an op shop. Fix: an op-shop chain list in `config/city.json` (same mechanism as `shopping.chains`, matched by name, winning over the shop tag). Gains ~150 missing op shops and fixes the misclassification.
2. **The discount-chain list is incomplete.** Not in config but clearly budget-relevant: **Best & Less (30, clothing) · Daiso (17) · Miniso (3) · Typo (7)** — dollar-store-class shops. Second ring, discount big-box: Anaconda (22), Spotlight (33), Rebel (46), Decathlon (3).
3. **Budget supermarkets are invisible.** All 1,018 supermarkets are identical dots, but the brand split is clean: Woolworths ≈195 · Coles ≈172 · **ALDI ≈114–205** · **Foodworks 101** · IGA 231. A "budget supermarket" kind (or a brand highlight on the dot) is the single highest-leverage grocery idea for the money-saving audience.
4. **Discount pharmacies are invisible.** Of 713 chemists: **Chemist Warehouse 154** · Priceline 57 · Amcal 30 · TerryWhite 27 · **PharmaSave 24 · Direct Chemist Outlet 16 · Pharmacy 4 Less 11**. The discount brands (Chemist Warehouse especially) are a known newcomer hack — worth a sub-kind or highlight.
5. **Markets: OSM list is actually complete** (all 39 `amenity=marketplace` names are in `shopping.json` — Camberwell Sunday, Preston, Gleadell St, Akoonah Park, Rose Street etc. are all there). The gap is *attributes*: periodic markets need "open days" in the UI, and a few famous periodic markets (trash & treasure) may exist only outside OSM — curation, not a pipeline problem.

---

## 3. Ideation — new categories, sorted by fit to the mission
*(tag → metro count → why it matters to a money-saving newcomer / traveller → build note)*

### Tier 1 — the everyday budget kit (recommend building first)

| # | Category | OSM source | Melbourne count | Why |
|---|---|---|---|---|
| 1 | **Cheap eats — fast food & food courts** | `amenity=fast_food`, `amenity=food_court` | 2,899 + 33 | The "affordable restaurants" ask. Cheap chains are cleanly branded: McDonald's 201, Subway 184, KFC 144, Hungry Jack's 76, Domino's 66, Red Rooster 53, Guzmán y Gomez 35, El Jannah 17; cuisine split shows fish_and_chips 329, kebab 143, pizza 363, chicken 360. A curated cheap-eats layer (chains + food courts + fish & chips) is fully derivable. |
| 2 | **Ethnic grocers & spice shops** | name-keyword match across `supermarket`/`grocery`/`deli`/`butcher`/`bakery` | ≈180 (asian 84 · indian/subcontinent 56 · middle-eastern/halal 40) | Immigrants seek home-cuisine ingredients at 30–50% below supermarket prices (Footscray, Springvale, Dandenong, Glen Huntly strips). OSM has NO `shop=asian/indian` tagging in Melbourne — derivation must be name-based; feasible, results are excellent. |
| 3 | **Budget supermarkets** | brand within `shop=supermarket` | ALDI ≈114–205 · Foodworks 101 | ALDI vs Coles/Woolworths is the #1 weekly-shopping saving; currently indistinguishable dots. |
| 4 | **Discount pharmacies** | brand within `amenity=pharmacy` | Chemist Warehouse 154 + 3 more discount brands | Cheapest scripts & personal care; refine the existing chemist kind. |
| 5 | **Bulk-billing medical centres** | `amenity=clinic` (719), `amenity=doctors` (520) | ~1,200 | Newcomers' #1 health question is "where's a GP that doesn't charge $90 out of pocket". OSM gives the locations; the *bulk-billing* flag needs an external health dataset (see §5). |
| 6 | **Free drinking water** | `amenity=drinking_water` (+ fountains 112) | 2,123 | Refill a bottle anywhere = direct saving for walkers/travellers. Trivially derivable, perfectly on-mission. |
| 7 | **Public toilets** | `amenity=toilets` | 1,736 (645 wheelchair-tagged) | Essential for a walking map; a calm dot from zoom 15. |
| 8 | **Laundromats** | `shop=laundry` | 294 | Renters without machines, backpackers. Clean, well-named data ("Coin Laundry"). |
| 9 | **Banks & ATMs** | `amenity=bank` (441), `amenity=atm` (366) | ~800 | Newcomers open an account in week one; travellers hunt fee-free ATMs. Branch brands are clean (CBA 111, Westpac 69, ANZ 63, Bendigo 60, NAB 51). |
| 10 | **Post offices & parcel lockers** | `amenity=post_office` (427), `amenity=parcel_locker` (76) | ~500 | Parcel lockers are free; post offices sell SIM starter kits and do passport interviews. 100% opening-hours coverage on post offices — a rare reliable attribute. |
| 11 | **SIM & phone shops** | `shop=mobile_phone` | 142 (Vodafone 29, Optus 28, Telstra 20) | Week-one setup item: prepaid SIM. |
| 12 | **Job agencies (Workforce Australia providers)** | `office=employment_agency` | 86 | Newcomers need work; the network is neatly tagged (Sarina Russo, APM, WISE, CVGT, Matchworks, Max, Jobfind, Sureway). |
| 13 | **Community centres & neighbourhood houses** | `amenity=community_centre`, `amenity=social_centre` | 508 + 16 | The settlement backbone: free/concessional English classes, events, food pantries, op shops. |
| 14 | **TAFE colleges, universities & English schools** | `amenity=college` (98), `university` (98), `language_school` (12), `office=educational_institution` (153) | ~350 | University is already a landmark class; colleges (TAFE = cheap vocational courses) and language schools are the newcomer gap. |
| 15 | **Places of worship** | `amenity=place_of_worship` (+ religion) | 1,155 (christian 993 · muslim 40 · buddhist 34 · hindu 13 · sikh 8) | Community anchor for migrants; Sikh gurdwaras serve free meals (langar), many churches run pantries and op shops. Already proven in the CBD landmarks build — extend metro-wide. |
| 16 | **Hostels & budget stays** | `tourism=hostel` (41), `guest_house` (31), `motel` (77), `caravan_site` (32), `camp_site` (20) | ~200 | First-week shelter for arriving immigrants and travellers; hostel names confirm backpacker coverage. |
| 17 | **Free public BBQs & picnic spots** | `amenity=bbq` (841), `leisure=picnic_table` (2,324), `tourism=picnic_site` (354) | ~3,500 | A distinctly Australian freebie: cook a hot meal in a park. Parks are polygons today; BBQ/picnic points would be a new detail layer. |
| 18 | **Free outdoor gyms** | `leisure=fitness_station` | 291 | Zero-cost fitness; complements the budget-gym idea below. |
| 19 | **Budget gyms** | brand within `leisure=fitness_centre` | ~120 of 633 (Anytime 63, Jetts 22, Snap 19, F45 13, Zap 5, Revo 5) | $15/week chains vs $30 premium clubs; brand-split makes the filter easy. |
| 20 | **Public aquatic centres** | `leisure=sports_centre` + `sport=swimming` (~111), named "Aquatic/Leisure Centre" pools | ~110–130 | Cheap summer swimming; 17,190 `leisure=swimming_pool` objects are ~97% private backyard pools — must filter by access/name. |
| 21 | **Beaches** | `natural=beach` | 84 | Free leisure, lifeguard-season info; many newcomers come from landlocked countries and this is a beloved discovery. |
| 22 | **Cheap printing & stationery (Officeworks)** | `shop=stationery` (81, Officeworks 44), `shop=copyshop` (67) | ~150 | Resume printing, passport photos for visa paperwork, student supplies. |

### Tier 2 — situational, high-value (next wave)

| # | Category | OSM source | Melbourne count | Why |
|---|---|---|---|---|
| 23 | **Government services (Centrelink / Medicare / Services Australia)** | `office=government` (125) + name match "Centrelink" (10) | ~135 partial | TFN, Medicare enrolment, Centrelink — the settlement paperwork spine. OSM coverage is patchy; curate a verified list. |
| 24 | **Consulates** | `office=diplomatic` | 21 | Passport renewal, visas, notarised documents for immigrants; tiny, curated, high value. |
| 25 | **Money exchange & transfer** | `amenity=bureau_de_change` (50), `amenity=money_transfer` (2) | ~52 | Travellers changing cash; remittances home. Money-transfer coverage is weak — curation candidate. |
| 26 | **Home-setup circuit** | `shop=doityourself` (115, Bunnings 51), IKEA 2, `furniture` (271), `bed` (76), `houseware` (163) | ~600 | Furnishing a first apartment cheaply: Bunnings + flat-pack + op-shop furniture. Costco/Kmart cover only part of this journey. |
| 27 | **Free payphones & Wi-Fi** | `amenity=telephone` (964, Telstra 548 — free calls), `internet_access=wlan` hotspots (payphone 90, cafés 72, libraries 34) | ~1,600 | Telstra payphones offer free calls nationally; connectivity without a plan. |
| 28 | **Container-deposit refund points (10¢/bottle)** | `amenity=recycling` (531, 210 with glass), `vending=bottle_return` (22) | ~230 unverified | Victoria's CDS is a real income hack for bottle collectors; OSM does not distinguish refund points — verify against the official CDS map before shipping. |
| 29 | **Emergency food & material relief** | `social_facility=food_bank` (4!) + charity names | OSM: nearly absent | Food banks, soup kitchens, meals programs are the deepest budget need — and OSM's weakest spot. Needs a curated dataset (ASRC, Foodbank Victoria, Salvation Army, council relief directories). |
| 30 | **Legal & tenancy help** | `office=lawyer` (305) incl. Victoria Legal Aid ×2, community legal centres | a handful | Tenancy disputes, fines, visa trouble. Curated short list, not a layer. |
| 31 | **Libraries, enriched** | existing landmark (203) + attributes | — | Reframe the library as the free-everything hub: Wi-Fi, computers, English conversation classes. Attribute/enrichment work, not new geometry. |
| 32 | **Bicycle support** | `amenity=bicycle_repair_station` (162), `shop=bicycle` (168), `amenity=bicycle_parking` (5,096) | ~350 (parking too granular) | A bicycle is the cheapest transport after walking; repair stations are free tools. |
| 33 | **Schools, kindergartens & childcare** | `amenity=school` (1,509), `kindergarten` (880), `childcare` (396) | ~2,800 | Family newcomers pick suburbs by schools. Too many/too sensitive as map pins — better as suburb-panel facts, joined with the already-planned Victorian School Zones dataset. |
| 34 | **Free books & toys** | `amenity=public_bookcase` (107), `amenity=toy_library` (9), `amenity=give_box` (2) | ~120 | Charming, cheap, family-friendly; bookcase coverage is surprisingly good. |
| 35 | **Community gardens** | `leisure=garden` + `community=yes` | 38 | Grow-your-own food and a social entry point; named list is clean. |
| 36 | **Free public courts** | `leisure=pitch` (tennis 7,934 · basketball 1,651) | ~9,600 tagged, subset free | Council tennis/basketball courts are free or cheap to book; needs per-council verification — start with basketball. |

### Tier 3 — later / lower priority

| # | Category | OSM source | Count | Note |
|---|---|---|---|---|
| 37 | Free viewpoints & street art | `tourism=viewpoint` (311), `tourism=artwork` (741) | ~1,050 | Free sightseeing walks; strong tourist appeal, moderate newcomer value. |
| 38 | Ferries & airport links | `amenity=ferry_terminal` (15) | 15 | Port Phillip ferries, Westgate Punt; travel logistics. |
| 39 | Car sharing & rental | `amenity=car_sharing` (56), `car_rental` (92) | ~150 | Occasional wheels without owning a car (GoGet etc.). |
| 40 | Discount opticians | `shop=optician` (144) — Specsavers 13, OPSM 11, Oscar Wylee 6 | 144 | 2-for-1 glasses deals; budget-relevant, small. |
| 41 | Cinemas & theatres | `amenity=cinema` (65), `theatre` (129) | ~200 | Cheap-Tuesday culture; lifestyle more than survival. |
| 42 | Fuel stations (price awareness) | `amenity=fuel` | 909 | Only matters to car owners — later phase. |
| 43 | Driving licence services | `shop=driving_school` (5!) + VicRoads offices (1) | OSM: nearly absent | Licence conversion is a major newcomer task but OSM can't support it — curated list only. |
| 44 | Vegan/vegetarian markers | `diet:vegan` yes 124, `diet:vegetarian` yes 256 (weak) | ~380 | Attribute filter on cheap eats, not a standalone layer. |
| 45 | Halal markers | `diet:halal` yes/only ≈43 (very weak) | 43 | Melbourne clearly has hundreds of halal places; OSM under-tags them. Either a mapping campaign (contribute back to OSM!) or external halal directories. |

---

## 4. Attributes worth carrying on existing/new features

| Attribute | OSM coverage measured | Verdict |
|---|---|---|
| `opening_hours` | post_office 100% · supermarkets 41% · library 35% · pharmacy 32% · restaurants 23% · fast food 21% | Good on markets/post; show "hours unknown" gracefully elsewhere |
| `phone`/`contact:phone` | 20–35% on POIs | Thin; use where present |
| `website` | fast food 30% · supermarket 49% | Usable |
| `cuisine` | strong on fast food/restaurants | Enables a "cheap eats by cuisine" filter |
| `wheelchair` | toilets 645/1,736; POIs generally ~10% | Accessibility overlay is possible on toilets only |
| `internet_access` | payphones 90, cafés 72, libraries 34 | Enough for a "free Wi-Fi" pilot |
| `diet:*` | weak (see above) | Attribute idea needs OSM campaign first |
| `brand` | excellent on chains (pharmacies, gyms, supermarkets, banks, fast food) | The single most useful tag for Urbanica's curation model |

---

## 5. Where OSM cannot help (needs other sources — or Urbanica contributing back)

1. **Bulk-billing status of medical centres** — no OSM tag. Candidate: Healthdirect / Services Australia datasets; or crowd-verified.
2. **Emergency food relief (food banks, meals programs)** — 4 objects in all of metro Melbourne. Candidate: Ask Izzy, Foodbank Victoria, council directories. Urbanica could also map them into OSM as a contribution.
3. **Container-deposit refund points** — the 10¢ CDS network is essentially untagged; official VicReturn map needed for verification.
4. **Bulk-bill dental, halal directories, driving schools, migrant resource centres** — thin; curated lists from official providers are more reliable.
5. **Periodic markets beyond the 39 tagged** — council event calendars.

---

## 6. Cloudflare capacity recon — how much is already taken

Verified against the live deployment (main `b22c894`, deployed 01:05 UTC 30 Dec 2026 — the run's wrangler log reads the assets directory and the live site's `detail.json` matches) and [Cloudflare's documented limits](https://developers.cloudflare.com/workers/platform/limits).

**The limits that matter (Workers free plan, static assets):**
- **20,000 files per Worker version** (paid plans got 100,000 in Sept 2025 — the escape hatch)
- **25 MiB per individual file** (all plans)
- No total-size cap; static-asset requests don't consume the Worker's 100k/day request budget (only SPA-fallback routes invoke the Worker)

**Current deployment — 9,777 files (49% of the hard cap), ~67 MB:**

| Component | Files | Share |
|---|---|---|
| Detail tiles z14 (1,739) + z15 (6,484) | 8,223 | 84.1% |
| Suburb photos (2 sizes × 480 suburbs) | 960 | 9.8% |
| Suburb content chunks (one per `content/*.json`, placeholders included) | 546 | 5.6% |
| Data files at `data/` root + `transit/` | 22 | 0.2% |
| Brand icons + media | 17 | 0.2% |
| `index.html` + JS/CSS bundles | 9 | 0.1% |
| **Total** | **9,777** | **49%** |

(Wrangler's log line says "Read 9928 files", but that counts the 151 directories too; Cloudflare's manifest counts files only.)

Per-file limit usage: largest file is `search-index.json` at 2.52 MB (10% of the 25 MiB cap); largest tile 32.6 KB (0.1%). The internal spec rule — at most 15,000 files under `public/data/` — sits at 8,245/15,000, i.e. 6,755 slots left inside that discipline.

**Free space: ~10,220 files (51% of the plan).** The user's ">50% allocated" hunch was right about the internal `public/data` budget (55%); against the actual Cloudflare cap it is 49%.

**What the 45 candidate categories cost — almost nothing, if architected right:**

| Hosting strategy | File cost | Verdict |
|---|---|---|
| A. Enrich the existing z14/z15 PBF tiles with new kinds (toilets, water, cheap eats, worship…) | **+0 files** | Recommended. Per-tile byte headroom is ~800× |
| B. New index JSONs like `shopping.json` (one per domain: cheap-eats, facilities, settlement…) | **+1 file each** (~6–10 total) | Fine; each has 25 MiB to play with |
| C. All 45 categories as individual index files | +45 | Still negligible |
| D. A second tile pyramid (z14+z15) for new categories | +8,223 | **Never do this** — would halve the remaining budget |
| E. Zoom-16 tiles, full metro | ~25,700 tiles | **Impossible on free plan** (exceeds the entire 20k alone); needs the paid 100k tier, or CBD-only (~35 tiles) |
| F. Filling the 457 remaining suburbs' content | +0 | The 546 chunks already exist — content fill rewrites them |
| G. Photo expansion | +0 | 2 sizes × 480 suburbs already shipped |
| H. Per-suburb data files (e.g., schools-per-suburb.json) | +546 per dataset | Avoid; bundle per domain instead |

So the category roadmap (§3) fits entirely within ~10 files of the file budget. **The binding constraints are tile bytes (ample), the 6-second performance budget, and build/QA effort — not Cloudflare's file limit.** The discipline to keep: enrich existing files, never multiply pyramids, never per-suburb files. Keep the internal 15,000-file rule for `public/data` as the safety margin; at the current growth pattern (tiles fixed at 8,223) it is effectively unconstrained for POI work.

Operational notes: (1) the Cloudflare API token provided in this session returns "Invalid API Token" on all endpoints — likely truncated when pasted; the working token lives in the repo's `CLOUDFLARE_API_TOKEN` secret, which is how CI deploys. (2) A new CI deploy was in progress on main at the time of recon; counts may drift by a few files, not by a class.

## 7. Suggested sequencing for the next round

1. **Round 4a — "Fix the shopping layer"** (§2): op-shop chain matching + discount-chain config additions + budget-supermarket and discount-pharmacy kinds. Cheap, no new pipelines, directly completes the existing affordable-shopping story.
2. **Round 4b — "The free-facilities layer"**: drinking water, toilets, BBQ/picnic, outdoor gyms, payphones. All big counts, trivial derivation, perfect brand fit ("the essentials, free").
3. **Round 4c — "Settlement layer"**: cheap eats, ethnic grocers, job agencies, community centres, places of worship, TAFE/English schools, government services, consulates, emergency relief (curated). This is the newcomer atlas core.
4. **Round 4d — "Money & services"**: banks/ATMs, post/parcel lockers, SIM shops, laundromats, money exchange, budget gyms/stays, home-setup, aquatic centres/beaches.
5. **Round 4e — family & community**: schools (suburb facts + zones dataset), childcare, toy libraries, bookcases, community gardens, bicycle support.

Priority throughout is by newcomer impact, per the mission: practical, money-saving places before lifestyle (golf courses already drawn; viewpoints and cinemas come last).

---

## 8. Pressure test — the 16 picked categories against the tile contracts

Method: read the binding contracts (`orchestrator/CONTRACTS-DETAIL.md` §2–§14, `src/layers/detail/labels.ts`, the build and gate code), then **inspected real tiles from the actual pipeline source** — the pinned Protomaps daily build (`20261228.pmtiles`, the same archive `build-detail-tiles.mjs` reads) — for CBD, Footscray, Preston, Prahran, St Kilda, Brighton, Frankston, Northcote and Carlton North. Everything below is verified against that ground truth, not guessed.

### 8.1 The ground truth that shapes everything

The Protomaps `pois` layer carries exactly four useful attributes: **`name`, `kind`, `kind_detail`, `min_zoom`**. There is **no `brand`, no `cuisine`, no `diet:halal`, no `access`, no `fee`** — confirmed in the archive's own `vector_layers` metadata and in every decoded tile. Consequences:

- All chain/budget matching must be **name-based** — exactly the mechanism `shoppingKind()` already uses for Kmart/Panda Mart. Precedent proven, so budget supermarkets/chemists/gyms/cheap-eats chains are safe.
- Attributes that can't come from tiles: bulk-billing status, fee-free ATMs, halal certification. These need curation or a disclaimer, never a silent guess.
- `kind_detail` is richer than expected: it carries **sport on `sports_centre`** ("swimming;fitness;yoga;pilates" on Peninsula Aquatic Recreation Centre), and cuisine on pubs. This makes aquatic centres derivable.
- `min_zoom` on many target kinds is 16 (food_courts, fitness stations). That is Protomaps' display hint, not a data limit — the build ignores it today and can keep doing so; Urbanica's own §6 zoom contract governs.
- **Office POIs do not exist in the build** — no `government`, `employment_agency`, `diplomatic` anywhere, including the CBD tile. Government services cannot be derived from tiles.
- **Beaches exist as `landuse` `kind=beach` polygons** (nameless) at St Kilda, Brighton, Frankston tiles — scenery material, not named POIs.

### 8.2 Verdict table

| # | Category (16, deduped) | Verdict | Tile layer & new kind | z14/z15 | Melbourne count |
|---|---|---|---|---|---|
| 1 | Cheap eats & food courts | ✅ Derivable | `shopping` + `cheap_eats` (pois `fast_food` wholesale + `food_court` wholesale + budget-chain names on `restaurant`) | 15 | ~2,830 named |
| 2 | ME/Iranian/Arab halal grocers | ⚠️ Derivable only by name keywords → review pass | `shopping` + `middle_eastern_grocer` (kind whitelist × name keywords) | 15 | ~50–90 |
| 3 | Budget supermarkets | ✅ Derivable | `shopping` + `budget_supermarket` (name-match Aldi/Foodworks on `supermarket`) | 15 | ~310 |
| 4 | Discount pharmacies | ✅ Derivable | `shopping` + `discount_chemist` (name-match Chemist Warehouse, PharmaSave, Direct Chemist Outlet, Pharmacy 4 Less on `pharmacy`) | 15 | ~205 |
| 5 | Medical centres / GPs | ✅ Derivable (bulk-billing NOT derivable — needs copy disclaimer or future curation) | new `services` layer, kind `medical_centre` (pois `clinic`, `doctors`; named only) | 15 | ~1,050 |
| 6 | Banks / fee-free ATMs | ✅ Banks derivable; ❌ ATMs deferred (fee-free not derivable, mostly nameless) | `services` kind `bank` (named) | 15 | 431 |
| 7 | Community centres | ✅ Derivable | `services` kind `community_centre` (named) | 15 | ~457 |
| 8 | Free BBQs & picnic spots | ✅ Derivable (verified `bbq` POI in Footscray tile; `picnic_site` POI) | new `facilities` layer, kinds `bbq`, `picnic_site` (nameless dots) | 15 | 841 + 354 |
| 9 | Free outdoor gyms | ✅ Derivable (verified `fitness_station` POI with `kind_detail=fitness`) | `facilities` kind `outdoor_gym` | 15 | 291 |
| 10 | Budget gyms | ✅ Derivable | `services` kind `budget_gym` (name-match Anytime/Jetts/Snap/F45/Zap/Revo on `fitness_centre`) | 15 | ~120 |
| 11 | Public aquatic centres | ✅ Derivable (`sports_centre` + `kind_detail`~`swimming`; verified) | `services` kind `aquatic_centre` | 15 | ~100 |
| 12 | Beaches | ⚠️ Polygons derivable & nameless; named anchors need curation | `parks` scenery layer + kind `beach` (sand fill); named anchors later | **14** | ~84 |
| 13 | Cheap printing | ✅ Derivable (`copyshop`, `print_shop` POIs verified; Officeworks by name across all pois) | `shopping` kind `printing` | 15 | ~100 |
| 14 | Government services (Centrelink/Medicare) | ❌ Blocked from tiles (no office POIs) → curated pinned list | `services` kind `government_service` (injected like `shopping.pinned` §2.7) | 15 | ~30–40 |
| 15 | Libraries re-framed | ✅ Zero new data — already a landmark class (388) | none (legend/i18n copy work only) | 14 (dot), 15.5 (label) | 0 new |
| 16 | Bicycle support | ✅ Derivable (`bicycle` + `bicycle_repair_station` POIs verified) | `shopping` kind `bicycle_shop` (named) + `facilities` kind `bicycle_repair` (nameless dots) | 15 | ~140 + 162 |

Score: **12 fully derivable, 2 derivable-with-review (ME grocers, beaches), 1 curated (government), 1 partial (ATMs deferred).** None blocked outright.

### 8.3 Recommended architecture — three moves, no new pyramids

**Move 1 — extend `shopping` (retail picks: #1–4, 13, 16a).** New kinds flow through the proven pipeline: `shoppingKind()` name-matching + kind table, `shopping.json` grows (2,458 → ~6,050 places), search index inherits them, all §2.7/§2.8 pinning and dedup machinery applies unchanged. Styling recommendation: with ~2,800 cheap eats, draw them as **coloured dots named from 15.5** (the `fruit_veg` pattern), not pins — pins are for the curated affordable set; 2,800 pins would end the calm map.

**Move 2 — new `services` tile layer (named service POIs: #5–7, 10, 11, 14).** Point layer, z15-only, properties `{kind, name}` (the `landmarks` pattern: name required — fits, all curated/named sources). Deliberately **not** folded into `landmarks`, because landmarks draw at z14 and 1,050 medical centres at metro overview would be noise; services are looked up, not browsed. Optional sibling `services.json` index for gate parity (browser doesn't fetch it today; +1 file).

**Move 3 — new `facilities` tile layer (nameless free amenities: #8, 9, 16b).** Point layer, z15-only, `{kind, name?}` (the `stops` pattern: name optional — required, because BBQs and outdoor gyms are nameless). Proven at scale: the `stops` layer already carries ~22,600 nameless bus stops; this adds ~1,650 dots. Draw from zoom 15 (not 16) so they're discoverable without overzoom.

**Plus two small ones:** `beach` polygons into the existing `parks` scenery layer with a sand fill via kind-match (z14 carries parks already — no change to `DETAIL_ZOOM14_LAYERS`); libraries need nothing but legend copy.

**What this costs in the budgets (all measured against the current gates):**

| Budget | Gate | Now | After | Verdict |
|---|---|---|---|---|
| Detail tile bytes | ≤ 70 MB (asset gate) | 20.1 MB | ≈ 20.5 MB (+~7,200 features ≈ +425 KB, +2.1%) | ✅ 29% of cap |
| Largest tile file | ≤ 1 MB (asset gate) | 32.6 KB | ≈ 45–50 KB (densest activity-centre tile, +150–250 named points) | ✅ |
| Files under `public/data/` | ≤ 15,000 (asset gate) | 8,245 | +1–2 index files only — **zero new tiles** | ✅ |
| Cloudflare files | ≤ 20,000 | 9,777 | +1–2 | ✅ |
| Search index | minimums only (55,000 entries) | ~2.52 MB | ≈ 2.8 MB (+~5,300 named entries) | ✅ no max gate |
| 6 s main-content budget | opening view fetches no tiles (§10) | — | unchanged: all new kinds draw from z15+; zero effect | ✅ |
| Labels | ranked overlays (§6/labels.ts) | 4 arrays | `NAMED_SHOPPING` +2 entries, `LANDMARK_CLASS_RANK` unchanged | ✅ re-run overlap gate |

### 8.4 Contract amendments required (the honest cost list)

1. **`orchestrator/CONTRACTS-DETAIL.md`** — §2.1/2.2 tables (2 new layers, their kinds/properties/geometry), §4 (shopping.json kind set + new services index), §6 (zoom thresholds rows for every new kind), §7.1 (colour tokens: cheap-eats dot, budget-supermarket dot, sand fill, service pin, facilities dot), §11 (credits — a new curated-data credit only if government/aquatic lists come from official sources), §12 (gate minimums per new kind; extend kinds list in §14), §13 (regenerate the 13 fixture tiles — they change).
2. **`scripts/data/lib/detail-kinds.mjs`** — new kind tables, `SHOP_KIND_BY_POI` entries, new matchers (`budgetChains`, `meGrocerKeywords`, `servicesKind`, `facilitiesKind`); `data.test.mjs` imports it, so tables and doc change together (rule of §2.2).
3. **`config/city.json`** — `shopping.budgetSupermarkets`, `shopping.discountChemists`, `shopping.cheapEats` (chains + name keywords), `shopping.meGrocers` (kind whitelist × keyword list × negative keywords), `shopping.printing` (Officeworks + kinds), `shopping.bicycle`, new `services` block (incl. `services.pinned` for Centrelink), new `facilities` block.
4. **`src/core/contracts.ts`** — `ShoppingPlace` kind union + `ServicePlace` type + `DATA.services*`.
5. **`src/layers/detail/index.ts` + `labels.ts`** — new layer styles, filters, zoom thresholds, ranking arrays.
6. **`src/i18n/en.ts` + legend** — kinds → labels; new map-key groups ("Essential services", "Free facilities"); library copy reframe.
7. **Gates** — `data.test.mjs` kind/minimum extensions, `detail.e2e.ts` new dot/pin expectations, `assets-budget.test.ts` unchanged (budgets hold).

### 8.5 Sequencing recommendation (3 PRs, smallest blast radius first)

1. **PR A — "retail kinds" (#1–4, 13, 16a):** extends only `shopping` — the one lane every mechanism already exists for (name-matching, index, search, labels). Fastest visible win: budget supermarkets, discount chemists, cheap eats, ME grocers, printing, bicycle shops in one contract amendment.
2. **PR B — "services + facilities layers" (#5–10, 11, 16b):** the one structural change (two new tile layers) — a full A/B/C/D/E round like Round 3 but smaller; regenerate the fixture; e2e updated once.
3. **PR C — "curated" (#14, beach anchors, bulk-billing research):** Centrelink/Services Australia list from the official locator (~35 sites), named swimming beaches, and the bulk-billing investigation (external dataset, not OSM — affects only copy until sourced).

### 8.6 Open decisions to brainstorm

1. **Cheap-eats scope:** all ~2,800 `fast_food` wholesale (includes fast-casual like Grill'd, Soul Origin) vs a curated budget-chain list (~1,300)? I recommend wholesale `fast_food` + `food_court` — OSM's `fast_food` tag already encodes the market's cheap-eats judgement — plus an explicit `cheap_restaurant` name-chain list only if you want Schnitz/El Jannah-class sit-down included.
2. **Dots vs pins for cheap eats** (recommendation above: dots named from 15.5, distinct colour).
3. **ME/Iranian/Arab halal keyword list:** my proposal — kinds whitelist (`supermarket`, `convenience`, `grocery`, `deli`, `butcher`, `bakery`, `greengrocer`, `seafood`, `frozen_food`) × keywords (`middle east`, `arab`, `lebanese`, `syrian`, `palestin`, `jordan`, `iraq`, `yemen`, `qatar`, `kuwait`, `bahrain`, `oman`, `egypt`, `morocco`, `persian`, `iranian`, `iran`, `afghan`, `turkish`, `halal`) × negatives (`kosher`, `indian`, `pakistani`, `bengali`, `chinese`, `vietnamese`, `thai`, `indonesian`, `malaysian`) — then a one-time review pass over the ~50–90 matches. Your call on the geography: bare "halal" alone matches Turkish/SE-Asian shops too, hence pairing it with ME keywords. (Counts from the live recon: ~40 name matches today, more once "Persian/Iranian" variants are added.)
4. **ATMs:** defer (recommend), or show generic ATMs with a "fees vary" disclaimer — fee-free status simply isn't in the data.
5. **Medical centres copy:** without bulk-billing data, the legend/popup must say "medical centre" not "bulk billing" — or PR C sources a real bulk-billing dataset.
6. **Beach naming:** polygons now (zero curation) + curated named anchors for the ~30 swimming beaches later, or skip anchors since suburb content will mention them?
7. **Picnic tables (2,324):** excluded — too dense, clutters; revisit with a per-park max rule if wanted.

**Bottom line:** every one of your 16 picks fits the enrich-the-tiles architecture. Two new tile layers (services, facilities), six new shopping kinds, one new scenery kind, ~7,200 new features, +425 KB of tiles, +1–2 files, zero new pyramids, and no budget gate moves from green. The only true data gap is government services (curate ~35 sites) and the two attribute gaps (bulk-billing, ATM fees) that need copy disclaimers until an external dataset is sourced.

### 8.7 Iranian businesses — measured reality (owner priority)

Full scan of `shop` + `amenity` metro data, 30 December 2026, with word-boundary-safe patterns (`\biran`, `persian`, `tehran`, `shiraz`, `saffron`…) — naive patterns without boundaries match "Iron**man 4x4**", "Flat**iron**", "Clothing And **Ironing**" and must not be used.

**What OSM actually carries today — ~15 genuine candidates:**

Retail (4): Persian Market (Dandenong North) · Zeytoon Persian Supermarket (Dandenong North) · Persian Halal Butchery & Grocery (Endeavour Hills) · Persian Halal Butchery and Grocery (Dandenong South).
Food (11–12): Ali Qapu (Wheelers Hill, cuisine=persian) · Maryam Restaurant + Maryam Pizza & Kebab (Fawkner, cuisine=persian) · Cyrus Restaurant (Vermont area, greek;persian) · Persian Flavours (Noble Park) · Persian Darbar Cafe (Dandenong) · Persian Cafe Restaurant (Dandenong) · Persian Halal Restaurant (Endeavour Hills) · Persian Halal Kebabery (Dandenong South) · Persian Kebab & Bakery (Springvale) · Collins Juice Breakfast (CBD, cuisine includes persian) · Saffron (Sunshine, unverified).

Rejected as false positives: Thai Saffron (thai), Golden Saffron Indian (indian), Saffron Cottage (indian), Saffron Grove (retirement home), Saffron fast_food (asian).

Two hard limits found by inspecting the real Protomaps archive: **`cuisine` does not survive into the `pois` layer** (attributes are name/kind/kind_detail/min_zoom only), so the tile pipeline can match Iranian **by name alone** (~4 retail hits); and OSM's total Iranian coverage (~15) is far below the real-world scene — Melbourne's Iranian community clusters around Dandenong's Stud Road "Little Persia" precinct, Springvale, Noble Park, Glen Waverley and Coburg/Fawkner, with many businesses simply not mapped.

Consequence: "as much Iranian coverage as possible" = **pipeline match (name-based, ~4–15) + a curated directory (target 40–60 verified businesses: groceries, bakeries, butchers, sweets/pastry, spice shops)** injected through the proven `shopping.pinned` mechanism (each entry with a source note), plus — ideally — contributing the verified places back to OpenStreetMap from ODbL-safe sources (businesses' own websites, on-site survey; never Google Maps), which grows the pipeline yield permanently. Iranian restaurants (cuisine=persian) are out of scope for the grocer kind; log them for a future food round.
