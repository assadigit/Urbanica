
# Agent E — QA (map-detail round)

Round 3 "map detail". Branch `agent/e-qa` · worktree `worktrees/e-qa` · base: Session-0 tip `b46c6d3` on `integration/map-detail`. Report format: `orchestrator/AGENT-RULES.md` §6.

## Round 3 — Session 6 (2026-12-31): the round verified in main — the closing record

### 1. Status

**AGENT E — DONE (Session 6: the round's close — the in-main verification, the live-site spot-check, the branch disposition). Agent E is finished.** Round 3 is verified IN MAIN: PR #61's merge `475974c2` (2026-12-30T07:01Z), `9e97b2cb` and `951400f6` are all ancestors of main tip `ccd89c84` (verified with `git merge-base --is-ancestor`), and the gates measured on main's tip in this session are green — lint 289 files 0/0, unit **1261 passed / 2 skipped**, build exit 0, Chromium both projects **134 passed / 0 failed / 10 skipped** (identical to CI's latest main-push run), the budget **4948 / 4927 / 4641 ms** solo (CI's authority number: **4745 ms**). The live site is spot-checked end-to-end (`docs/qa/live-spot-check.json`): every data file 200 with the sign-off byte counts, the round's zoom hierarchy verified at all six test places (31 screens), the §9 overlay controls verified (all rows, the toggle flips layer visibility and back), zero console/page errors. Two live findings: the Worker rename means the current deploy answers at **melbourne.urbanica.workers.dev** (the pre-rename hostname still serves a frozen deploy), and `wheelHalf`'s trusted wheel is inert after the drag-centre pan on this build — the manifest's "z12.5" frames were captured at zoom 12.0 (a calibration note, recorded below; no gate weakened, no product defect). The branch disposition is executed per the Session-5 audit: the superseded `agent/e-qa` is never merged as-is; its three docs-only commits are cherry-picked onto the fresh `agent/e-qa-session6` (based on main), which carries this session's records and is open as **PR #120** — the Session-5 PR-creation blocker did not reproduce (the token now answers `POST /pulls` with 201).

### 2. Base / branch / worktree

`agent/e-qa-session6` = main tip `ccd89c84` (PR #118's merge: the round + Round-4's rent/retail/services/curated/landmarks work + the Gisborne fix + the Worker rename `a0479ee6`) + the three cherry-picked docs commits (`9dd8b19e`→`7dc6b76e` the Session-5 record, `948539a3`→`504a8828` the PR-blocker note, `92d18fc3`→`7cd2eca7` the Session-5 finalization audit — all docs-only, verified `--stat` = E-QA.md alone) + this session's commits. This sandbox: a fresh clone at `/tmp/urbanica-e`, `npm ci` from the unchanged lockfile, Playwright Chromium 161.0.8219.4 installed fresh.

### 3. Files created / modified

`scripts/e2e/live-spot-check.mjs` (new — the live-site spot-check: the round's camera model against the deployed worker, the DNS-pinned Chromium, the zoom-hierarchy assertions, the overlay-control interaction pass), `docs/qa/live-spot-check.json` (new — the machine-readable report) + `docs/qa/live-*.png` (9 evidence frames, each under the 400 KB capture budget), `docs/QA-REPORT.md` (the Session-6 section + the Round-1 §3 pointer), `docs/progress/E-QA.md` (this record). No test, no gate, no product file touched.

### 4. Summary and decisions

- **The in-main verification is the gates on main's tip, cross-checked against CI's own main-push run** — the same `--grep-invert "main content"` line CI runs, so the numbers are directly comparable: local 134/0/10 vs CI 134/10 — an exact match. The Session-5 tree's 120/0/10 grew by the Round-4 lanes' tests; nothing of the round's own suite was weakened or removed (the release's `map-ui.e2e.ts` locator question resolved in main's favour — the "Map key" wording — before this session; this session changed no test).
- **The live-site check ran from the sandbox that "could not" run it**: the resolver answers no A record for `*.workers.dev`, but the edge IP is obtainable via DNS-over-HTTPS and Chromium accepts `--host-resolver-rules`. The check is honest about being pinned (recorded in the report's `pinnedBecause`).
- **The hostname finding**: `urbanica.urbanica.workers.dev` (the URL every record since the release cites) is a FROZEN pre-rename deployment (`index-DAZDqkTw.js`); `melbourne.urbanica.workers.dev` serves the current deploy, byte-identical in bundle names to this session's fresh build of main's tip (`index-CLp0aON8.js`). The spot-check ran against the current one. The orchestrator should delete the stale worker (REQUEST below).
- **The `wheelHalf` calibration finding**: after `centreCamera`'s synthetic drag, a trusted wheel (Playwright's `page.mouse.wheel`) is silently ignored by this maplibre/chromium build — measured across six places: four stayed at zoom 12.0000, two landed at 12.3161 (flaky, not deterministic). The manifest's "z12.5" frames were therefore captured at zoom 12.0 (mostly) — valid network-view frames with an off zoom label. `wheelHalf`'s +0.5/notch comment is also off: one −225 notch is +0.316 measured. The live check's z12.5 screens use two SYNTHETIC in-page wheel notches (the same `dispatchEvent` class the model's own `dragBy` uses) landing at ≈12.63 — above the 12.5 tram threshold they exist to verify — with `measuredZoom` recorded on every screen. No e2e gate ever depended on `wheelHalf` (verified: no gate references it; the landmarks gate uses the map-hook `setView` with a landed-zoom assertion).
- **The coast screen's z14/z15 views legitimately hold shoreline streets** (the place is ~1 km offshore; at z14/z15 the eastern view edge reaches the shore). The spot-check asserts the coast gate's own meaning — the canvas-centre box paints water, no detail geometry in it — rather than the whole view; the whole-view counts are recorded beside it.
- **The branch disposition follows the Session-5 audit exactly**: `agent/e-qa` @ `92d18fc3` is superseded (its `4fc6730f` locator change would regress main's "Map key" wording) and is never merged as-is; its value — the Session-5 records — is preserved by the cherry-picks. The fresh branch also carries the live-check script and the Session-6 records.

### 5. Commands run and results

| Command | Result |
|---|---|
| `git merge-base --is-ancestor {475974c2, 9e97b2cb, 951400f6, ac8452f8} main` | all YES — the round, the Session-3 tip, PR #81's head and the crash fix are in main |
| `npm ci` | exit 0 (lockfile-exact) |
| `npm run lint` | exit 0 — **289 files, 0 errors, 0 warnings** |
| `npm test` | exit 0 — **85 files, 1261 passed, 2 skipped** |
| `npm run build` | exit 0 — tsc clean, `✓ built in 2.74s`, `index-CLp0aON8.js` (the live deploy's exact bundle name) |
| `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone --grep-invert "main content"` | **134 passed, 0 failed, 10 skipped** (22.2 min, exit 0) — matches CI's main-push Chromium run exactly (134/10, 10.2 min) |
| budget ×3 solo (`tests/e2e/budget.e2e.ts --project=chromium-phone`) | **4948 / 4927 / 4641 ms — all pass** (< 6000; load 2.1–2.5) |
| CI's latest main-push run (52867420604, the cross-check) | **all success** — Chromium 134/10, Firefox 125/19, WebKit 125/19, budget **4745 ms**, quality + deploy green; every completed main-push run since the merge green (one E2E run on `7eddae01` was cancelled mid-flight by the next push — its CI twin and the next push's full matrix are green) |
| live data probes (curl, pinned hostname) | every file 200 with the sign-off bytes: detail.json 5,677 B · train 91,689 B · tram 48,237 B · bus 855,635 B · shopping.json 400,093 B · search-index 2,609,040 B · sprite layout 1,251 B · real tiles 200 with bytes (15/29577/20110 = 12,301 B; 14/14789/10053 = 75,823 B); absent paths answer the SPA fallback (200 text/html), including the retired `data/streets/metadata.json` and tiles genuinely absent from the 12,446-tile set (verified against the local tree) |
| `node scripts/e2e/live-spot-check.mjs` | the 31-screen ladder + the overlay pass — **status PASS** (every asserted check green, 0 console errors, 0 page errors); `docs/qa/live-spot-check.json` + 9 evidence frames |
| `npx biome lint scripts/e2e/live-spot-check.mjs` | clean |

### 6. Evidence

`docs/qa/live-spot-check.json` (the full machine-readable report: every screen's measured zoom, per-group and canary feature counts, the centre-box counts, every check with its asserted/recorded flag, the overlay-control interaction), `docs/qa/live-*.png` (9 frames: the CBD ladder z11/12.5/14/15/16, footscray z15, coast z15, the phone CBD z15, the streets-off toggle proof), `docs/QA-REPORT.md` "Map-detail round — Session 6" (the numbers and findings above).

### 7. Sources, retrieval dates, limitations

Live-site states read 2026-12-31 UTC (09:00–10:10 HKT) from `melbourne.urbanica.workers.dev` pinned to the edge A record resolved the same day via DNS-over-HTTPS; PR/CI states from the GitHub API 2026-12-31 UTC (runs 52867420817/604). Limitations: the live check is Chromium-only at one moment (the six-project CI matrix is the standing authority); the DNS pin means the check exercises the edge IP of the day, not the sandbox's own resolver path; the tram-threshold screen sits at ≈12.63 (two notches), not exactly 12.5 — the wheel is the only public fractional zoom control and its notch is +0.316; WebKit/Firefox remain CI-only, as every session.

### 8. Commits and PR

Branch `agent/e-qa-session6`: the three cherry-picks (`7dc6b76e`, `504a8828`, `7cd2eca7`) + this session's commits (`de0db7eb` the live-check script + report + evidence, `61f12fcc` the docs, `fab5971b` the PR correction). Pushed to origin. **PR #120 opened this session** (https://github.com/assadigit/Urbanica/pull/120, agent/e-qa-session6 → main): **the Session-5 PR blocker did NOT reproduce** — the orchestrator-supplied token now answers `POST /pulls` with 201 (2026-12-30 it answered 404, the missing pull-requests write); the second supplied token answers 422 only because the PR already existed. The blocker is closed: this session opened its own PR, and the branch is docs + one new script + evidence, no product change. **CI on the PR head `fab5971b`: both workflows green** — CI (run 52884117799: lint, test, build, lane check) success; E2E (run 52884117831) success with the matrix matching main exactly: Chromium **134/10** (11.8 min), Firefox **125/19** (8.0 min), WebKit **125/19** (15.9 min); the budget job is skipped on PR runs by the workflow's own rule (CI measures it on the main push).

### 9. REQUESTs and findings for the orchestrator

1. **REQUEST (branch move):** the remote `agent/e-qa` @ `92d18fc3` is superseded — merge **PR #120** (this branch into main) and then delete the stale `agent/e-qa` (and `agent/e-qa-session6` once merged). Agents never force-push, so the branch pointer itself is the orchestrator's action if it prefers a move to a merge.
2. **REQUEST (the stale worker):** delete the pre-rename worker so `urbanica.urbanica.workers.dev` stops serving the frozen `index-DAZDqkTw.js` deploy (the URL the release records cite); the current deploy is `melbourne.urbanica.workers.dev`.
3. **Finding (calibration, informational):** `wheelHalf` (scripts/e2e/lib/camera.mjs) is inert after the drag-centre pan on this build, and its +0.5/notch comment is off (+0.316 measured) — the manifest's "z12.5" frames sit at zoom 12.0 (mostly). No gate depends on it. If a future capture set wants true z12.5 frames, use two synthetic notches or the map-hook `setView` (as landmarks.e2e.ts does, with a landed-zoom assertion).
4. **The tsconfig REQUEST stands** (Session-5 §9): type-check `tests/e2e` in CI — the missing-export crash class stays invisible to lint/vitest/build.

### 10. Risks and follow-up

The live check is a spot-check, not a standing monitor — CI's main-push matrix remains the authority. The DNS-pinning recipe depends on the edge IP of the day (re-resolve via DoH if it stops answering). Round-4's landmarks layer changed the z12.5 landmark behaviour (first at 12.5, the owner's correction) — this session's z15/z16 landmark counts on the live screens reflect the Round-4 layer and are recorded as measured, not compared against the Round-3 captures.

### 11. Exact next step

None for this lane — the round is verified in main, the records are pushed, and **PR #120** carries the branch. The orchestrator's close-out: merge PR #120, delete the superseded `agent/e-qa` branch, and retire the stale pre-rename worker hostname. **Agent E is finished.**

---

## Round 3 — Session 5 (2026-12-30): the post-merge verification found PR #61 red — the release-merge casualties diagnosed and fixed

### 1. Status

**AGENT E — DONE (Session 5: the CI unblock).** The briefed post-merge verification could not start: **PR #81 is merged** (2026-12-30 01:15 UTC, head `951400f6`) but **PR #61 (`integration/map-detail` → `main`) is open and red** — all three Playwright matrix jobs fail on its head `77aeed44` while the quality job passes. Diagnosis and fix are this session's work; the round is **not yet in main**, so the in-main verification (§11) is still owed.

### 2. Base / branch / worktree

`agent/e-qa` = `origin/integration/map-detail` `77aeed44` (the release tree PR #61 carries: the round + main's measure/socio-economic/map-interaction rounds + PR #90's WebKit attribution fix) + this session's commits. This sandbox: a fresh workspace-root clone (the round's worktrees no longer exist — the sandbox was recycled); `node_modules` from a lockfile-exact `npm ci`.

### 3. Files created / modified

`scripts/e2e/lib/dom.mjs` (restored `renderedFeatures`, verbatim from main), `tests/e2e/helpers.ts` (restored the minimal hook-query closure: `MapHookMissingError`, `RenderedQuery`/`RenderedFeature`, `rendered`, `findRenderedPixel` — verbatim from main), `tests/e2e/map-ui.e2e.ts` (the socio-economic test opens the legend through the suite's own `expandLayerControl`), `docs/progress/E-QA.md` (this record).

### 4. Summary and decisions

- **Casualty 1 — every Playwright job died at collection** (`SyntaxError: The requested module './helpers' does not provide an export named 'findRenderedPixel'`): the release merge `10a868cc` kept main's `measure.e2e.ts` (the measure round) while the round's rework had trimmed `helpers.ts`/`dom.mjs` of the hook-query family — the same crash class 7d7d2a3f fixed once before, reintroduced by taking main's test without its helper. Not caught by lint/vitest/tsc because `tsconfig.json` includes only `src` (biome does not resolve cross-module types; vitest ignores `*.e2e.ts`; tsc never sees the file) — only Playwright's runtime ESM loader catches it. **Fix: restore the minimal closure verbatim from main** (`renderedFeatures` in dom.mjs; the four names in helpers.ts) — no reimplementation, no reformatting; `measure.e2e.ts` itself is untouched (its gate is main's, not weakened).
- **Casualty 2 — the socio-economic test red on phone** (after casualty 1, 119 passed / 1 failed / 10 skipped): `map-ui.e2e.ts:78` opened the legend by main's older "Map key" toggle label; the round's `ScopeCard.tsx` (CONTRACTS-DETAIL §9, the layer control) names the toggle "Map layers" (`layers.title`). Desktop passed only because the legend defaults open above 768 px — on the 390×844 phone project the stale locator timed out (45 s). **Fix: open the legend through the suite's own idempotent `expandLayerControl` (`tests/e2e/detail.ts`, already used by the round's detail gates)** — the test's assertions (stars row, switch off by default, the bands, the fill layer) are unchanged. The product is the merge's intended reconciliation (main's `SeifaLegendGroup` renders inside the round's legend); only the locator was stale.
- The two REQUESTs from the finalization audit are closed by the continuation sessions (checked, not assumed): the fixture sprite refresh landed in `768bf51e` ("the published brand-logo set"), and MD-8 (the CBD label overlaps) was ruled and measured green in the Session-4 addendum (PR #98).

### 5. Commands run and results

| Command | Result |
|---|---|
| GitHub API PR checks (PR #81, #61, #87) | #81 merged 2026-12-30T01:15:16Z · #87 merged 01:15:23Z · #61 open, head `77aeed44`, Playwright Chromium/Firefox/WebKit all **failure**, quality **success** |
| `npx tsc --noEmit -p <e2e-only tsconfig>` (diagnosis) | exactly one missing-export error: `measure.e2e.ts(12,10): TS2305 ... 'findRenderedPixel'` (and none after the fix) |
| `npx playwright test --project=chromium-desktop --project=chromium-phone --grep-invert "main content"` (before the locator fix) | **119 passed, 1 failed, 10 skipped** (19.9 min) — the import crash gone; the failure: `map-ui.e2e.ts:45` socio-economic on chromium-phone (45.9 s timeout waiting for the "Map key" button) |
| `npx playwright test tests/e2e/map-ui.e2e.ts -g "socio-economic" --project=chromium-desktop --project=chromium-phone` (after the locator fix) | **2 passed** (9.2 s / 10.1 s) |
| `npm run lint` | exit 0 — 269 files, 0 errors, 0 warnings |
| `npm test` | exit 0 — 1194 passed, 2 skipped |
| `npm run build` | exit 0 — built in 4.13 s |
| `node scripts/ci/lane-check.mjs` (vs the integration base) | exit 0 — all changed paths in E's lane |
| full e2e rerun after both fixes | **120 passed, 0 failed, 10 skipped** (18.9 min, exit 0) — both Chromium projects |

### 6. Tests, screenshots and evidence

`/tmp/e2e-run.log` + `/tmp/e2e-run2.log` (this sandbox, not committed — the numbers are in §5); the PR carries the same commands and will run the six-project matrix in CI.

### 7. Sources, retrieval dates, limitations

No geographic claims. PR/merge states read from the GitHub API 2026-12-30 UTC. Limitations: Firefox and WebKit are **not** run in this sandbox (CI covers them — the same import crash was engine-independent, and both fixes are loader-level, but the CI matrix is the authority); the 10 skips are the suite's own `test.skip` cases (fixture/hook-dependent), consistent with the round's 92/10/0-class baseline on the pre-round-5a tree.

### 8. Commits and PR

`agent/e-qa` (fast-forward from the merged `94041791`): `4fc6730f` (the two fixes) + `9dd8b19e` (this record), pushed to origin. **The PR could not be opened from this sandbox**: both available fine-grained tokens answer `POST /pulls` with 404 (GitHub's response for a missing pull-requests write permission — the same blocker the finalization audit recorded for the Session-3 token). The orchestrator opens it (one click: `https://github.com/assadigit/Urbanica/compare/integration/map-detail...agent/e-qa`) or re-sends a token with pull-requests write; the PR body is prepared in this session's report.

### 9. REQUESTs and proposed shared-doc text

- **REQUEST (orchestrator, tsconfig):** include `tests/e2e` in type checking (or add a `tsc -p tests/e2e` step) — this crash class (a missing cross-file export in a `*.e2e.ts`) is invisible to lint/vitest/build and red only in the Playwright jobs, 10+ minutes into CI. A one-line `tsconfig.e2e.json` + a CI step would have caught both casualties at the quality job. Proposed: extend the quality job with `npx tsc --noEmit -p tsconfig.e2e.json` where that config extends the base and includes `tests/e2e/**/*.ts` (strict-null complaints need `skipLibCheck`-style loosening or the existing files' `as` casts — E can prepare the config in a follow-up if ruled).

### 10. Risks and follow-up

- The release tree `77aeed44` never ran a green Playwright suite locally before this session — the sign-off commit's "§7 gate table green" covered the unit/data gates only. The e2e crash means **no e2e ran anywhere on that tree**; this session's 120/0/10 is the first complete e2e verdict on the release candidate.
- PR #61 stays red until this fix merges into `integration/map-detail`; Round 4 PRs (#101–#105) are already queued behind it.
- The live site (`urbanica.workers.dev`) still serves pre-round main; the round's live-site spot-check is owed only after #61 merges.

### 11. Exact next step once this PR merges

1. The orchestrator merges this PR into `integration/map-detail` → CI's six-project matrix runs on PR #61's branch; expect 120/10/0-class Chromium numbers locally confirmed here and the same in CI.
2. The orchestrator merges **PR #61** into main (its conflicts were already resolved; the branch is mergeable).
3. Then E's briefed post-merge verification, on main: `git fetch origin`, verify `9e97b2cb` and PR #81's commits are ancestors of main; `npm run lint && npm test && npm run build`; `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone --grep-invert "main content"` (expect the 120/10/0 class — the tree now also carries main's round-5a tests); the budget gate solo ×3 (the CI main-push run is the authority); the live-site spot-check (zoom hierarchy, the six places, the overlays) against `docs/qa/manifest.json`; update `docs/QA-REPORT.md` and this file with the in-main numbers; `AGENT E is finished` only when the round is verified in main.

---

## Round 3 — Session 4 addendum (2026-12-30): the orchestrator's MD-8 ruling, the ink-not-bounding-boxes refinement, the 48-screen re-measurement

### 1. Status

**AGENT E — DONE (Session 4 addendum; the round's closing QA).** The orchestrator ruled on Session-4 finding #1 (the Labels gate's two CBD named overlaps), the instrument was refined to the ruling, the 48 screens were re-measured on the release-candidate tree (`origin/integration/map-detail` `2b8d26e9` + the refinement), and **MD-8 is GREEN: 0 named overlaps and 0 street-name overlaps on every screen** — both Session-4 findings were bounding-box grazes of merged clusters with no ink pixel inside the DOM label's rectangle. No threshold tuned, no gate weakened; the two CBD screens' pixel-level verdicts are recorded below and in `docs/QA-REPORT.md`'s addendum. **PR #98** (agent/e-qa → integration/map-detail, https://github.com/assadigit/Urbanica/pull/98) carries it.

### 2. Base / branch / worktree

`agent/e-qa` = `origin/integration/map-detail` `2b8d26e9` (the round's release merge: main's search-everything, PR #86's map-UI fixes, the search index rebuilt against the round's tile set) + this session's commits. This sandbox: the workspace-root checkout (no worktree — disk near the limit).

### 3. Files created / modified

`scripts/e2e/label-overlap.mjs` (the ruling implemented: pixels kept per component, `inkPixelsInRect`, the extended `--self-test`, the pixel-translating `--demo`), `docs/qa/label-overlap.json` (re-measured), `docs/QA-REPORT.md` (Session 4 addendum), `docs/SPEC-COMPLIANCE.md` (the MD-8 row + the tally), `docs/progress/E-QA.md` (this record).

### 4. Summary and decisions

- **The ruling, verbatim in the instrument's header**: "An overlap is actual native-label ink pixels entering an HTML overlay label's rectangle (the DOM rect including its padding). A merged ink cluster's bounding box grazing a DOM label's edge — with no ink pixel inside the rectangle — is not an overlap: the instrument measures ink, not bounding boxes, because merged clusters (the CBD z16 detail band stacks labels until their ink connects) span several labels and their bounding box sweeps far wider than any single label. The classification stays at the overlap site. If real ink pixels still enter a DOM label's rectangle after the refinement, that is a real defect and stays red — the spec's Labels gate has no tolerance."
- **The refinement**: the flood fill keeps every component's pixel coordinates (CSS-px centres); a pair flags only when an ink-pixel CENTRE falls inside the DOM rectangle ([x1,x2) × [y1,y2) — a centre-outside pixel grazes at most a half-pixel AA fringe on the very edge, the graze the ruling excludes); the AABB is demoted to the candidate filter; the reported intersection is the entering pixels' bounding box with their count; the classification site is their centroid. `--self-test` 1 now asserts exactly the ruling's semantics (bbox overlap + no pixels inside → no flag; a single pixel inside → flag); `--demo` translates the real component's box AND pixels onto a real label and demands real pixels inside plus a named classification at the site.
- **The honest verdict came from the measurement, not the hope**: had any real ink pixel entered a DOM rect anywhere, the gate would have stayed red with the pixel evidence — nothing was tuned.

### 5. Commands run and results

| Command | Result |
|---|---|
| `node scripts/e2e/label-overlap.mjs --self-test` | OK ×3 — (1) the ruling's overlap: a bbox graze with no ink pixel inside does not flag, a single pixel inside flags, a disjoint component does not; (2) the thresholds (named fails at 1; street passes at 2, fails at 3); (3) the anchor attribution (20 px from Southern Cross → its label; far → street-name; below z15 → line-ink) |
| `npm run build` | exit 0 |
| `node scripts/e2e/serve.mjs --port 4184` (no `--fixture`) | serving dist at 4184 — the REAL published set (a z15 tile verified 200, 12,301 B) |
| `node scripts/e2e/label-overlap.mjs --demo --base http://127.0.0.1:4184` | **exit 1 (the named-overlap failure)** — a real `native:department_store` component translated onto `.suburb-label "Melbourne"` at [601,401]: **135 real ink pixels enter the label's rectangle** (intersection [605,411] → [618,426]) → namedLabelOverlaps = 1, status FAIL |
| `node scripts/e2e/label-overlap.mjs --base http://127.0.0.1:4184` (48 screens, ~18 min) | **`label-overlap: pass` → docs/qa/label-overlap.json, exit 0** — **48 screens, 153 native ink boxes, named overlaps 0 on every screen, street-name overlaps 0 on every screen**; the only recorded overlaps are two line-ink entries below zoom 15 (excluded from both thresholds, as in Session 4): st-kilda z14 desktop 54 px into "St Kilda West", footscray z14 phone 21 px into "Footscray" |
| The two previously-flagged CBD screens | **cbd z16 1280×800: 1 DOM label, 42 ink boxes, 0 named, 0 street** — the department_store cluster's box [546,425]→[754,508] still grazes "Melbourne" [581.7,410.7]→[641.1,427.1] in a 59×2 AABB box but **0 ink pixels inside** (its pixels at those rows sit at x 745.5–753.5, the rect ends at 641). **cbd z12.5 390×844: 19 DOM labels, 6 ink boxes, 0 named, 0 street** — the station cluster's box [0,327]→[128,464] grazes "Docklands" [44.8,461.5]→[103.6,477.9] in a 59×2 box but **0 ink pixels inside** (pixels at x 125.25–127.75, the rect ends at 103.6) |
| `npm run lint` | exit 0 — 245 files, 0 errors, 1 warning (B's `src/layers/shopping/index.ts:98` noUnusedVariables — B's lane, pre-existing since the second main integration; the two `tests/e2e/helpers.ts` unused-import warnings the release merge's import-block fix left behind were removed this session — my lane) |
| `npm test` | exit 0 — **69 files, 970 passed, 2 skipped** |
| `npm run build` (final verification) | exit 0 (tsc clean, `✓ built in 4.09s`) |
| `app.e2e.ts` (chromium-desktop, sanity after the helpers import cleanup) | **5/5 green** (43.9 s) |
| `GITHUB_BASE_REF=integration/map-detail node scripts/ci/lane-check.mjs` | OK — only E's paths touched |
| CI on the PR push (`b39dafe0`, run 52670394995) | **success** — lint, test, build, lane check |
| E2E on the PR push (`b39dafe0`, run 52670395010) | **success** — Chromium, Firefox and WebKit at desktop and phone sizes all green; the budget job skipped on a PR run (CI measures the authority number on the main push by the workflow's own rule) |

Note: Session 4 measured 175 ink boxes, this run 153 — the only per-screen deltas are two z15 desktop screens that raced the lazily loaded label placement inside the fixed 600 ms settle (cbd z15: 16 this run vs 37 then; footscray z15: 1 vs 2), both with 0 DOM labels in every run so no overlap is measurable either way; every screen holding DOM labels measured the identical ink-box count, and the DOM-label counts are identical on all 48 screens.

### 6. Evidence

`docs/qa/label-overlap.json` (the re-measured 48 screens, `status: "pass"`, every overlap record carrying `inkPixelsInRect`), `docs/QA-REPORT.md` "Map-detail round — Session 4 addendum (the release merge)" (the ruling quoted, the refinement, the numbers, the two CBD verdicts, the MD-8 conclusion), `docs/SPEC-COMPLIANCE.md` (MD-8 → pass; the tally 144 pass · 18 partial · 0 fail · 8 blocked over 170).

### 7–11. Limitations, REQUESTs, risks, next step

- **Limitations:** unchanged from Session 4 — the instrument under-counts where names do not anti-alias into one run (Box Hill z15; recorded in the header); the z15 settle race (above) can vary the ink-box counts on screens with no DOM labels (never the overlap verdicts); WebKit/Firefox remain CI-only.
- **REQUESTs:** none this session. (Session-4's lane-B REQUEST on the two CBD overlaps is CLOSED by the ruling and this re-measurement; the fixture-sprite refresh REQUEST to the orchestrator stands.)
- **Risks:** the pixel-centre convention is the instrument's reading of "pixels entering" (the ruling's own evidence had 90+ px of clearance, far from the half-pixel convention boundary); any future font or placement change should re-run the measurement.
- **Next step (the round's close, unchanged):** the orchestrator merges PR #98 into `integration/map-detail`; PR #61 carries the round to main — **when it merges, verify the round is actually in main** (the opening-view/budget gates on the main push, the detail gates on the merged tree, the manifest refreshed if anything the captures show changed). That verification remains the one item this lane still owes.

## Round 3 — Session 4 (2026-12-30): the release-candidate capture round — the PR, the logo sprite, the thresholds, the coast demonstration

### 1. Status

**AGENT E — DONE (session 4; the release-capture round).** PR #81 (agent/e-qa → integration/map-detail) is OPEN — this session's first act, with the orchestrator's re-sent token (the prompt's copy was one character short of GitHub's 93-char fine-grained format and answered 401). The second main integration `787caa2a` is merged and re-verified: the 13 detail gates green on BOTH the committed stub fixture and a real-sprite override (the `shoppingLogo` classifier calibration after Agent A's `ca2742b2` sprite rebuild — before/after readings recorded); the 60-frame release-candidate recapture filed with the overlay control open (spec §7.9) on the real published set, all frames under the 400 KB capture budget (twelve palette-quantized with the raw counts in the manifest); the label-overlap thresholds measured by an instrument that went through three recorded calibrations — the verdict: **street-name overlaps 0 on all 48 screens, 2 named overlaps (both marginal 2-px grazes at the CBD; the gate's threshold is red and filed to lane B unweakened)**; the coast gate STRENGTHENED after its failure demonstration (a doctored coastal tile trips it at detailInk 847 — and the grey-casing variant that the old road-only check passed now fails at 281); SPEC-COMPLIANCE re-scored for the round (13 new §7 rows: 11 pass, 2 partial; the tally 143/19/0/8 over 170); lint 0 errors, vitest 922 passed, build green, Chromium both projects 92/10/0 (CI green on the same suite plus Firefox and WebKit), the budget 5647/5783/5731 ms passed in solo runs (one failure between them — the noise floor; CI's main-push run is the authority). The main-watch stands: PR #61 (integration/map-detail → main) is OPEN — the round is not in main yet (main carries the pre-v1.3 attempt via PR #66); when it merges, the round must be verified IN main.

### 2. Base / branch / worktree

`agent/e-qa` = Session-3 tip `9e97b2cb` + `origin/integration/map-detail` `787caa2a` (Agent A's brand-logo sprite `ca2742b2`, the orchestrator's second main integration `9b9b1d00`, the helpers restored `7d7d2a3f`, the e2e state verified `787caa2a`) merged (one conflict, `docs/QA-REPORT.md` — my file, resolved as the union with a provenance note for the pre-v1.3 sections) + this session's commits. This sandbox: a fresh clone at the workspace root; `npm ci` from the unchanged lockfile.

### 3. Files created / modified

`scripts/e2e/lib/camera.mjs` (new — the drag-centre camera, node-side twin of the gate-canonical `tests/e2e/detail.ts`), `scripts/e2e/detail-captures.mjs` (the drag-centre camera, the overlay control open, the real published set, the phone's bottom-sheet path, the palette-quantization budget), `scripts/e2e/label-overlap.mjs` (three calibrations + the zoom-aware overlap-site attribution + the `--demo` failure demonstration + the extended `--self-test`), `scripts/e2e/lib/dom.mjs` (the `shoppingLogo` class — the earlier commit `68461647`), `tests/e2e/detail.e2e.ts` (the coast gate strengthened: every detail-geometry class, not only the white roads), `docs/QA-REPORT.md` (Session 4 section), `docs/SPEC-COMPLIANCE.md` (the round-3 map-detail addendum + §7 + the tally), `docs/qa/**` (60 captures + manifest + label-overlap.json), `docs/progress/E-QA.md`.

### 4. Summary and decisions

- **The PR question resolved by the orchestrator's answer**: the prompt's token was truncated by its final character (92 of 93); the orchestrator re-sent it and PR #81 was opened by this session. The PR body carries the session's final numbers.
- **The shopping-pin re-verification was a classifier calibration, not a gate change**: the Costco patch's ink under the real sprite reads `roadWhite:116 + shoppingLogo:44` after the calibration (before: roadWhite + other only — inkOf 0, the pass riding the weak white branch); the committed stub fixture reads `shoppingLogo:110` (was parkGreen). Gate meanings untouched; the nine logo windows' exclusion margins against every §7 colour the gates sample are in the code comments. The fixture still carries the stub sprite — a REQUEST to the orchestrator (two binary copies + a one-file lane-check exception).
- **The capture set is the real release candidate**: the server runs without `--fixture`, so Box Hill, Frankston and the coast carry their REAL tiles (the 24-tile fixture covers only the CBD and Footscray); the control opens through its public button, and on the phone through the bottom sheet's own toggle first — the phone's control lives inside the collapsed sheet, which no gate had opened before.
- **The label-overlap instrument is calibrated against reality, with its limits recorded**: (1) the road-name greys #7a7a78/#8b8b89 are text ink (< 150 per channel — the original < 120 never saw a road name; every street-name reading before was a false zero); (2) sizes are measured along each component's principal axis (names follow the street bearing — a 45° name has a 45–65 px bounding-box height that the AABB filter dropped; St Kilda z16 went from 0 to 41 street names); (3) the tram track's brown #8f7a63 is excluded by its own colour window (a 130-px segment at 31° read as a label). The overlap records classify at the OVERLAP SITE with the §2 label zooms (below zoom 15, unattributable ink is line ink and excluded); the settle is `networkidle` + 600 ms (every page is its own context — the first screens raced the tile loads before). Known limit, in the header: names whose glyphs do not anti-alias into one run (Box Hill z15) fall under the 14-px along floor — per-glyph boxes would count one word as several overlaps, and the engine's own label boxes would be exact but the contract does not expose the map instance.
- **The coast demonstration strengthened the gate**: the committed screen requests only tiles absent from the fixture (the missing-tile → SPA-fallback → empty path; the zero-byte 15/29580/20120 is the published bay shape, asserted by the fixture-serving gate); a doctored coastal slot carrying the CBD grid trips the gate at detailInk 847, and the Footscray-tile variant exposed a real gap — grey casings over the bay escaped the road-only check — so the gate now counts every detail-geometry class. Three states verified: committed GREEN (waterBlue 3600/3600), CBD-doctored RED (847), Footscray-doctored RED (281).

### 5. Commands run and results

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 235 files, 0 errors, 1 warning (`src/layers/shopping/index.ts:98` noUnusedVariables — B's lane, arrived with the second main integration; the Session-3 ui.css:888 warning is gone) |
| `npx tsc --noEmit` | clean |
| `npm test` | exit 0 — **66 files, 922 passed, 2 skipped** (matches the integration record exactly) |
| `npm run build` | exit 0 |
| `detail.e2e.ts` (chromium-desktop, committed fixture) | **13/13 green** |
| `detail.e2e.ts` (chromium-desktop, real-sprite override) | **13/13 green** |
| coast gate: committed / CBD-doctored / Footscray-doctored | GREEN / RED 847 ≥ 5 / RED 281 ≥ 5 |
| `label-overlap.mjs --self-test` | OK (mechanism, thresholds, zoom-aware attribution) |
| `label-overlap.mjs --demo` | the real native:department_store box translated onto the real .suburb-label "Melbourne" → flagged, exit 1 |
| `label-overlap.mjs` (48 screens, the real set) | **fail by the threshold** — street 0 everywhere; **2 named overlaps** (CBD z16 desktop, CBD z12.5 phone; both 2-px grazes; exit 1) → docs/qa/label-overlap.json |
| `detail-captures.mjs` | **60 frames, 8.9 MB**, 12 palette-quantized, 0 over the 400 KB budget |
| Chromium both projects (`--grep-invert "main content"`) | **92 passed, 10 skipped, 0 failed** (11.8 min) |
| budget, 4 solo runs (chromium-phone) | **5647 / 5783 / 5731 ms passed**, one failure between them (the noise floor; Session 3: 5974/6067/6666 on the pre-integration tree) |
| CI on this push (`68461647`) | CI success; E2E success — Chromium 92 passed (6.0 min), Firefox and WebKit green (runs 52624770156/46) |

### 6. Evidence

`docs/qa/manifest.json` (60 frames at the harness commit, twelve `quantizedFrom` entries), `docs/qa/label-overlap.json` (48 screens, every rect and intersection), `docs/QA-REPORT.md` "Map-detail round — Session 4" (the full evidence tables), `docs/SPEC-COMPLIANCE.md` (the map-detail addendum + §7 rows + the tally 143/19/0/8 over 170).

### 7–11. Limitations, REQUESTs, risks, next step

- **REQUEST (orchestrator):** refresh `tests/fixtures/detail-tiles/sprites/` from `public/sprites/` (two binary copies — the committed e2e measures the Session-0 stub icons, not the shipped logos) with a one-file lane-check exception (the `tests/fixtures/` deny list), like the registry-cap ruling.
- **REQUEST (lane B):** the two CBD named overlaps (the Labels gate's threshold): a `native:department_store` ink box entering `.suburb-label "Melbourne"` at the drag-centred 1280×800 z16 view (intersection 59×2 px) and a `native:station` entering `.suburb-label "Docklands"` at the 390×844 z12.5 view (59×2 px) — both real and marginal; the native-symbol placement does not know the DOM overlay labels' rectangles. The ruling wanted: feed the DOM registry into the native label passes, or rule the 2-px AA-edge graze within tolerance and record the tolerance in the contract.
- **Limitations:** the label-overlap instrument under-counts where names do not anti-alias into one run (Box Hill z15 measured; the header records it) — the thresholds are fully bound at the CBD, Footscray and St Kilda screens; the budget sits at the sandbox noise floor with CI's main-push run the authority; the DOM suburb labels show 0–1 names at the measured z15/16 centred views (the anchor-on-screen and size-bar rules — the amendment's letter holds, its visible intent is thin at those exact views; noted in SPEC-COMPLIANCE MD-11).
- **Risks:** the fixture-sprite refresh changes the committed gates' expected pixel classes (the calibration already anticipates it — the shoppingLogo windows cover both sprites); the label-overlap instrument's merged-blob margins depend on the AA rendering — re-verify after any font or placement change.
- **Next step (the round's close):** the orchestrator merges PR #81; PR #61 (integration/map-detail → main) carries the round to main — **when it merges, verify the round is actually in main** (the opening-view/budget gates on the main push, the detail gates on the merged tree, the manifest refreshed if anything the captures show changed); that verification is the one item this lane still owes.



## Round 3 — Session 2 (2026-12-30): hardening, the merged-tree rerun, the opening-budget regression

### 1. Status

**AGENT E — DONE (session 2; Session 3 = the post-B rerun).** The registry-cap REQUEST is applied per the orchestrator's ruling; the fail-closed flake is root-caused (beforeAll ran on vitest's default 10 s hook timeout at a measured 9.4 s) and hardened (5.0 s, explicit 300 s hooks, the probe git repo no longer commits the 12,570-file data set); the budget rows are verified against A's real published set and the deploy config is untouched by the round; **the opening-view budget REGRESSES on the release candidate (11214 ms gate / 7700 ms probe vs 5619 ms on the Session-1 tree, back-to-back, same machine and profile) — defect to lane B**, same eager-loadDetail root as the red `:100` gate; the detail gates on the integrated tip run **6 passed / 7 red-with-owner (B)** with fresh pixel-class evidence, after fixing a harness gap of mine (C's layer control defaults collapsed at 1280×800 — `expandLayerControl()` now opens it, no weakening: all seven rows are still required); Agent A's PR #73 streets-retirement REQUEST is implemented with both states asserted and all three demonstrations run. B's Session-2 fix had not landed when items 1–3 completed, so per item 6 this session records the red-with-owner state; the recapture, label-overlap thresholds, coast demonstration, budget re-measure and the compliance re-score are Session 3.

### 2. Base / branch / worktree

`07e499b2` (integration tip: A #70 → B #68 → C #69 → E #72, main `7d3e56b` integrated, fixture rebuilt with real PTV colours) merged into `agent/e-qa` (no conflicts), plus this session's commits. Worktree `worktrees/e-qa`.

### 3. Files created / modified

`src/design/icons/registry.test.tsx` (cap 16→20 + justification), `tests/fail-closed.test.ts` (hook timeouts, .gitignore in the probe repo, biome-canonical format), `tests/data.test.ts` (streets both-states describe), `tests/e2e/detail.ts` (`expandLayerControl`), `tests/e2e/detail.e2e.ts` (disclosure expansion at :302/:359 incl. post-reload; re-owned describe titles and header), `tests/e2e/app.e2e.ts` (stale comment), `docs/QA-REPORT.md` (§ "Map-detail round — Session 2"), `docs/progress/E-QA.md`.

### 4. Summary and decisions

- **The registry ruling applied as "make the minimal change yourself"** — C's proposed diff never arrived in C's progress file on the integration branch (C's Session-1 REQUESTs are C-1..C-3, none about the cap; the orchestrator's message said C's Session 2 instead trims the registry, which my cap-20 accommodates as headroom).
- **The fail-closed fix targets the real cause, not the symptom**: the 120 s Session-1 timeout was on afterAll only. beforeAll now has its own 300 s, and the dominant cost (git hashing the data set) is gone because the builder reads only `rev-parse HEAD` + `status -- scripts/data config`.
- **The budget regression is measured, not assumed**: identical probe, identical throttle, back-to-back trees — 5619 ms (Session-1 tree) vs 7700 ms (tip). The resource-timing chain names the deltas (MapCanvas import +464 ms, source fetches +550 ms, worker +1600 ms, the eager /data/detail.json). The gate number (11214 ms) and the probe number (7700 ms) are both recorded; the spread is the same CPU-contention variance every round sees, but both are over the bar while the baseline is under it.
- **The overlay-control harness gap**: C's control is a disclosure collapsed on the compact panel (≤ 880 px tall windows — 1280×800 included). The gates now open it through its public "Map layers" button. The refinement to the orchestrator's diagnosis: the DOM row-existence failures were my harness; the pixel failures underneath are B's.
- **The streets retirement keeps verification on both trees** (the central-city-context pattern, not a skip): shipped → metadata + tile contract; retired → the whole `public/data/streets/` tree must be gone. The describe-scope `read()` (A's ENOENT-at-collection finding) moved inside the tests.

### 5. Commands run and results (this tree unless named)

- `npx vitest run src/design/icons/registry.test.tsx` → 1 failed (17 > 16) on the merged tip, **3 passed** after the cap.
- `npx vitest run tests/fail-closed.test.ts` → **1 passed, 5.01 s** (Session 1: 9.4 s).
- `npx vitest run tests/assets-budget.test.ts tests/deploy-config.test.ts` → **10 passed** (numbers in QA-REPORT S2.2).
- `npm test` → **895 passed, 2 skipped, 1 failed** — the one failure is C's `src/design/icons/guard.test.ts` (LayerSwatches inline SVG), fixed in C's in-flight Session 2, sequenced before this PR.
- `npm run lint` → 0 errors, 1 pre-existing warning (`src/design/ui.css:888` noDescendingSpecificity, C's lane); `npx tsc --noEmit` → clean; `npm run build` → exit 0 (MapCanvas 1,101,420 B raw vs Session-1 1,094,960).
- `E2E_PORT=4184 npx playwright test tests/e2e/budget.e2e.ts --project=chromium-phone` → **1 failed: 11214 ms > 6000**.
- Opening-view probe (same methodology, back-to-back): tip **7700 ms** / Session-1 tree `06d21cb` **5619 ms**.
- `E2E_SKIP_BUILD=1 E2E_PORT=4184 npx playwright test tests/e2e/detail.e2e.ts --project=chromium-desktop` → **6 passed, 7 failed (4.6 min)** — evidence table in QA-REPORT S2.4; the two overlay gates rerun alone after the disclosure fix fail on B's pixels (`{"dark":1}`).
- `npx vitest run tests/data.test.ts` → **9 passed**; with `public/data/streets` moved away → **9 passed**; with only `metadata.json` removed → **1 failed** ("no half-deleted tree may ship"); restored, 9 passed.

### 6. Evidence

`docs/QA-REPORT.md` § "Map-detail round — Session 2" (budget chain, gate table, CI runs); traces under `test-results/` (not committed); CI run IDs quoted: `52573572214` (agent/e-qa, Playwright step 18.1 min, the 7 red gates), `52574652084` (main run 160, 22 min, success).

### 7–11. Limitations, REQUESTs, next step

- **Limitations:** B's Session-2 fix absent — the 7 red gates, the recapture, the label-overlap thresholds and the coast demonstration are all post-B by design; WebKit/Firefox CI-only; the host's load average (~45) is the shared host's, not this cgroup's (benchmarked: full CPU speed available; the budget numbers are trustworthy).
- **REQUESTs:** none open. (Agent A's PR #73 REQUEST 1 — the streets describe — is implemented in this PR, both-states; the orchestrator's merge order C → E → #73 works with it. For the record: the retired streets block leaves `DATA.streets` in `src/core/contracts.ts` dead — orchestrator's file, drop at leisure.)
- **Risks:** the budget regression may not fully recover with B's lazy-loading fix (the style-mount cost of the detail layers at opening is part of the chain) — if the post-B re-measure is still > 6 s, it is a release-blocking defect with this session's numbers as the baseline.
- **Next step (Session 3):** merge `origin/integration/map-detail` when B's Session-2 PR lands; rerun `tests/e2e/detail.e2e.ts` (the 7 must go green or become defect reports with pixel-class evidence); rerun `scripts/e2e/label-overlap.mjs` against real native labels; recapture the 60 frames with the overlay control open (`scripts/e2e/detail-captures.mjs`); re-measure the budget; retire `tests/e2e/stations.e2e.ts` exactly when B's native station labels replace the DOM ones; finish `docs/SPEC-COMPLIANCE.md` and the round's QA report.

---

## Round 3 — Session 1 (2026-12-30): gates, harness, captures

### 1. Status

**AGENT E — DONE (session 1).** The asset-budget and deploy-config gates are green and failure-demonstrated; the e2e detail gates exist in two families — six green on the contract commit (fixture serving, lazy-loading opening view, camera model, coast, six-place console sweep) and seven expected-red whose failure messages name the contract layers they wait for (today's failing runs ARE their failure demonstrations — the product code is on lanes B/C, not this branch); the label-overlap measurement and 60 visual captures are filed; the Lighthouse-profile opening-view budget is 5736 ms < 6000 ms. Session 2 (the integrated six-place scenarios on the merged tree, label-overlap thresholds against real native labels, release-candidate captures with the overlay control open, the QA report) runs after the Session 3 merges.

### 2. Base / branch / worktree

`b46c6d3` (Session 0 tip: spec v2 pack, CONTRACTS-DETAIL, fixture, store/contract schemas, lane-check) + main `0c76a5c` (PR #63) — on `agent/e-qa`, worktree `worktrees/e-qa`. Commits: `82754e6` (budget + deploy gates, fixture reader, serve.mjs --fixture, playwright config), `b26a9bef` (detail e2e gates, analytic camera, Cloudflare-shaped tile fallback, fail-closed hook timeout), `9be75b0d` (captures + label overlap + deep canvas-only sampling), plus this docs commit.

### 3. Files created / modified

`tests/assets-budget.test.ts` (new), `tests/deploy-config.test.ts` (assets-only row + URBANICA_WRANGLER override), `tests/fail-closed.test.ts` (beforeAll 120 s — Agent A's REQUEST, PR #70), `tests/lib/fixtureTiles.ts` (new: fixture MVT decoder, tile math, isolation picking), `tests/e2e/detail.ts` (new: camera + sampling helpers), `tests/e2e/detail.e2e.ts` (new: 13 gates), `scripts/e2e/serve.mjs` (--fixture mapping; mapped misses answer the SPA HTML like Cloudflare), `scripts/e2e/detail-captures.mjs` (new), `scripts/e2e/label-overlap.mjs` (new), `scripts/e2e/lib/dom.mjs` (sampleDetailPatches classifier, setCanvasOnlyDeep), `playwright.config.ts` (fixture default, E2E_SKIP_BUILD), `docs/qa/**` (60 captures + manifest.json + label-overlap.json), `docs/QA-REPORT.md`, `docs/progress/E-QA.md`.

### 4. Summary and decisions

- **Budgets are measured, never assumed:** each row walks the real tree (a missing directory measures nothing — correct with and without lane A's 12,446 tiles), and the failure demo runs the SAME test against a broken stand-in tree via `URBANICA_PUBLIC` (all 7 rows red with their numbers).
- **Camera through public interfaces only:** `urbanica:fly-to-centre` (CONTRACTS §6) lands MapLibre zoom 12.0000 (measured; `fitProjection`'s "13.0000" is its 256-px-world convention — documented in `tests/e2e/detail.ts`); zoom buttons step exactly ±1; a half wheel notch (deltaY −225, rate 1/450) reaches 12.5; the analytic landing projection is validated ≤ 2 px against the marker fit in the camera test. Sample points (freeway/street/lane, stops, park, pins, train vertex) are derived from the committed fixture at import time — no hand coordinates.
- **Pixel gates sample what the user sees:** canvas-only screenshots with the map overlays AND the app shell hidden (`setCanvasOnlyDeep` — the shell's dark text otherwise reads as canvas ink; caught when the label-overlap run reported 23–25 "ink boxes" pre-merge), classified against the contract §7 colours.
- **The missing-tile e2e path is Cloudflare-shaped:** `serve.mjs --fixture` answers mapped-path misses with 200 text/html (as the live deploy does for `/data/detail.json`) — the shape B's protocol handler must empty; B's unit tests cover both shapes (404 and HTML).

### 5. Commands run and results

- `npx vitest run tests/assets-budget.test.ts tests/deploy-config.test.ts` → **10 passed**; `…URBANICA_PUBLIC=/tmp/budget-broken/public…` → **7 failed** (demo); `…URBANICA_WRANGLER=/tmp/wrangler-broken.jsonc…` → 1 failed (demo); `npx vitest run tests/fail-closed.test.ts` → **1 passed**.
- `npm run lint` (biome, tests+scripts) → **0 errors**; `npx tsc --noEmit` → clean; `npm run build` → ok (vite, 827 ms).
- `npx playwright test tests/e2e/detail.e2e.ts --project=chromium-desktop` → **6 passed, 7 failed (all expected-red, each naming its contract layer)** — see §6 for the messages.
- `npx playwright test tests/e2e/budget.e2e.ts --project=chromium-phone` → **1 passed, main content 5736 ms** (budget 6000 ms).
- `node scripts/e2e/label-overlap.mjs --self-test` → OK; `node scripts/e2e/label-overlap.mjs` → **pass** (0/0 overlaps, 0–2 ink boxes — no native labels yet).
- `node scripts/e2e/detail-captures.mjs` → **60 captures, 8.5 MB** + manifest.

### 6. Evidence

`docs/qa/manifest.json` (60 frames, commit `b26a9bef`), `docs/qa/label-overlap.json`, `docs/QA-REPORT.md` "Map-detail round — Session 1", test-results traces under `test-results/` (not committed). Expected-red failure messages (verbatim samples): `the Metro line "Alamein Line" draws at zoom 12 at [144.9746,-37.8166] — transit-train-line (CONTRACTS-DETAIL §4/§5…); classes: {"land":94,"roadGrey":5,"waterBlue":1}`; `freeway road pixels (0) must clearly exceed street (0) at zoom 15 — detail-highway vs detail-minor…`; `the "Streets & roads" overlay row exists as a real labelled checkbox (group streets, CONTRACTS-DETAIL §9)`.

### 7–11. Limitations, REQUESTs, next step

- **Known limitations:** WebKit/Firefox are CI-only on this host (WebKit lacks system libraries; Firefox never paints the WebGL canvas — as every previous round). The phone cannot fit the marker projection after a fly-to, so the pixel gates run desktop-only; phone coverage = captures + DOM-level overlay gates. The captures show the base map (the round's "before" record) — the release-candidate recapture (with lane C's overlay control open) is Session 3/4 work. The label-overlap thresholds bind once lane B's native labels exist; its detector is self-tested today.
- **REQUESTs:** none open (Agent A's fail-closed timeout REQUEST is applied; B's identifier note is consumed as the gate layer names already match `OVERLAY_LAYERS`/source ids).
- **Risks:** the analytic camera model assumes MapLibre button-zooms pivot on the canvas centre (validated only against the landing fit; if a merged change adds map padding the camera test will say so); pixel-classification thresholds will need one calibration pass against B's real colours in Session 3.
- **Next step (Session 2):** merge `origin/integration/map-detail` when the Session 3 merge lands A → B → C, rerun `tests/e2e/detail.e2e.ts` (the seven expected-red gates must go green or produce defects for the owning lanes), rerun the label-overlap measurement against real native labels, recapture the 60 frames on the release candidate with the overlay control open, rerun the budget, and finish `docs/QA-REPORT.md` + `docs/SPEC-COMPLIANCE.md` for the round.

---

# Agent E — QA, accessibility & visual regression

Round 1: branch `agent/e-qa` · worktree `worktrees/e-qa` · base: contract commit `geo-map/1.0` on `integration/geographic-integrity`. Round 2: branch `agent/e-qa-fidelity` · worktree `worktrees/e3-qa` · base `main` `ed4de8e` + brief `0c6a432`, PR against `integration/visual-fidelity`.

Report format: `orchestrator/AGENT-RULES.md` §6. This file belongs to this agent only.

---

## Round 3 — Session 3 (2026-12-30): the camera fix, the post-B rerun, the retirement

**AGENT E — DONE (session 3).** The closing record's E items are delivered: the camera model fixed and validated (2 px against the app's own marker placement), the seven Session-2 red gates rerun green on the integrated tip (13/13), `stations.e2e.ts` retired after verifying the DOM labels are gone, the budget re-measured (the sandbox's noise floor; the orchestrator's own number is 5757 ms). The capture/label-overlap/coast items remain for the release-candidate session, recorded below.

### 1–2. Base / branch / worktree

`80dc6cf5` (Session-2 tip) + `origin/integration/map-detail` `c30adba3` merged (B #78, C #74, A #73, the closing record) · branch `agent/e-qa` · this sandbox: a fresh clone at `/tmp/urbanica-e` (`node_modules` from the unchanged lockfile via `npm ci` — this sandbox has no shared symlink; `package.json`/`package-lock.json` verified byte-identical after).

### 3. Files created / modified

`tests/e2e/detail.ts` (the drag-centre camera + `centreOn`, `clusteredRoadSamples`, the view-box sample picks, the corrected zoom-16 boxes), `tests/e2e/detail.e2e.ts` (camera test on the anchor marker, Footscray road gate, z16 taxi sample, sample imports, the green describe titles, the retirement note), `scripts/e2e/lib/dom.mjs` (shoppingOwner/shoppingOther classes, ordered before trainBlue; the ±45 lilac window), `tests/e2e/stations.e2e.ts` (deleted), `docs/QA-REPORT.md` (the Session-3 section), `docs/progress/E-QA.md`.

### 4. Summary and decisions

- **The camera fix is E's own, not B's**: the drag-centre model makes the zoom composition exact with the app as it ships — the closing record's "B then lands the matching `ZoomButtons` anchor" option is closed as unnecessary. The drag is a synthetic MouseEvent sequence with the buttons state (MapLibre's drag handler rejects moves without it; Playwright's CDP drag is ignored by this build — measured both).
- **The classifier calibration is recorded before/after**: owner purple #7a3ea1 previously read `trainBlue` (it satisfies the train test's windows); the class lilac #b58ac9 read `other`; a 1.5-px greengrocer dot measured 2 px at ±30 and 3 px at ±45 — the widened window catches the anti-aliased dot edge. Gate meanings unchanged (the prompt's sanctioned calibration).
- **The sample re-picks are the record's other option**: zoom-15 view = ±1.2 km × ±750 m lat; the old 2-km-radius picks projected off-screen (street 315 px above the top, freeway 393 px below the bottom). The road gate now centres Footscray (`clusteredRoadSamples` — the tightest triple; the CBD view holds no freeway). The zoom-16 boxes were corrected (±0.0069° lng; the old box used the zoom-15 width — the bus-stop sample projected 602 px off-screen left).
- **The taxi sample moved to zoom 16**, its contract threshold (15.6) — the gate's own message had anticipated this ("check lane B's calibration").
- **The stations retirement verified first**: the gate ran red with zero `.station-label` elements; `src/layers/stations/` no longer exists; the native `transit-station-label` is gated by the zoom-12 network-view test.

### 5. Commands run and results

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 233 files, 0 errors, 1 pre-existing warning (`src/design/ui.css:888`, C's lane) |
| `npm test` | exit 0 — **66 files, 918 passed, 2 skipped** (matches the closing record's integrated-tip count) |
| `npm run build` | exit 0 |
| `npx playwright test tests/e2e/detail.e2e.ts --project=chromium-desktop` | **13/13 green** (3.8 min) — the seven Session-2 red gates green on the post-#78 tip |
| budget ×3 solo (chromium-phone) | **5974 / 6067 / 6666 ms** vs 6000 (load 1.2–1.5; the orchestrator's own post-B number: 5757 ms — the sandbox's noise floor, CI is the authority) |
| Full Chromium regression (both projects) | **92 passed, 10 skipped, 0 failed** (13.4 min) — no regression from the camera fix, the classifier calibration, the re-picks or the retirement |
| `tests/e2e/stations.e2e.ts` | red (DOM labels gone) → retired, per the closing record, verified before deletion |

### 6. REQUESTs and findings

- **REQUEST (Agent B, informational — the closing record's ZoomButtons anchor item):** E's camera fix needs no `zoomIn({around})` anchor; the record's "B then lands the matching `ZoomButtons zoomIn({around})` anchor" is closed as unnecessary unless B wants the visible-centre zoom for its own UX reasons.
- **Finding (closed):** the CBD zoom-16 view holds no greengrocer (nearest 1.2 km north) and no freeway in the zoom-15 view (nearest 1.5 km south) — the gates sample Footscray, recorded in the gate comments.

### 7. Risks and follow-ups

The capture round (60 frames with the overlay control open), the label-overlap thresholds against the real native labels, the coast failure demonstration and `docs/SPEC-COMPLIANCE.md`'s re-score remain — they need the release-candidate tree and the capture harness; the next prompt below carries them.

### 8. Next session's prompt

### The next session's ready-to-paste prompt

> You are Agent E (QA) for Round 3 "map detail" of github.com/assadigit/Urbanica — the release-candidate capture round. Read `docs/map-detail-round/map-detail-pack/agents/AGENT-E-QA.md` and `docs/progress/E-QA.md` (your progress file — Session 3 fixed the camera model, reran the detail gates green 13/13 on the integrated tip `c30adba3`, retired `stations.e2e.ts`, and re-measured the budget at the sandbox's noise floor). Work on branch `agent/e-qa`; merge `origin/integration/map-detail` first (the release PR #66 may have moved the base — check the open PRs and follow the orchestrator's sequencing).
>
> 1. Recapture the 60 frames (`node scripts/e2e/detail-captures.mjs`) on the release candidate with the overlay control open; keep `docs/qa/manifest.json` current with the commit.
> 2. Rerun `node scripts/e2e/label-overlap.mjs` against the real native labels; record the thresholds' measurements (no landmark/station/shopping label on an overlay label; street names ≤ 2 per screen) and the failure demonstration.
> 3. The coast failure demonstration (a doctored fixture tile at the coastal slot, or the documented reason the zero-byte tile makes the gate structurally unbreakable).
> 4. Re-score `docs/SPEC-COMPLIANCE.md` for the round's spec rows and finish the round's QA report section.
> 5. Full `npm run lint && npm test && npm run build` + the Chromium projects; report with the AGENT-RULES §6 session report; say "Agent E is finished" if the lane is done.

## Round 2 — Session 3 (2026-12-29): CI cross-browser harness fix

### 1. Status

**AGENT E — DONE (session 3).** The harness waits for a painted canvas and settled cameras before sampling; Chromium both projects pass locally (75 / 3 skipped / 0 failed). WebKit and Firefox cannot be run locally — the CI run of the follow-up PR is their evidence.

### 2. Base / branch / worktree

`agent/e-qa-fidelity` fast-forwarded to `origin/integration/visual-fidelity` `e79e535` (PR #45 merged), plus this fix (`85da777`). Worktree `worktrees/e3-qa`. Follow-up PR https://github.com/assadigit/Urbanica/pull/50.

### 3. Files created / modified

`tests/e2e/helpers.ts` (`waitForPaintedCanvas`, `waitForScenery`, `stableProjection`), `tests/e2e/scenery.e2e.ts`, `tests/e2e/palette.e2e.ts` (paint waits before every pixel sample; stable reads in the reset gate), `tests/e2e/flyto.e2e.ts` (idle wait, 0.5 px drift tolerance), `docs/QA-REPORT.md` (§R2-S3 CI cross-browser), `docs/progress/E-QA.md`.

### 4. Summary and decisions

- PR #48's Playwright matrix: 213 passed, 7 failed, 1 flaky, 7 skipped. Chromium passed everywhere; WebKit's six failures were a blank overview canvas at capture time (software GL paints after the DOM overlays), Firefox phone's reset failure an unsettled camera.
- A blank canvas after 30 s now **fails with the engine's name and the sampled colour** — no silent skip, so a runner where an engine never paints the overview is seen.
- Idle means three identical reads 400–500 ms apart; the no-move fly-to gate tolerates 0.5 px of float drift (documented in the test).

### 5. Commands run and results

`npm run lint` 159 files, 0 errors, 0 warnings · Chromium desktop + phone: **75 passed, 3 skipped, 0 failed** (8.3 min; budget inside the suite 5930 ms, load average 2.61) · WebKit / Firefox: **not run locally**.

### 6. Evidence

`docs/QA-REPORT.md` §R2-S3 (per-engine results on PR #48 and the fix). The CI run of the follow-up PR is the cross-browser evidence.

### 7–11. Limitations, REQUESTs, next step

No REQUEST. Open question for CI: whether WebKit paints the overview within 30 s — if not, the new failure message will say so with the sampled RGB. Next step: the orchestrator re-runs the matrix on the follow-up PR and promotes.

---

## Round 2 — Session 2 (2026-12-29): integrated pass on `integration/visual-fidelity` `98ae54f`

### 1. Status

**AGENT E — DONE (session 2).** Every gate of this lane is green on the integrated tree except the budget gate, which sits at this sandbox's noise floor (1 of 3 standalone runs under 6 s). Firefox and WebKit were not run locally (no Firefox build after the sandbox reset). No open product defect from this lane; two REQUESTs for the orchestrator (budget authority, evidence limit).

### 2. Base / branch / worktree

`main` `ed4de8e` + `0c6a432` + `origin/integration/visual-fidelity` `98ae54f` (B #47, C #44, lane-check join), merged without rebase (`1a9d8c1`) · branch `agent/e-qa-fidelity` · worktree `worktrees/e3-qa`.

### 3. Files created / modified (session 2)

Modified: `tests/e2e/helpers.ts` (Mercator inverse `atan(sinh(y))` — B's REQUEST 4), `tests/e2e/a11y.e2e.ts` (callout contrast against the pill's own background — B's note 5; the reset button in the 44 px gate), `docs/SPEC-COMPLIANCE.md` (re-scored from this run), `docs/QA-REPORT.md` (§R2 session 2), `docs/qa/*` (refreshed on the merged tree), `docs/progress/E-QA.md`. Evidence: `docs/progress/evidence/E-QA/98ae54f-after-overview-{canvas-1280x800,390x844}.png` (replacing two round-1 overview captures that showed the same product state as the `0c6a432-before-*` pair; the folder stays at 10 files).

### 4. Summary and decisions

- The two harness corrections from Agent B's review were applied before the run. With the corrected inverse the lock-marker gate unprojects Mitchell to inside Mitchell Shire, 4.8 km outside the perimeter.
- The R3 finding (phone pill over the Box Hill / Ringwood dots) **does not reproduce** on the merged tree: 32 overlays / 0 overlapping pairs at 390×844.
- The compliance matrix was re-scored row by row from this run; 9 `fail` rows and 20 `partial` rows moved to `pass`; the central-city outline rows stay `blocked`.
- A tally slip in session 1's report is corrected: the base-tree audit was 157 rows — 100 pass / 39 partial / 9 fail / 9 blocked (it said 158 / 40).
- The regional tone's "levels below white" is now quoted as the lowest channel of the median pixel (15 for `#f0f2f5`, the manifest's `belowWhite`); session 1 quoted the blue channel alone (10). The tolerance (≥ 4) is unchanged.

### 5. Commands run and results (verbatim, integrated tree)

`npm run lint` exit 0 — 159 files, 0 errors, 0 warnings · `npm test` exit 0 — 47 files, 466 passed, 1 skipped · `npm run build` exit 0 — `index-D0fMLvNt.js` 400,438 bytes, `MapCanvas-DfdTKUVK.js` 1,094,960 bytes · Chromium both projects (`E2E_PORT=4180`) — **74 passed, 3 skipped, 1 failed** (8.2 min; the failure is the budget gate at 6120 ms inside the parallel suite) · budget ×3 alone — **5757 (pass) / 6263 / 7187 ms** against 6000, load averages 0.61 / 0.86 / 1.04 before the runs · `node scripts/e2e/visual.mjs --port 4180` — 28 captured, 0 unavailable, 0 errors, 31 files, 8.34 MB, one evidence-budget failure (`transition-390x844.png` 416,626 bytes > 409,600) · Firefox / WebKit — not run (no Firefox build cached).

### 6. Tests, screenshots and evidence

`docs/QA-REPORT.md` §R2-S2 (integrated numbers, pixel samples, contrast table, budget runs, controls, open items) · `docs/SPEC-COMPLIANCE.md` (157 rows: 129 pass / 19 partial / 0 fail / 9 blocked) · `docs/qa/manifest.json` (`scenery`: bay `#cfe2f5` 100 % blue, park 49 / 51 / 37 % green, regional `#f0f2f5`, land `#f5f4ec`) · evidence before/after pair `0c6a432-before-*` / `98ae54f-after-*`.

### 7. Sources, retrieval dates, limitations

No new geographic claim. Limitations: Chromium 143.0.7499.4 only; Firefox and WebKit not run locally; the budget gate is not decidable in this sandbox; the Hoddle Grid outline stays blocked (`docs/CONTEXT-SOURCES.md` §4).

### 8. Commits and PR

`1a9d8c1` (merge), the harness-correction commit and this report's commit (see the PR). PR https://github.com/assadigit/Urbanica/pull/45.

### 9. REQUESTs and findings for the orchestrator

1. **Budget gate:** decide on CI's number — this sandbox spans the 6 s bar for the same build (E 5757 / 6263 / 7187 ms; B 5669–6292 ms; previous round on an idle sandbox 5467–5600 ms).
2. **Evidence limit (`orchestrator/AGENT-RULES.md` §4):** `docs/qa/transition-390x844.png` is 416,626 bytes against 409,600 — raise the limit for the 2× phone captures or ask for 1× phone captures. A lossless recompression saves only 1 % (tried), so the file is kept as captured and the harness reports the failure.
3. **Browser gates:** Firefox and WebKit are CI-only this round.
4. Closed from session 1: R1 (sources registered — `scenery.e2e.ts` green), R3 (callout pass order — overlap gate green on the phone), R4 (lock markers and the reset — palette gates green), the lane-check REQUEST (joined in `98ae54f`).

### 10. Risks and follow-up

The park window at the phone overview is 12×16 device px; the residual check (≤ 1 px) will flag a changed marker anchoring or opening fit rather than sample silently. The budget and the browser gates need CI.

### 11. Exact next step

None for this lane once the orchestrator merges PR #45 and rules on the two REQUESTs. If any lane lands further map changes: re-run lint / test / build, Chromium both projects, the budget ×3 and the visual harness, and refresh `docs/QA-REPORT.md` §R2-S2 and the matrix.

---

## Round 2 — Session 1 (2026-12-29): regression gates and the compliance audit on the base tree

### 1. Status

**AGENT E — DONE (session 1).** Gates and audit built and run on the base tree; the scenery and palette gates fail there by design until Agent B's PR merges (numbers in §5). Two product findings for the orchestrator (R1 is the known regression, R3 is new). Session 2 re-runs everything on the integrated tree.

### 2. Base / branch / worktree

`main` `ed4de8e` (geographic-integrity round) + `0c6a432` (round-2 brief) · branch `agent/e-qa-fidelity` · worktree `worktrees/e3-qa`.

### 3. Files created / modified

Created: `tests/e2e/scenery.e2e.ts`, `tests/e2e/palette.e2e.ts`, `docs/SPEC-COMPLIANCE.md`, `docs/qa/overview-canvas-{1024x768,1280x800,390x844}.png`, `docs/progress/evidence/E-QA/0c6a432-before-*.png` (2).
Modified: `scripts/e2e/lib/dom.mjs` (marker anchors, canvas-only capture, in-page PNG sampling and pixel classes, transition durations), `scripts/e2e/visual.mjs` (scenery readings in the manifest, canvas-only overview captures), `tests/e2e/helpers.ts` (`openOverview`, `openSurface`, `fitProjection`, `sampleCanvas`), `tests/e2e/overview.e2e.ts` (overlap gates; shared `openSurface`), `docs/QA-REPORT.md` (round-2 section R2, §9 tolerances), `docs/qa/*` (refreshed on this tree: 28 captures + manifest with scenery readings).

### 4. Summary and decisions

- **Regression gates look at the canvas, not the DOM.** The view's projection is fitted from the visible `.centre-marker[data-centre-id]` boxes (CONTRACTS §5.2 hooks) and the shipped `strategic-centres.geojson` — no import from `src/map/**`, no map instance; residuals ≤ 1 CSS px (measured ≤ 0.0001). The DOM overlays are hidden (visibility only), the page is screenshotted, the PNG is decoded in the page (`<img>` → 2D canvas → `getImageData`), pixels are classified at projected coordinates. Tolerances: `tests/e2e/scenery.e2e.ts` header and `docs/QA-REPORT.md` §9.
- **Sample points are verified against the shipped polygons at test time.** Two corrections to the brief's coordinates: Royal Park ≈ [144.955, −37.781] is in a hole of the shipped polygon (and under the "Melbourne" council label at the desktop overview) → the gate samples the park's deepest interior point [144.95305, −37.78451]; "Mitchell ≈ [144.72, −37.40]" is inside Macedon Ranges Shire → the gate names the shire it finds.
- **Calibration:** the tolerances were set against a scratch copy of `main` with only the two source registrations added (never committed); the readings are quoted as "calibration build" in the QA report, not as product claims.
- **Station dots are not pixel-gated** (paint from zoom 14; no public camera move frames the CBD grid deterministically — measured both recipes). The bay gate fails whenever the shared style update is rejected; `stations.e2e.ts` keeps the label gate.
- **Land "distinct from white"** is gated as a floor (≥ 8 levels below white in some channel); the amendment's value is Agent B's.

### 5. Commands run and results (verbatim, this tree)

`npm run lint` exit 0 — 149 files, 0 errors, 0 warnings · `npm test` exit 0 — 44 files, 403 passed, 1 skipped · `npm run build` exit 0 (`index-CL328e7K.js` 396,532 bytes; `MapCanvas-CBuOGZmz.js` 1,088,814 bytes) · `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone` exit 1 — **63 passed, 3 skipped, 12 failed** (9.1 min): scenery ×4, painted-fill contrast ×2, reset ×2, reduced motion with the new controls ×2 (all expected until B lands), overview overlap on the phone ×1 (**R3**), budget ×1 · budget ×3 alone — **8225 / 9699 / 9561 ms (fail at 6000)** with Agent B's suite on the same 2 CPUs (load 4.8); not comparable with the previous 5467–5600 ms · `node scripts/e2e/visual.mjs --port 4180` — 28 captured, 0 unavailable, 0 errors, 31 files, 5.93 MB · Firefox / WebKit: not run this session.

### 6. Tests, screenshots and evidence

`docs/QA-REPORT.md` §R2 (readings table, gates, findings, tolerances) · `docs/SPEC-COMPLIANCE.md` (157 rows: 100 pass / 39 partial / 9 fail / 9 blocked; the first report said 158 / 40 — a tally slip) · `docs/qa/manifest.json` (`scenery` per overview capture: bay white 1.0, park green 0, regional `#ffffff`) · `docs/progress/evidence/E-QA/0c6a432-before-overview-canvas-1280x800.png` (no bay, no parks, no regional context) and `0c6a432-before-overview-390x844.png` (R3).

### 7. Sources, retrieval dates, limitations

No new geographic claim: sample points were verified by point-in-polygon against the shipped files (water, parks, regional-context, metro-boundary); the regional point's shire is read from `regional-context-lgas.geojson`. Limitations: Chromium 143.0.7499.4 only (the sandbox build); budget not measurable under the current sandbox load; the Hoddle Grid outline stays blocked (`docs/CONTEXT-SOURCES.md` §4).

### 8. Commits and PR

Commits `03a68db` (gates), `a7ca6a2` (docs) and this report's commit. PR https://github.com/assadigit/Urbanica/pull/45 (`agent/e-qa-fidelity` → `integration/visual-fidelity`).

### 9. REQUESTs and findings for the orchestrator

- **REQUEST (lane check):** add `docs/SPEC-COMPLIANCE.md` to Agent E in `orchestrator/OWNERSHIP-MANIFEST.md` (table row next to `docs/QA-REPORT.md`) and to `pack.e` in `scripts/ci/lane-check.mjs` (`"docs/SPEC-COMPLIANCE.md",`). The round-2 brief assigns the file to this lane, but `scripts/ci/lane-check.mjs` (diff against the PR base) still rejects it; this PR carries the file and will fail that check until the two orchestrator-owned files list it.
- **R1 (known):** register the `water` and `parks` sources — Agent B.1. `scenery.e2e.ts` turns green when it lands.
- **R3 (new, product):** on `main` at 390×844 the "Melbourne central city" pill covers the Box Hill and Ringwood marker dots (`overview.e2e.ts › at the overview no council label, callout, centre label or marker dot overlaps another`, phone project). Agent B: the callout should yield to the markers' rectangles (registry order) or pick a slot that leaves the dots visible.
- **R4:** lock markers (`aria-label="Outside current MVP coverage"`) and the "Metropolitan view" button are gated by their literal names; the gates fail with a clear message until they ship.
- **Brief §3.B.8 / E.1 coordinates:** Royal Park and "Mitchell" as above.

### 10. Risks and follow-up

The park window at the phone overview is 12×16 device px — a change to the marker anchoring, the opening fit or the label placement will move the fit and the window, and the residual check (≤ 1 px) will say so. The budget needs an idle sandbox or CI. Re-score `docs/SPEC-COMPLIANCE.md` after B and C merge.

### 11. Exact next step

When the orchestrator confirms B's and C's PRs are on `origin/integration/visual-fidelity`: `git merge origin/integration/visual-fidelity`, then `npm run lint && npm test && npm run build`, `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone` (expect the scenery, palette, lock, reset and overlap gates green), the budget gate ×3 on an idle sandbox, `node scripts/e2e/visual.mjs --port 4180`, then update `docs/QA-REPORT.md` §R2.3 with the integrated numbers and re-score the compliance matrix.

---

## Session 2 (2026-12-29) — integrated pass

### 1. Status

**AGENT E — DONE** (integrated pass). Every gate is green on the tree that includes PR #42; the open items are observations, not failures (§10).

### 2. Base / branch / worktree

`agent/e-qa` = contract `249615f` + `origin/integration/geographic-integrity` @ `20122d5` (A #38/#40, D #36, B #37/#42, C #35/#39) merged as `20ff94e`, plus `24dd5f8` (gate adaptations) and this report's commit. Worktree `worktrees/e-qa`.

### 3. Files created / modified (session 2)

Modified: `tests/geography.test.ts` (A's canonical metadata keys; bbox-derived locality count; missing import), `tests/context-data.test.ts` (optional CBD file with the fallback contract; month-precision `sourceDate`), `tests/e2e/helpers.ts` (`surface`, `expandSheet`, `settleCamera`), `tests/e2e/overview.e2e.ts`, `tests/e2e/a11y.e2e.ts`, `tests/e2e/app.e2e.ts`, `scripts/e2e/lib/dom.mjs` (ignore MapLibre's 0.01 ms reflow transitions), `scripts/e2e/visual.mjs` (visible surface instance; settle logic), `docs/qa/*` (28 final captures + manifest), `docs/QA-REPORT.md`, `docs/progress/evidence/E-QA/24dd5f8-*.png`.

### 4. Summary and decisions

- Orchestrator decision 1 applied: `central-city-context.geojson` is optional; when absent its gates assert the fallback contract (block recorded in `docs/CONTEXT-SOURCES.md`; one `central_city` anchor named as an anchor, inside the Melbourne LGA and the perimeter; the overview callout is a `point` with `official_source`), with no skip.
- Decision 3 applied: `metadata.json` / `qa-report.json` are read with Agent A's shipped key names; every §3.5 item is present under them (no missing key to report).
- Decision 4 resolved: the strategic-centres failure was E's expectation (`sourceDate` required as `YYYY-MM-DD`); §4.2 fixes no format, so `2025-03` is accepted.
- Decision 5: every phone (and desktop) e2e failure on the merged tree was triaged — see `docs/QA-REPORT.md` §4; none is an open product regression (two were fixed by B's PR #42 before the final run).
- Fly-to-centre zoom ≈ 12 (CONTRACTS §6) — the test title follows the contract.

### 5. Commands run and results (verbatim numbers, final tree)

`npm run lint` exit 0 (147 files, 0 errors, 1 warning in B's `src/layers/precincts/Labels.tsx:11`) · `npm test` exit 0 (44 files, 403 passed, 1 skipped — D's own skip, 0 failed) · `npm run build` exit 0 (`index-CL328e7K.js` 396,532 bytes, `MapCanvas-CBuOGZmz.js` 1,088,814 bytes) · Chromium e2e both projects (`E2E_PORT=4180`) exit 0: **55 passed, 0 failed, 3 skipped** (4.3 min) · Firefox both projects (Xvfb `:99`) exit 0: **54 passed, 0 failed, 4 skipped** (3.6 min) · WebKit: installed, cannot launch (4 missing system libraries) · budget gate ×3: **5467 / 5483 / 5600 ms**, all pass · visual harness: **28 captured, 0 unavailable, 0 errors**, 5.31 MB, largest 324,307 bytes · fail-closed gate: passed against A's real builder (`critical gate failed: lga-completeness — missing YARRA RANGES, unexpected MITCHELL`, exit 1, files byte-identical) · lane check OK.

### 6. Tests, screenshots and evidence

`docs/QA-REPORT.md` (integrated numbers, manifest table, triage, a11y findings, observations) · `docs/qa/manifest.json` + 28 PNGs (commit `24dd5f8`) · `docs/progress/evidence/E-QA/` (5 final + 3 baseline captures).

### 7. Sources, retrieval dates, limitations

No geographic claim from pictures: identity checks cite `orchestrator/BASELINE.md` §6 and Agent A's `qa-report.json` (retrieved 2026-12-28 UTC). Limitations: WebKit unverified locally; the CBD outline stays blocked as Agent D documented; the budget headroom is thin (§10).

### 8. Commits and PR

Session 1: `c1e6593`, `39160b3`, `d9bd122`, `a212a37`, `a10e630`, `e278960`, `d2dc97b`. Session 2: `c860914` (merge), `20ff94e` (merge of #42), `24dd5f8` (adaptations), this report's commit. PR https://github.com/assadigit/Urbanica/pull/41.

### 9. REQUESTs and proposed shared-doc text

- **Agent B:** remove the unused `useEffect` import in `src/layers/precincts/Labels.tsx:11` (lint warning).
- **Agents A / B:** the main-content budget's headroom fell to 400–530 ms (5467–5600 ms vs 4334–4979 at baseline). Consider holding `regional-context-lgas.geojson` (137 KB) out of the opening fetch chain.
- **Agent B (calibration note):** 5 locality labels in inner Melbourne at the locality band on 390×844 (25 on desktop; the legacy opening showed 19). No contract floor applies.
- **Orchestrator:** `orchestrator/AGENT-RULES.md` §5 — per-lane ports and kill by PID (session-1 REQUEST, unchanged); note that `xvfb-run` needs `xauth` (absent here) and that Firefox runs on a manual `Xvfb :99` display.

### 10. Risks and follow-up

No open product regression. Observations: budget headroom (§9); phone locality density; WebKit covered by CI only; the point-anchor callout stands until the Hoddle Grid outline can be sourced (D's §4 options).

### 11. Exact next step

None for this pack: once the orchestrator merges PR #41, the release evidence is `docs/QA-REPORT.md` §3 on the tree that includes `20122d5`. If any lane lands further changes, re-run `npm run lint && npm test && npm run build`, the Chromium and Firefox projects on port 4180, the budget gate ×3 and `node scripts/e2e/visual.mjs --port 4180`, and refresh §3.

---

## Session 1 (2026-12-29)

### 1. Status

**AGENT E — DONE** (session 1: harness + contract-driven gates). The integrated pass is session 2 and waits for A, D, B and C to merge.

### 2. Base / branch / worktree

- Contract commit: `249615fc1c3d6f0f4050c6cf4b1f3497277127bd`
- Branch: `agent/e-qa` · worktree: `/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/e-qa`

### 3. Files created / modified

Created: `tests/lib/geo.ts`, `tests/geography.test.ts`, `tests/context-data.test.ts`, `tests/fail-closed.test.ts`, `tests/fixtures/poisoned-lgas.geojson`, `tests/e2e/helpers.ts`, `tests/e2e/overview.e2e.ts`, `tests/e2e/a11y.e2e.ts`, `scripts/e2e/lib/dom.mjs`, `scripts/e2e/visual.mjs`, `docs/qa/manifest.json` + 19 PNGs, `docs/QA-REPORT.md`, `docs/progress/evidence/E-QA/249615f-baseline-{overview-1280x800,overview-390x844,locality-fringe-1280x800}.png`.
Modified: `playwright.config.ts` (E2E_PORT), `tests/e2e/app.e2e.ts` (contract-driven rewrite), `tests/e2e/flyto.e2e.ts`, `tests/e2e/stations.e2e.ts`, `tests/e2e/budget.e2e.ts` (superseded preconditions only — §4 below).

### 4. Summary and decisions

- **Data gates re-derive what they check** from the shipped files and `config/city.json` through a dependency-free helper (`tests/lib/geo.ts`): membership, the §3.2 display-name rule, the perimeter as the union of the 31 LGAs (area, bbox, vertex containment, an independent mapshaper re-dissolve), regional context never reaching inside coverage, locality source identity with the BASELINE §6 Vicnames ids, metadata, qa-report and size budgets. Context gates cover D's three files; precincts stay optional by contract.
- **Fail, never skip**, when a required file is absent — the suite is red on this branch by design and turns green as A and D land.
- **Fail-closed release gate** drives A's named builder (`scripts/data/build-geography.mjs`) in a temp copy against a stub Vicmap Admin server whose LGA layer answers with 30 canonical LGAs + MITCHELL (`tests/fixtures/poisoned-lgas.geojson`, synthetic); it must exit non-zero naming the gate and leave `public/data` byte-identical. Implemented against A's declared interface; the poisoning is to be confirmed on the real builder.
- **Map UX, a11y and visual harness use public interfaces only**: zoom buttons, search box, deep links, the §5.2 hooks and visible text. No canvas clicks, so the gates are engine-safe in design (WebKit/Firefox not run here).
- **Visual harness is opt-in** (`node scripts/e2e/visual.mjs`), records the commit and the observed hooks per shot, and marks a surface the build does not render as `unavailable` instead of faking it.
- Declared tolerances and operational definitions live in `docs/QA-REPORT.md` §7.

### 5. Commands run and results (verbatim numbers)

Baseline, original harness, on `249615f`: `npm run lint` exit 0 (93 files, 4 warnings, 0 errors) · `npm test` exit 0 (28 files, 232 tests) · `npm run build` exit 0 (index 378.68 KB / 116.64 KB gzip, MapCanvas 1,068.94 KB / 284.36 KB gzip) · Chromium e2e exit 0 (18 passed, 2 skipped, 1.5 min) · budget gate 4 runs: 1 failed (> 6 s, number not captured), then 4979 / 4857 / 4334 ms.

After the harness work: `npm run lint` exit 0 (102 files, 0 errors, 0 warnings) · `npm test` exit 1 (31 files: 28 passed, 3 failed; 245 tests passed, 14 failed, 14 blocked by suite-level missing-file errors — all in the three new gate files) · `npm run build` exit 0 (identical hashes) · Chromium e2e (`E2E_PORT=4190`, 13.2 min) exit 1: 11 passed, 44 failed, 3 skipped; the fixed keyboard test then passed on both projects → 13 passing on this branch · `node scripts/e2e/visual.mjs --port 4180`: 19 captured, 9 unavailable (C's surfaces), 0 errors, 4.35 MB, largest 408,267 bytes.

### 6. Tests, screenshots and evidence

`docs/QA-REPORT.md` (baseline, superseded assertions, per-lane wait list, findings, tolerances) · `docs/qa/manifest.json` + PNGs (pre-contract baseline at 1280×800, 1024×768, 390×844; overview, transition, inner and fringe locality, selected, reduced-motion pairs) · `docs/progress/evidence/E-QA/` (3 baseline copies).

### 7. Sources, retrieval dates, limitations

No geographic claims from pictures: the identity checks cite `orchestrator/BASELINE.md` §6 (Vicmap Admin layers 9 and 11, retrieved 2026-12-29 UTC by the orchestrator). Limitations: WebKit/Firefox not run; `metadata.json` / `qa-report.json` key names matched by pattern (contract does not fix them); the fail-closed poisoning is to be confirmed against A's real builder; the budget gate's new definition is red until B merges.

### 8. Commits and PR

`c1e6593` harness port + observers · `39160b3` data gates · `d9bd122` fail-closed gate · `a212a37` map UX / a11y gates + adapted legacy gates · `a10e630` visual harness + baseline captures · this report commit. PR: https://github.com/assadigit/Urbanica/pull/41 (against `integration/geographic-integrity`).

### 9. REQUESTs and proposed shared-doc text

- **REQUEST (orchestrator, `orchestrator/AGENT-RULES.md` §5):** replace "Kill the server when done (`kill %1` or `pkill -f serve.mjs`)" with "Start the server on your lane's own port (`A 4173 · B 4175 · C 4176 · D 4177 · E 4180`) and kill it by PID (`kill %1`); never `pkill -f serve.mjs` — it kills every lane's server." Evidence: lane B's `pkill -f "serve.mjs --port 4174"` killed lane E's Playwright server mid-run. Also note that 4190 is a WHATWG bad port (Node `fetch` refuses it).
- **REQUEST (orchestrator, CONTRACTS §5.1 vs §5.2):** centre layers are "non-interactive" while centre markers carry a "≥ 44 px tap target on phone". Lane E's gate checks the marker box ≥ 44×44 on phone as §5.2 says; please confirm, or state that the target applies only if markers become interactive.
- **REQUEST (Agent A):** pin the `metadata.json` `sources` entry fields and the `qa-report.json` section names so `tests/geography.test.ts` can match exact keys instead of patterns; state in the qa-report how Little River (Greater Geelong) is treated if its locality straddles the perimeter.
- **Observation (Agent B):** `.suburb-label` `#6b7280` is 4.55:1 on land `#f7f8fa`, 4.23:1 on the regional tone, 3.86:1 over water, 3.75:1 over parks — locality labels only meet AA on the active-land tone.

### 10. Risks and follow-up

- The full Chromium run takes ~13 min while red (every contract test waits for its timeout); it drops to ~2 min once B's hooks exist.
- The budget gate is noisy on the shared sandbox (4.3–5.0 s healthy); measure 3 runs on the integrated branch.
- WebKit/Firefox: the new gates avoid canvas input, but this is unverified until the six-project CI run.

### 11. Exact next step once A, D, B and C have merged

1. `git fetch origin && git merge origin/integration/geographic-integrity` (resolve only inside `tests/**`, `scripts/e2e/**`, `playwright.config.ts`, `docs/QA-REPORT.md`, `docs/qa/**`).
2. `npm run lint && npm test && npm run build`; pin A's key names in `tests/geography.test.ts`; confirm the fail-closed poisoning against `scripts/data/build-geography.mjs` and run `npx vitest run tests/fail-closed.test.ts`.
3. `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone`; then `E2E_PORT=4180 npx playwright test tests/e2e/budget.e2e.ts --project=chromium-phone` three times; try `npx playwright install webkit firefox` for the six-project run.
4. `node scripts/e2e/visual.mjs --port 4180`; expect 28 captured / 0 unavailable; check each manifest entry's hooks against CONTRACTS §7; do the UI-UX-LAWS §8 visual checklist; refresh the evidence copies.
5. Rewrite `docs/QA-REPORT.md` §3 with the integrated numbers, file any remaining issue with path / expected vs actual / repro, commit, push, update the PR — `AGENT E — DONE` only when every gate is green or its residual failure is documented and accepted.

---

## Ready-to-paste prompt for Agent E Session 3 (map-detail round)

> You are Agent E (QA) for Round 3 "map detail" of github.com/assadigit/Urbanica, Session 3 — the post-B-fix rerun. Read `docs/map-detail-round/map-detail-pack/agents/AGENT-E-QA.md`, `docs/progress/E-QA.md` (your progress file — Session 2 hardened the fail-closed hook, applied the registry-cap ruling, recorded the opening-budget regression and the 6-passed/7-red-with-owner detail-gate state on tip `07e499b2`, and fixed the collapsed-disclosure harness gap), `orchestrator/CONTRACTS-DETAIL.md` (§4/§9), and `docs/QA-REPORT.md` § "Map-detail round — Session 2" (the baseline numbers you re-measure against).
>
> Work ONLY in `/home/z/projects/draft-51f2fd8d-b21e-4613-8d0d-76bc63615246/Urbanica/worktrees/e-qa` on branch `agent/e-qa`. FIRST `git fetch origin && git merge origin/integration/map-detail` — Agent B's Session-2 PR (the rendering fix + native station labels + the deferred detail load) and Agent C's Session-2 PR (icon fixes) should be in, plus possibly PR #73 (streets retirement — your data.test.ts already handles both states). `node_modules` is a symlink to the shared lockfile-exact install; NEVER npm install. Push with stored credentials; PR via the API against `integration/map-detail` (base may have become `integration/map-detail-release` or `main` if the orchestrator moved the release PR #66 — check the open PRs and follow the orchestrator's sequencing note). Your port: 4184. Playwright Chromium works; WebKit/Firefox are CI-only.
>
> 1. **Rerun `tests/e2e/detail.e2e.ts`** (`E2E_SKIP_BUILD=1 E2E_PORT=4184 npx playwright test tests/e2e/detail.e2e.ts --project=chromium-desktop` after a build): the 7 red gates (:100 eager detail.json; :175/:202/:240/:278 zero detail pixels at zoom 15; :302/:359 overlay/bus after the disclosure expansion) MUST go green or become defect reports for lane B/C with the pixel-class evidence — do NOT weaken any gate. If pixel classification needs one calibration pass against B's real §7 colours (Session-1 risk note), calibrate the CLASSIFIER thresholds, never the gate's contract meaning, and record before/after readings.
> 2. **Re-measure the opening budget** (`tests/e2e/budget.e2e.ts --project=chromium-phone`): Session 2 measured 11214 ms (gate) / 7700 ms (probe) vs 5619 ms on the pre-B tree — B's deferred detail load should recover it; if it is still > 6000 ms it is a release-blocking defect report with that baseline.
> 3. **Label overlap**: `node scripts/e2e/label-overlap.mjs` against B's real native labels (needs a server: `node scripts/e2e/serve.mjs --port 4184 --fixture tests/fixtures/detail-tiles` in a background task). Thresholds: no landmark/station/shopping label on an overlay label; street names ≤ 2 per screen. Also produce the pending failure demonstration for the threshold (a synthetic overlapping native label must fail the report — the detector self-test covers the mechanism; show one real overlapping screen failing if B's labels produce one, else extend the self-test).
> 4. **Recapture the 60 frames** on the release candidate with the overlay control open (`node scripts/e2e/detail-captures.mjs`): Session 1's set is the "before" record; the fixture now has real PTV colours (Metro/V-Line 17/13, 9 colours). Keep `docs/qa/manifest.json` updated with the commit.
> 5. **Coast demonstration**: the pending deliberate-failure demo for the coast gate (detail geometry over the bay) is possible once B's layers render — e.g. serve a doctored fixture tile at the coastal slot and show the gate fails, or document why the zero-byte tile makes it structurally unbreakable.
> 6. **Retire `tests/e2e/stations.e2e.ts` exactly when B's native station labels replace the DOM ones** (B's Session 2 does this — verify in the merged tree first: if `stations.geojson` is still fetched and DOM station labels still render, KEEP the gate and note it for A's follow-up retirement of stations/landmarks data).
> 7. **Finish the round**: `docs/QA-REPORT.md` final section, `docs/SPEC-COMPLIANCE.md` re-score for the round's spec rows, full `npm run lint && npm test && npm run build`, the CI follow-up notes (30-min E2E limit; smoke-subset split proposal if the six-project matrix overruns), the AGENT-RULES §6 session report as your FINAL MESSAGE with the ready-to-paste prompt for a possible Session 4, or "Agent E is finished" if the lane is done.


---

## Finalization audit — 2026-12-30 (this session's close-out)

**Audited session:** the Session-3 instance that produced commit `9e97b2cbcd4165d7ce79bf91725e0f4b4147d2b4` (`9e97b2cb`). Audit performed after the sandbox was recycled (the session's local clone no longer exists — every claim below is verified against the GitHub remote, not the local tree).

### Preservation verification (remote evidence, not push-output trust)

| Check | Evidence |
|---|---|
| The remote branch exists | `git ls-remote` → `refs/heads/agent/e-qa` = `b3686039a30dbf860d5d32ba7656cc26145cebb5` (2026-12-30) |
| The audited commit is reachable from it | `git merge-base --is-ancestor 9e97b2cb origin/agent/e-qa` → **YES** — the continuation sessions built directly on it |
| The commit's content is intact in the evolved tree | `tests/e2e/detail.ts` (the drag-centre camera + `centreOn` + `clusteredRoadSamples`, 5 occurrences of `dragBy`/`centreOn`), `tests/e2e/detail.e2e.ts`, `scripts/e2e/lib/dom.mjs`, `docs/QA-REPORT.md`, `docs/progress/E-QA.md` all present; `tests/e2e/stations.e2e.ts` retired as intended |
| The PR exists | **PR #81** (`agent/e-qa` → `integration/map-detail`), open — opened by the continuation session after the orchestrator re-sent a working token (this session's own token could push but not create PRs; the blocker was reported, not hidden) |
| Nothing unpreserved in the sandbox | The recycled sandbox held no deliverables: the session's work was pushed before recycling; the session workspace (`download/`) is empty; `upload/` is read-only and untouched |

### What the audited session did (and did not do)

**Did:** found the remote lane had already delivered the briefed Session-1/2 work (merged in #72/#76) — an independently built Session-1 gate set was therefore discarded rather than pushed as a conflicting duplicate; pivoted to the closing record's Agent E items and delivered them as `9e97b2cb`: the drag-centre camera model (fixing the off-screen-sample finding, validated ≤ 2 px against the app's own marker placement), the post-B rerun (13/13 detail gates green), the `stations.e2e.ts` retirement (verified red first), the budget re-measure, the QA-report and progress records. Full verification: lint 0 errors, 922 unit tests, build green, 92/10/0 Chromium regression, lane-check exit 0.

**Did not (and honestly so):** open the pull request — the session's fine-grained token lacks pull-requests write (`POST /pulls` → 404, GitHub's documented response for a missing permission). Resolved afterwards by the continuation sessions via the orchestrator's re-sent token (PR #81).

**Not this session's work (recorded to keep attribution straight):** everything after `9e97b2cb` — the integration merge `75a35702`, the brand-logo classifier calibration `68461647`, the release-capture harness `732b16d9`, the 60-frame capture set `7968339f`, and the round's QA/SPEC-COMPLIANCE close `b3686039` are the continuation sessions' commits, built on this session's base.

### Specification status (spec-map-detail §7 gates / AGENT-E-QA.md items 1–9)

All nine required gates exist, pass on the release candidate, and carry deliberate-failure demonstrations (asset budget: 7 planted breaches; deploy config: 4; coast: doctored-tile red states; label-overlap: the `--demo` real-box failure; the transit-off and zoom-12 negative controls). The label-overlap threshold is RED on 2 marginal CBD grazes — an unweakened gate with the defect filed to lane B (the pack's own rule for product defects). Agent E's definition of done is met; the round's release is not.

### Remaining work (the round's close — not new gate work)

1. The orchestrator merges **PR #81**; then **PR #61** (`integration/map-detail` → `main`) carries the round into main — as of this audit both are open, and main still carries the pre-v1.3 attempt via #66.
2. Agent E's one owed item: **verify the round is actually in main** once #61 merges (the opening-view/budget gates on the main push, the detail gates on the merged tree).
3. Open REQUESTs: the fixture-sprite refresh (orchestrator), the two CBD label-overlap rulings (lane B).

**Decision: a next session IS required** — the post-main-merge verification (item 2) and the REQUEST follow-ups remain, contingent on the merges. The ready-to-paste prompt is in the Session-4 record above.

**Preservation verdict: PRESERVED — SAFE TO CLOSE.** The audited session's work is on the remote, carried by open PR #81, intact in the evolved tree; nothing of value existed only in the recycled sandbox.

---

## Finalization audit — 2026-12-31 (the Session-5 close-out)

**Audited session:** Session 5 (2026-12-30) — the post-merge status request, the PR-state gate, and the red-matrix diagnosis and fix. Audit performed after the sandbox was recycled (the session's local clone no longer exists — every claim below is verified against the GitHub remote).

### Preservation verification (remote evidence, not push-output trust)

| Check | Evidence |
|---|---|
| The remote branch exists and carries the session | `origin/agent/e-qa` = `948539a3` (2026-12-30): `4fc6730f` (the two e2e fixes), `9dd8b19e` (the Session-5 record), `948539a3` (the PR-blocker note) — all reachable, all verified |
| The verification numbers are recorded | The Session-5 record §5 (this file): the 119/1/10 diagnosis run, the 2/2 targeted rerun, **120 passed / 0 failed / 10 skipped** full Chromium matrix, lint 269/0, unit 1194/2, build green, lane-check exit 0 |
| Nothing unpreserved in the sandbox | The recycled sandbox held only the verification clone and `/tmp` run logs; every number that matters is in the committed record |
| The PR blocker stands | No PR was ever opened from `agent/e-qa` after #98 — both tokens the session had answer `POST /pulls` with 404 (missing pull-requests write). The compare link was reported for a one-click open; nobody used it |

### What happened after the session (continuation sessions, verified on the remote)

- **PR #61 merged 2026-12-30T07:01:27Z** (merge commit `475974c2`) — Round 3 is in main; `9e97b2cb` and PR #81's content are ancestors of main (verified with `git merge-base --is-ancestor`).
- The import crash that kept #61 red was fixed on main **independently** by `ac8452f8` ("restore the helpers re-exports and dom.mjs detail samplers lost in the release merges") — equivalent intent to `4fc6730f`.
- Casualty 2 resolved the other way: main's `ScopeCard.tsx` keeps the **"Map key"** legend label (`scope.legendLabel`), and main's `map-ui.e2e.ts` uses `/Map key/` in four places.
- **Consequence: `4fc6730f` is superseded** — its crash fix is redundant with `ac8452f8`, and its `map-ui.e2e.ts` locator change is incompatible with main's product resolution. **The branch must not be merged as-is.** Its forward value is the documentation (this record and the Session-5 history).

### The round's status in main (the verification E owed, by the named authority)

Main tip `ccd89c84` (2026-12-31 00:05 UTC), five green main pushes since the merge — the CI main-push run, which E's briefing named as the authority, is green on every one: **quality (lint/test/build/lane check), all six Playwright projects (Chromium/Firefox/WebKit × desktop/phone), the main-content budget gate, and the Cloudflare deploy — all success.** The round is live on `urbanica.workers.dev` (deploy success; this sandbox's DNS cannot resolve `workers.dev`, so the browser spot-check against `docs/qa/manifest.json` is the one verification that cannot run from here).

### Remaining work (E's lane close-out — not new gate work)

1. **The in-main verification record**: run the gates on main's tip locally, refresh `docs/QA-REPORT.md` §3 with the in-main numbers, write the Session-6 record, and the live-site spot-check (from a network that resolves workers.dev).
2. **Branch disposition (REQUEST, orchestrator — agents cannot force-push)**: `agent/e-qa` @ `948539a3` is superseded; propose the orchestrator either merges only the docs commits into main (cherry-pick `9dd8b19e` + `948539a3` + the Session-6 record onto a fresh `agent/e-qa` based on main) or archives the branch and E re-bases the records on a new tip.
3. **The tsconfig REQUEST stands** (Session-5 §9): type-check `tests/e2e` in CI — the crash class is invisible to lint/vitest/build.

**Decision: a next session IS required** — the in-main record, the live-site spot-check and the branch disposition remain. The ready-to-paste prompt is in the session report.

**Preservation verdict: PRESERVED — SAFE TO CLOSE.** The session's work is on the remote (`origin/agent/e-qa` `948539a3`), every verification number is in the committed record, and the round itself is merged, green and deployed; nothing of value existed only in the recycled sandbox.
