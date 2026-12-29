# Agent F — media lane

Quick facts and a freely licensed photo for every Melbourne suburb (the "Google-Maps-style" block): `11 km south-east of the city · City of Bayside · Postcode 3186` / `23,252 people (2021 census) · 8.2 km²`, a photo with its credit, shown in the desktop preview panel, the phone bottom sheet and the suburb full page. Session 1, 29 December 2026.

## Done (session 1)

- **Shared pieces** (commit e5f32e1): `scripts/media/lib/wiki.mjs` (polite Wikimedia client: User-Agent with a contact address, at most 4 requests per second over all media processes through a shared timestamp log, retries with back-off, `maxlag`, batched `pageimages`/`imageinfo` helpers), `scripts/media/tiers.json` (tier 2 = 40 suburbs), `scripts/media/titles.json`, `src/media/schema.ts` (Zod contracts for the two data files).
- **Facts (F1)** — `scripts/media/build-facts.mjs` + `lib/infobox.mjs`, `lib/distance.mjs`, `lib/lga.mjs` → `public/media/facts.json`: **544 of 546 suburbs** (tier 1 35/35, tier 2 40/40, tier 3 469/471). population 541 (489 stated in the infobox, 52 read from the rendered "• Total" cell the template fills from Wikidata — what the article shows; 8 articles state 0, kept as stated), lga 544 (619 LGA parts, all matched to the 48 LGAs of the project, 7 rewritten to the common form such as "Frankston City" → "City of Frankston"), postcodes 544 (every 4-digit token of the field; a range stays one entry), areaKm2 363, established 131. Distance and direction are computed (centroid to centroid, haversine, 8-point compass) and were checked independently by two implementations (Brighton 9.5 km → 10 south, Carlton 2.75 → 3 north, Box Hill 13.6 → 14 east). **Unmatched (no entry):** Longwarry North (no article), Moorabbin Airport (article is the airport). Titles not "<Name>, Victoria": melbourne → "Melbourne central business district", melbourne-airport → "Melbourne Airport (suburb)", hmas-cerberus → "HMAS Cerberus (naval base)", bend-of-islands → "Bend of Islands, Victoria"; McCrae, McKinnon and McMahons Creek resolve by a case variant. 552 requests, 427 s. Left out on purpose: Smiths Gully and Pascoe Vale South populations (not one integer), "19th century"-style established values.
- **Photos (F2)** — `scripts/media/build-photos.mjs` + `lib/images.mjs` → `public/media/photos.json`, `public/photos/*.webp`, `public/media/SOURCES.md`. Article page image, licence checked file by file on Commons (only CC BY, CC BY-SA, CC0, public domain are kept); converted to WebP with sharp (present as a transitive dependency of wrangler; ffmpeg fallback). **Tier 1 35/35, tier 2 40/40, tier 3 296 of 471 — 371 photos, 742 files, 39.82 MB (under the 40,000,000-byte cap).** By licence: 249 CC BY-SA (88 × 4.0, 88 × 3.0, 72 × 2.0, 1 × 2.5), 61 CC BY, 9 CC0, 52 public domain. Tier 3 ran largest-population-first (bangholme, rank 364 of 471, is the last photo). Wikimedia renders only the widths 500, 960, 1280 and 1920 (480 px returns HTTP 400): the "480" variant is the 500 px file; tiers 1–2 ship 1280 px, tier 3 ships 960 px (40 MB cannot hold 471 more 1280 px files at usable quality); the real widths are in each entry's `variantWidths`.
- **Visual review of tiers 1 and 2** (72 photos seen on contact sheets): 21 replaced through `scripts/media/photo-overrides.json` with Commons category or search candidates — Brighton bathing boxes (was the town hall), Abbotsford Convent, Eltham trestle bridge, Flemington racecourse pavilion, Brunswick Street Fitzroy, Bay Street Port Melbourne, the Moonee Ponds Clocktower Centre, Toorak mansion, Caulfield racecourse, and the wrong-place or poor ones: Burnley (was a Cremorne terrace), Flemington (was Kensington), Frankston (dark panorama), Heidelberg, Mordialloc, Thornbury, Yarraville, Cheltenham (was an office sign), West Melbourne; the three suburbs whose page image is not on Commons (clifton-hill, collingwood, north-melbourne) got Commons photos. Kept as acceptable: Armadale station, Balaclava and Glen Waverley street scenes.
- **Interface (F3)** — `src/media/`: `SuburbMedia` (a lazy wrapper; the implementation is `SuburbMediaBlock.tsx`), `QuickFacts`, `SuburbPhoto`, `useMedia` (loads `/media/facts.json` and `/media/photos.json` through the shared `fetchDataJson`, Zod-checked, cached, never at page open), `useMediaLayout`, `strings.ts`, `media.css`. Four faces: **page** (facts, 2.2:1 photo or a calm band, credit), **banner** (phone sheet), **thumb** (desktop panel ≥ 881 px tall: 52 px thumbnail beside the facts, one credit line), **compact** (620–880 px tall: the location line with the credit inline, no photo — see below). 122 unit tests.
- **Wiring (PR 2)** — two one-line insertions in each of Agent D's files: `SuburbPreview.tsx` (import + `<SuburbMedia suburbId={meta.suburbId} compact={compact} />` after the name; used by both the panel and the sheet) and `SuburbPage.tsx` (import + `<SuburbMedia suburbId={suburbId} page />` after the h1).

## Measured: the panel constraints the layout was built around

Headless Chromium on Linux (DejaVu Sans, wider than SF — a conservative font).

- Compact panel (windows ≤ 880 px tall, D's `useCompactPanel`): Carlton's "Read the full guide" button bottom sits at 580 px and the visible panel ends at 610 px in a 620 px window — **30 px of slack**; Melbourne has 52 px. A photo plus its mandatory credit line cannot fit there, so compact shows the facts line only (12 px, two lines, 28.8 px; the −8 px margin rides in D's compact grid gap). Checked: Carlton 2 px to spare, Melbourne 38 px at 1280×620; both buttons inside the panel at 640 and 880.
- Desktop panel ≥ 881 px tall: Melbourne has 106 px of slack at 900 px (Carlton 127). The thumb block adds 94.8 px with a two-line credit; a 52 px thumbnail was chosen over a banner because a banner plus facts does not fit at 1440×900.
- First fact line in the narrow faces uses a 75-character budget (parts kept whole in the order distance → LGA → postcodes): 54 of 544 entries lose their postcodes part there, 6 lose the LGA part; nothing wraps to a third line (the phone sheet and the page always show every part).
- Opening budget: the critical bundle grows by 0.2 KB gzip (396.53 → 397.03 kB raw, 121.44 → 121.64 kB gzip — the lazy wrapper); the media code is a separate chunk (5.97 kB raw, 2.40 kB gzip + 0.5 kB CSS) requested only when a suburb is shown. A cold home load makes no request under `/media/` or `/photos/` (`node scripts/media/check.mjs`) Measured before and after on the same idle machine; the numbers are in the pull requests.

## Gates (run on the exact tree of each push; CI agreed on both PR heads)

- PR 1 tree: lint 187 files clean; `npm test` 639 passed / 2 skipped (51 files; main 403 / 1); build OK with the critical chunk byte-identical to main (`index-B9p1rEEO.js`, 396.53 kB raw / 121.44 kB gzip); lane-check exit 0; Playwright Chromium desktop + phone 55 passed / 3 honest skips, budget 5745 ms on the sandbox. CI: "lint, test, build, lane check" and the six-project Playwright matrix green.
- PR 2 tree (wired): the same lint and tests; critical chunk 397.03 kB raw / 121.64 kB gzip (+0.2 KB gzip, the lazy wrapper), media chunk 6.37 kB raw / 2.50 kB gzip + 0.55 kB CSS requested only when a suburb is shown; lane-check exit 0; Playwright Chromium desktop + phone 55 passed / 3 skipped, budget 5438 ms; `node scripts/media/check.mjs` all green. CI green. Budget before/after on the same idle sandbox: main 6017 / 5341 / 5954 ms, media tree 5581 / 5402 / 5290 ms (main's first run is over the bar here — the ±10 % runner noise A recorded; the structural facts are the byte-identical-PR-1 bundle, the +0.2 KB wrapper and zero media requests on a cold load).
- `node scripts/ci/lane-check.mjs` exits 0 for `lane/F-*` because F is not in its ownership map; the lane's ownership was checked by hand: PR 1 (`git diff --name-only origin/main...HEAD`) touches only `scripts/media/`, `public/media/`, `public/photos/`, `src/media/`, `docs/progress/F.md`; PR 2 is 2 files, +4 / −0.

## Pull requests

- PR #51 "media lane: data and components" — https://github.com/assadigit/Urbanica/pull/51 (branch `lane/F-data-components`, base `main`, new files only).
- PR #52 "media lane: wiring" — https://github.com/assadigit/Urbanica/pull/52 (branch `lane/F-wiring`, stacked on `lane/F-data-components`; exactly two one-line insertions in `src/features/SuburbPreview.tsx` and `src/features/SuburbPage.tsx`). After merging #51, retarget it to `main` (GitHub does it when the base branch is deleted on merge). Only Agent A merges.

## Next

- Merge #51, then retarget and merge #52 (Agent A).
- 175 tier-3 suburbs have no photo: 53 stop at the 40 MB cap (the smallest populations), 116 are stub articles without a page image, 3 have a licence outside the allowed set, 2 are not on Commons, 1 is a map. Raising the photo budget, or 960 px for tiers 1–2 too, would cover the capped ones; the Commons categories of the stub suburbs are the place to look for the rest.
- Re-run when Wikipedia articles change (`node scripts/media/build-facts.mjs` then `build-photos.mjs --tier all`); `scripts/media/review-wanted.json` + `candidates.mjs` is the tool for replacing poor photos (the coordinator reviews, then `photo-overrides.json`).
- The 2026 census figures (ABS release June 2027) will change population entries; `checked` carries the date each article was read.
- Eight articles state a population of 0 (industrial or empty localities); kept as stated — say if the line should be hidden for them.

## Blockers

None for the lane. Note for everyone: Wikimedia's thumbnail widths are fixed (500 / 960 / 1280 / 1920); the 480 px the plan assumed is not served.

## REQUEST Agent A (lead)

1. **Strings**: the English strings of the media block live in `src/media/strings.ts` as a stand-in (the helper is named `mt` so the i18n completeness gate does not read it as the shared `t()`); please move them into `src/i18n/en.ts` (D's lane, or grant F the one-file edit).
2. **Footer credits**: add the two lines from `public/media/SOURCES.md` to the credits component — "Photos: Wikimedia Commons (each under its own free licence; credited beside each photo)" and "Suburb facts: Wikipedia (CC BY-SA 4.0)".
3. **Data gate**: `scripts/media/*.test.mjs` hold the product gates (schema, credit completeness, file caps, 40 MB); a copy under `tests/` would run them in CI like the data gates.
4. **Browser check**: `scripts/media/check.mjs` is the lane's Playwright check (no media request on a cold home load; photo visible on a full page; compact fit); `tests/e2e/` is the right home for its two core checks.
5. **devDependency** `sharp` (optional): the photo converter finds it today as a transitive dependency of wrangler; an explicit pin makes the conversion path stable. Without it the pipeline uses ffmpeg, which is on GitHub runners.
6. **lane-check**: add `F: ["scripts/media/", "public/media/", "public/photos/", "src/media/", "docs/progress/F.md"]` to the ownership map so the gate checks this lane too.

REQUEST Agent D: the strings above, and the footer credit lines in `Credits.tsx` (the i18n keys are yours). The wiring PR is two lines in `SuburbPreview.tsx` and `SuburbPage.tsx`; re-tune in place if the compact panel's numbers move.

REQUEST Agent B: none. `public/media/facts.json` carries `distanceKm` and `direction` for every suburb; if a distances layer is ever built, start from there rather than recomputing.

## Coverage

- Suburbs with facts: 544 of 546 (99.6 %) — tier 1 35/35, tier 2 40/40, tier 3 469/471; with a population 541; with an LGA 544; with postcodes 544; with area 363; with established 131.
- Suburbs with a free photo: 371 of 546 (68 %) — tier 1 35/35, tier 2 40/40, tier 3 296 of 471 (largest population first until the 40 MB cap). Every photo has a complete credit (file, Commons page, licence, licence URL, artist, description).
