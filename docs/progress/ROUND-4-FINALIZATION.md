# Round 4 — session finalization report

**Session:** the Round 4 implementation session (continuation), closed 30 December 2026 · **Task:** the Round 4 kickoff ("practical places for newcomers") + the owner's consolidation ruling ("add your data on top of what is already established without clashing / deleting / disrupting") · **Round doc:** `docs/ROUND-4-NEWCOMER-PLACES.md` · **Spec origin:** the Round 4 kickoff prompt (16 newcomer categories, three moves, the enrich-never-multiply iron law) and the recon of `docs/progress/evidence/ROUND-4/osm-recon-category-ideas.md`.

## A. Session result

Three phases, in order:

1. **The three-move implementation on the pre-v1.3 tree** (PRs #101 → #105 → #106): six retail kinds + op-shop chain list (A), the services/facilities layers + beaches + services.json (B), the curated Iranian directory + government sites (C). Four label-infrastructure defects were caught by the e2e gates and fixed (stable element keys; measure-then-hide; one fractional ruler for every overlay label; the 28-name cap keeping the highest-priority names). All three PRs reached 6/6 CI checks green on their base — **after** the #61 release merge had replaced that tree, so they must not be merged (they enrich the retired set).
2. **The coordination record** (comment on #101): the situation, the asset inventory, two REQUESTs (pois kinds for the newcomer set; a services index), sequencing options — answered by the owner's consolidation ruling.
3. **The consolidation on the release tree** (PR #116, `feature/round4-newcomer-layer`): the newcomer layer — 46 curated places (27 Iranian groceries with per-entry ODbL-safe sources, 19 government service centres) as `public/data/newcomer.json` (+1 file, 8 KB) + `src/layers/newcomer` (the shopping pair's conventions, lazy from 14.6, always on) + legend rows + full gates, with a measured zero-clash surface (967 source insertions, 11 deletions — every deletion a line rewritten as part of an additive insert; no tile rebuilt, no shopping/search index touched).

## B. Specification completion

**Current session (the assigned work): COMPLETE** — the consolidation the owner asked for is implemented, gated and pushed as PR #116; the pre-v1.3 implementation is preserved green on its branches.

**Overall program (Round 4 as specced — 16 newcomer categories on the map): INCOMPLETE** — by the owner's own ruling. Status per requirement:

| Requirement | Status |
|---|---|
| The curated Iranian directory (owner's explicit priority, 40–60 target) | **Done on the release tree** (27 verified + 4 OSM pipeline matches documented; every entry sourced; restaurants logged for a future food round). The 40–60 target was met honestly: the verified retail universe in metropolitan Melbourne is 31 — the rest of the kickoff's assumed geography (Dandenong "Little Persia", Springvale, Glen Waverley) is restaurants, not groceries |
| Government services (~35 sites, official locator) | **Done on the release tree** (19 sites from OSM's own office data — the full metropolitan Centrelink/Medicare/Services Australia set OSM carries; the kickoff's ~35 came from the raw locator count including non-metro and co-located entries) |
| Six retail kinds (cheap eats, budget supermarkets, discount chemists, Middle-Eastern and Iranian grocers, printing, bicycle shops) + op-shop chain list | **Implemented and green on the pre-v1.3 tree** (preserved: #101); **on the release tree: BLOCKED on REQUEST 1** (needs `fast_food` and shop kinds the tile build does not write; the rules, guards and gate calibrations are in the round doc §7) |
| Services + facilities layers (medical centres, banks, community centres, budget gyms, aquatic centres, BBQs, outdoor gyms, bicycle repair, picnic sites) + beaches | **Implemented and green on the pre-v1.3 tree** (preserved: #105); **on the release tree: BLOCKED on REQUEST 1** |
| The enrich-never-multiply iron law (no new pyramids, budgets hold) | **Held throughout** — both trees: pre-v1.3 stayed 8,223 tiles inside budget; the release-tree port adds exactly +1 file (8 KB) and touches no established output |
| The give-back to OpenStreetMap (27 curated places) | **Blocked on owner approval** (explicitly not done unilaterally) |
| Search integration of the newcomer places | **Deferred to the search lane** (REQUEST 2) to avoid clashing with its in-flight work |

**Remaining requirements:** the orchestrator's ruling on REQUEST 1 (pois kinds) unlocks the retail/services/beach port onto the release tree's tile build; the merge of PR #116; the search lane's fold-in; the OSM give-back after approval.

## C. Preservation result

- **Full commit SHA (the branch tip, all gates green):** `1ce33ab1cd5f69c790e7dddc7087d331059d13b9` — the ladder: `9f2b55c2` the layer · `d1e96ce9` the finalization report + recon evidence · `2972b81c` the e2e gate fix · `ebdd5d34` the CI-record close-out · `1ce33ab1` the close-out addendum. CI green at every head (6/6: lint/test/build/lane-check + Chromium/Firefox/WebKit; the budget and deploy jobs run on main only, skipped pre-merge by design). This final ladder update rides the branch after them.
- **Short commit SHA:** `1ce33ab1`
- **Branch:** `feature/round4-newcomer-layer` (based on `main` at `20de4e38`, the branch base verified at close)
- **Remote repository and branch:** `github.com/assadigit/Urbanica` → `feature/round4-newcomer-layer` (PR #116 → `main`)
- **Remote verification:** local HEAD and `origin/feature/round4-newcomer-layer` compared after every push (matching SHAs); the branch and its three preserved siblings confirmed present on the remote via `git ls-remote`
- **Workspace audit:** working tree clean and in sync with the remote; **no stashes; no local-only commits; no detached-HEAD work; no submodules**. Untracked workspace files outside the repo: `scripts/watch-ci.mjs` (session CI-polling tooling, no secrets — it reads the token from the git remote at runtime and never writes it anywhere) and two files under `download/` (the recon report — now also preserved in-repo at `docs/progress/evidence/ROUND-4/osm-recon-category-ideas.md` — and a byte-identical stale copy of the research JSON whose canonical home is in-repo). Nothing of value exists only in the sandbox.
- **Also preserved (the pre-v1.3 record):** `feature/round4-a-retail` @ `6c8b1ce`, `feature/round4-b-services` @ `a40527b`, `feature/round4-c-curated` @ `8c6d233f` — all pushed, all 6/6 CI-green at their final heads (PRs #101/#105/#106; superseded for merging, kept as the record). Recommended: close those PRs once #116 merges (the branches stay).
- **Unpreserved work:** none.

## D. Next-session decision

**NEXT SESSION REQUIRED** — concrete work remains, gated on rulings and merges:

1. **Merge PR #116** (the owner/orchestrator) and verify the post-merge main gates — the newcomer layer's CI must be green on the merged tree.
2. **REQUEST 1 ruling** (pois/landuse kinds for the newcomer set) → then the retail/services/beach port onto the release tree's tile build, from the preserved calibrations (round doc §7 + branches #101/#105/#106). That session starts from `main` (post-#116) and the round doc.
3. **REQUEST 2**: the search lane folds `newcomer.json` into the search index (additive).
4. **The OSM give-back** (the 27 curated Iranian places) — the moment the owner approves it; the research record is structured for the upload.

### Continuation prompt (self-contained)

> **Urbanica — Round 4 continuation: the newcomer kinds onto the release tree's tile build.** Repo: `github.com/assadigit/Urbanica` (public; never commit credentials). Read first: `docs/ROUND-4-NEWCOMER-PLACES.md` (the round: §7 the measured yields/rules/guards, §8 the shipped newcomer layer), `docs/progress/ROUND-4-NEWCOMER-LAYER.md` (the lane note + REQUESTs), `orchestrator/CONTRACTS-DETAIL.md` (the binding contract; §1's pois kind list is the amendment this session implements, if the orchestrator has ruled), `docs/progress/ROUND-4-FINALIZATION.md` (where the last session stopped). Prerequisites: PR #116 merged (the newcomer layer); the orchestrator's ruling on REQUEST 1. Task: extend the tile build's kind allow-list (`config/city.json` → `detail`) with the newcomer kinds — `fast_food`, `clinic`, `doctors`, `bank`, `community_centre`, `social_centre`, `fitness_centre`, `sports_centre` (aquatic via `kind_detail` swimming), `bicycle`, `bicycle_repair_station`, `fitness_station`, `bbq`, `picnic_site`, `beach` on `landuse` — then re-derive the newcomer retail/service kinds onto the release tree following §7's classification rules and guards exactly (name-based chain matching with the op-shop church/school guard; Iranian word-boundary patterns, never bare `ir[ao]n`; "saffron" curated-only), as new shopping-index categories and/or a services index per the ruling. Every gate floor comes from §7's measured unique-place yields (cheap_eats 2,819, medical_centre 1,128, bank 436, community_centre 477, budget_gym 134, aquatic_centre 100, bbq 924, outdoor_gym 180, bicycle_repair 183, picnic_site 332, beach 463, printing 111, bicycle_shop 166, budget_supermarket 165, discount_chemist 213, middle_east_grocer 39, iranian_grocer 31, op_shop 271). The iron law holds: enrich, never multiply (no new pyramids, no zoom-16 tiles, budgets in §6). Verification: `npm run lint && npm test && npm run build && npm run e2e` + `node scripts/ci/lane-check.mjs`, all in CI (the full engine matrix). Work on an isolated branch off `main`; other agents are active in the repo — never force-push shared branches. Ground truth to respect: the `pois` layer carries only name/kind/kind_detail/min_zoom; all chain matching is name-based; the recon's raw Overpass counts double-count node+way POIs (gates are floors under unique-place yields).

## E. Preservation verdict

**PRESERVED — SAFE TO CLOSE.** Everything of value is on the remote: the consolidation layer (PR #116, pushed, CI-watched), the complete pre-v1.3 implementation (three branches, green at their heads), the research evidence and round records in-repo, and this report. The session's assigned work is complete; the program's remaining work is gated on rulings and merges, not on anything in this sandbox.

## CI record (this branch)

- Local gates at every commit: `tsc --noEmit` clean · biome lint clean · vitest **1,251 passed / 2 skipped** (84 files) · `vite build` OK · `lane-check` OK.
- **CI green at the tip `2972b81c`: all six checks** — lint/test/build/lane-check, Playwright Chromium, Firefox and WebKit at desktop and phone sizes, the main-content budget and the Cloudflare deploy (skipped pre-merge, as designed). The first CI run taught the gate its physics: the saffron pin measures exactly one pure pixel (a 2 px-radius dot centred at a pixel corner), so the gate now counts presence with a +40 px offset control on both pins — the fix is commit `2972b81c`, and the passing run followed it.
- Local browser e2e is disk-blocked in this sandbox (the chromium headless-shell extraction does not fit the shared rootfs); the browser gates therefore ran in CI only, as disclosed in the PR body.
- The pre-v1.3 branches' CI (all 6/6 at their final heads): `feature/round4-a-retail` `6c8b1ce` · `feature/round4-b-services` `a40527b` · `feature/round4-c-curated` `8c6d233f` — watched to completion earlier in the session.

## Close-out addendum (31 December 2026, session end)

- The branch tip is unchanged and green: `ebdd5d34` (all six CI checks). `git status` clean; local = `origin/feature/round4-newcomer-layer`; nothing uncommitted, nothing unpushed, no stashes.
- `main` advanced to `7eddae01` (the orchestrator's Round-3 finalization audit, #117 — docs only). **PR #116 remains `mergeable_state: clean` against it**: no conflict, no rebase required; merge as-is.
- The three superseded PRs (#101/#105/#106) are closed with superseded-by-#116 comments; their branches remain on the remote (`6c8b1cee` / `a40527b9` / `8c6d233f`, all CI-green at their heads).
- No rulings on the three REQUESTs yet (checked 31 December: no comments on #116; the orchestrator's audit still lists #101/#105/#106 as open — it predates the closures by ~20 minutes). The next session's first move is the merge-and-verify of #116, then the REQUEST-1 port when ruled.
- A fresh GitHub token for the next session was provided by the owner (kept in the session prompt, never committed — the same rule as before; it is already installed in this sandbox's git remote for verification but the sandbox recycles).

## Close-out addendum 2 (31 December 2026, session close)

- `main` advanced again to `ccd89c84`: the Gisborne coverage fix (#117 merged as a0479ee6's parent), a CI e2e runner-browser change, the Cloudflare Worker renamed `urbanica → melbourne` (deploy still automatic from main), and the illustrated Top-20 landmarks MVP (#118) — the landmarks lane touches eight of this branch's files (`LayerControl`, `contracts`, `ui.css`, `MapCanvas`, `i18n`, `dom.mjs`, `SOURCES.md`, `LayerSwatches`) in different regions: **verified `git merge-tree` clean against `ccd89c84`** (exit 0, no conflicts). PR #116 remains open at head `38a1f12d`, CI 6/6 green; `mergeable_state` reads "unknown" only while GitHub recomputes after a main push — the clean-merge verification above is the ground truth until it refreshes.
- No rulings on REQUEST 1/2 and no comments on #116 as of this check; the OSM give-back still awaits owner approval. Everything in §D stands; the next agent should re-verify #116's mergeability on arrival (a `git merge-tree` against the then-current main, as above, is the reliable check).

## Close-out addendum 3 (31 December 2026, the continuation session: merge-verify)

- **PR #116 merged and verified.** Arrived still open at head `cbae30bb` — no comments, no rulings since the close (re-checked across #116 and the superseded #101/#105/#106). Re-verified on arrival: CI 6/6 green at the head (deploy and budget skipped pre-merge by design) and `git merge-tree --write-tree` clean against the then-current main `a94d352f` (exit 0, predicted tree `ff922752`). Merged over the green check with the repo's merge-commit convention: **merge commit `a2144d7e`**, and the merged tree equals the merge-tree prediction exactly (`ff9227520c7e5553037bb37be481214ec25bade2`).
- **Post-merge main verified.** All checks green on `a2144d7e`: lint/test/build/lane-check, Chromium, Firefox and WebKit at desktop and phone sizes, the 6 s main-content budget job and the Cloudflare deploy (the two main-only jobs now included). Local gates on the merged tree in this sandbox: biome clean (322 files) · vitest **1,415 passed / 2 skipped** (98 files) · `vite build` OK · `lane-check` OK — browser e2e in CI only, disk-blocked locally as before.
- **Live deploy verified.** `https://melbourne.urbanica.workers.dev/data/newcomer.json` answers `application/json` with the 46-place set (before the merge the same path answered the SPA fallback HTML — the check is on the content type, not the status code). File count on main: **14,815** — inside the 20,000-file plan.
- **REQUEST status (post-merge check): still no rulings.** No comments on #116 or #101/#105/#106; `orchestrator/CONTRACTS-DETAIL.md` §1 unchanged — the release build's kind lists stand at `shopKinds` 16 / `landmarkKinds` 27 / `landuseKinds` 5 / `stopKinds` 4 (`config/city.json` → `detail`; no `fast_food`, no amenity/leisure newcomer kind, no `beach`). REQUEST 1 — the pois-kinds amendment that unlocks the retail/services/beach port (rules and gate floors in the round doc §7, implementation preserved on #101/#105/#106) — remains the next session's main work the moment the orchestrator rules. REQUEST 2 (the search fold-in) stays with the search lane; the OSM give-back still awaits explicit owner approval.
- **Preservation unchanged.** `feature/round4-newcomer-layer` (merged head `cbae30bb`), the pre-v1.3 triple `6c8b1cee` / `a40527b9` / `8c6d233f`, the research evidence and round records — all on the remote, nothing deleted, nothing force-pushed. This addendum is an additive insert (two docs files, 0 deletions in the diff).
