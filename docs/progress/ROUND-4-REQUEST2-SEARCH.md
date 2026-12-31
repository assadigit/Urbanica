# Round 4 — REQUEST 2: search finds the newcomer places

**Lane:** the search fold-in, authorised by the owner 31 December 2026 · **Branch:** `agent/request2-search`, off `main` at `79ead6e5` · **Records:** `docs/progress/ROUND-4-REQUEST1-PORT.md` (REQUESTs carried), `docs/progress/ROUND-4-FINALIZATION.md` addendum 5, CONTRACTS-DETAIL §14 (amended here).

## What ships

| Piece | Where | Notes |
|---|---|---|
| The fold-in | `scripts/data/build-search-index.mjs` | `shopping.json` (grown, 5,165 stores), `services.json` (2,338 places) and `newcomer.json` (46 curated places) are search-index inputs alongside the detail tiles. Eleven new kinds after `fruit_veg`: `cheap_eats`, `middle_eastern_grocer`, `iranian_grocer`, `printing`, `bicycle_shop`, `medical_centre`, `bank`, `community_centre`, `budget_gym`, `aquatic_centre`, `government_service` (53 kinds, 54 with bus stops). An unmapped category in any of the three indexes fails the build loudly instead of silently dropping a class of places. The curated Iranian groceries dedup against shopping.json's pinned copies (same kind + name + ~100 m cell), so each draws once in search too. Wholesale clubs (Costco) move from `supermarket` to `discount_chain`, the kind CONTRACTS-DETAIL §14's example and the pins gate always expected. |
| The healed floors | `scripts/data/data.test.mjs` (+ the same flag in the build) | `metropolitan` read a `fixture` field the release build never writes, so the §14 floors were structurally skipped. It now tests `detail.json`'s tile count (> 1,000), the same test the file's other full-set gates use, and the floors actually run. |
| The landmarks floor | `scripts/data/data.test.mjs`, CONTRACTS-DETAIL §14 | Kept at 1,100, counted over the full §2 landmark vocabulary it was calibrated against: measured 1,598. The original ten kinds alone sum to 889 — the set definition lagged the vocabulary, so the set was aligned rather than the floor lowered. Three vocabulary kinds (`landmark`, `lighthouse`, `botanical_garden`) yield zero entries on the current tile set (`detail.json` carries no such pois counts) and are exempt from the every-kind-used gate until a tile build carries them. |
| The rebuilt index | `public/data/search-index.json` | 57,592 → **63,211 entries** (+5,619); 2,609,040 → 2,911,814 bytes, inside the 3 MB §14 budget. Near suburbs unchanged at 541; address street names 3,608 → 4,501; places with an address street 8,003 → 13,621. |
| The search UI | `src/features/searchIndex.ts`, `searchAll.ts`, `SearchBox.tsx`, `src/i18n/en.ts`, `src/design/icons/registry.ts` | Plain-terms badges matching the map legend ("Cheap eats", "Iranian grocery", "Medical centre", "Government service centre", …), one Tabler glyph per new kind (registry cap 48 → 59, two glyphs reused), map dot tones as icon tints, and ranking with the shopping/services families. |

## Measured counts (published index → rebuilt index)

New kinds: cheap_eats 0 → 2,848 (of 2,851 stores; 3 dedup) · middle_eastern_grocer 0 → 39 · iranian_grocer 0 → 31 (27 curated + 4 pipeline, counted once) · printing 0 → 111 · bicycle_shop 0 → 167 (of 169) · medical_centre 0 → 1,140 (of 1,143) · bank 0 → 451 · community_centre 0 → 501 (of 503) · budget_gym 0 → 135 (of 138) · aquatic_centre 0 → 102 (of 103) · government_service 0 → 19.

Grown established kinds (the published index predated REQUEST 1's shopping rebuild): discount_chain 167 → 199 (incl. the 5 Costco entries), op_shop 199 → 227, chemist 208 → 238, supermarket 1,046 → 1,031 (Costco entries moved to discount_chain; the rest is the grown index's own recount). Streets, stations, tram stops, landmarks, parks and water are unchanged.

Pinned examples in the gate: "226 Sushi" (cheap eats, Melbourne), "Darkoob Persian Grocery" (Iranian grocery, Blackburn South, exactly once), "Albert Park Medical Centre" (medical centre, Albert Park), "Centrelink Box Hill" (government service centre).

## Gates

Recorded in the branch's final report / PR: lint, full unit + data tests, build, lane-check, and the search e2e where the sandbox allows. Merge, CI and live verification are the parent's to coordinate; this branch does not merge itself.

## Remainders

- The seven placeholder shopping-logo squares and the OSM give-back are unchanged (owner decisions recorded in addendum 5; the give-back was declined 31 December 2026).
- `landmark` / `lighthouse` / `botanical_garden` search kinds stay zero-yield until a tile build carries those pois kinds.
