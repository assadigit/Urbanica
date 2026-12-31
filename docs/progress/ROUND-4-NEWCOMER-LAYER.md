# Round 4 — the newcomer layer on the release tree

**Lane:** the Round 4 consolidation (the owner's direction of 30 December 2026: *"add your data on top of what is already established without clashing / deleting / disrupting something, like a layer of enriching data on top of the existing data"*) · **Round doc:** `docs/ROUND-4-NEWCOMER-PLACES.md` (§8 is this port) · **Research record:** `docs/progress/evidence/ROUND-4/iranian-directory-research.json` · **Branch:** `feature/round4-newcomer-layer`, based on `main` at `20de4e38`.

## What this lane is

Round 4 ("practical places for newcomers") was first implemented in full on the pre-v1.3 detail tree (PRs #101 → #105 → #106, all six CI checks green on their base — preserved on their branches). The #61 release merge then replaced that tree with the authoritative Round 3 set, and the owner ruled: consolidate as an enrichment layer. This lane is that consolidation — the curated, hand-verified assets shipped on the release tree with a **zero-clash surface**:

- no tile rebuilt, no tile kind added (the 12,446-tile set is untouched);
- `shopping.json`, its categories, the sprite and the search index untouched;
- no established layer, threshold, test or legend row modified — every change is a new file or an additive insert.

## What ships

| Piece | Where | Notes |
|---|---|---|
| The curated index | `public/data/newcomer.json` (8 KB, +1 file) | 46 places: 27 Iranian groceries + 19 government service centres; the shopping store's published shape, one-to-one with `config/city.json` → `newcomer.places` |
| Provenance | `config/city.json` → `newcomer.places` | Every entry: `sourceUrl` (the business's own site / community directory / OSM node) + `checkedOn` + the coordinate derivation in `note`; schema'd in `config/city.schema.json` |
| The build | `scripts/data/build-newcomer.mjs` | Standalone (the seifa precedent — no build-all step); Vicmap locality join; fail-loud metro containment and duplicate-name guards; the plaza note (two real businesses may share one address geocode) |
| The layers | `src/layers/newcomer/index.ts` | `detail-newcomer-dot` + `detail-newcomer-label`, the shopping pair's conventions: saffron `#c79127` / navy `#1d2f4e`, owner-named treatment (dot 14.6, label 15.0), native symbol labels |
| The loading | `src/map/DetailLoader.tsx` | Lazy from zoom 14.6 like the shopping index; always on (no overlay flag); the opening view fetches nothing (spec §7.4 unchanged) |
| The legend | `src/features/LayerControl.tsx` | Two symbol rows beneath the shopping group's list; tokens mirrored in `tokens.css`/`ui.css` and gated in `tokens.test.ts` |
| The gates | `src/layers/newcomer/index.test.ts` · `scripts/data/data.test.mjs` (newcomer block) · `src/map/DetailLoader.test.tsx` · `tests/e2e/detail.e2e.ts` (newcomer pins block + two classifier windows in `scripts/e2e/lib/dom.mjs`) | Unit + data + loader gates run locally; the pixel gate runs in CI (Chromium-desktop, the shopping pins gate's own pattern) |
| The records | `docs/ROUND-4-NEWCOMER-PLACES.md` (§7 verification record, §8 this port) · the research record · a `SOURCES.md` row | The geography finding is in §7: the Iranian grocery scene is the north-east corridor (Templestowe/Doncaster East/Bulleen/Box Hill North), not Dandenong's "Little Persia" (a restaurant scene) |

## REQUESTs carried (orchestrator's ruling needed — stand-ins in use, per the contract's own rule)

1. ** pois kinds for the pipeline-derived newcomer kinds** (on #101): `fast_food`, `clinic`, `doctors`, `bank`, `community_centre`, `social_centre`, `fitness_centre`, `sports_centre` (aquatic via `kind_detail`), `bicycle`, `bicycle_repair_station`, `fitness_station`, `bbq`, `picnic_site`, and `beach` on `landuse`. The classification rules, their guards and the measured gate calibrations are preserved in the round doc §7 and the retired branches (#101/#105/#106) — the port onto the tile build is mechanical once §1 is amended.
2. **Search integration**: the search lane folds `newcomer.json` in (one more input, additive) — left to that lane to avoid clashing with its in-flight work.
3. **The give-back to OpenStreetMap**: the 27 curated Iranian places are exactly the ones OSM lacks; the research record is structured for the upload. Waits for the owner's approval, unchanged.

## Verification (local sandbox, this branch)

- `tsc --noEmit` clean · biome lint clean · vitest: **all green** (the new layer, loader, tokens and data blocks included) · `vite build` OK · `node scripts/ci/lane-check.mjs` OK.
- Local browser e2e remains disk-blocked in this sandbox (the chromium extraction does not fit the shared 9.9 GB rootfs) — the pixel gate runs in this PR's CI, the full Chromium/Firefox/WebKit × desktop/phone matrix.
- Data: 46 places (27 + 19), 8,073 bytes (budget 32,768), every place inside the metro perimeter and the detail bounds, one-to-one with the config, all `pinned: true`, all `chain: null`.

## Status (31 December 2026, post-merge)

**The layer is merged and live.** PR #116 merged as `a2144d7e` (the continuation session's merge-verify: CI 6/6 green at the head, `git merge-tree` clean against main `a94d352f`, merged tree identical to the prediction; all checks green on the merge commit including the budget and deploy jobs). `https://melbourne.urbanica.workers.dev/data/newcomer.json` answers `application/json` with the 46-place set. All three REQUESTs remain unanswered — the §7 port is blocked on REQUEST 1's ruling exactly as before, the search fold-in stays with the search lane, and the give-back awaits owner approval. The record of this check is `docs/progress/ROUND-4-FINALIZATION.md` addendum 3; the refreshed continuation prompt for the REQUEST-1 port is addendum 4 of the same file.
