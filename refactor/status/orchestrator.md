# Urbanica Refactor Sprint — Orchestrator Board

Updated: 2027-01-01T00:05Z (UTC) — orchestrator (session 4): #133 MERGED (`2efeb25d`); kit-amendment PR **#134** OPENED (`efa678b1`, docs only; checks running) — owner to run the A9 review prompt below; A6 visual-baseline prompt published below (D7); #132 must still merge before the release (see blockers)
Integration branch: `refactor/integration` @ `2efeb25d60aa9a02302369c4a4952e0bc0be9310` (merge of #133 into `f43580f1`, 2026-12-31T23:53:14Z; tree identical to #133's head `f81fdcdf`)
Board branch: `refactor/o-board`
Baseline `main`: `7389aeb1b6efc081d31a3ce7e57ab759b09f50ca`
Release PR: #131 — https://github.com/assadigit/Urbanica/pull/131 (integration → main; the Wave 0 release PR, held open under R3; its head follows integration and is now `2efeb25d`)

## Phase
- [x] GitHub connection verified; orchestrator read-only capability audit complete (previous board revision).
- [x] Sprint kit seeded on integration; release PR #131 open; all applicable checks green on `f43580f1`.
- [x] A1–A9 read-only reconnaissance: all nine status branches verified (status/recon files only, no source changes).
- [x] A0 Wave 0 foundation implemented: PR #132 (lane-check sprint lanes + self-test, Biome format ratchet, CI steps) and PR #133 (optional budget gate on the release PR) — both green on exact heads.
- [x] Orchestrator independent review of #132 and #133: PASS (nothing weakened; self-test reproduced; sabotage probe rejected).
- [x] Owner decisions D1–D12 answered (2026-12-31T22:30Z; D10 manual after the Wave 0 release; scanning items moved to the owner's UI checklist — see "Security settings").
- [x] A9 review of #132 and #133 (2026-12-31T22:41Z): #132 `CHANGES NEEDED` (comment 8267191285 — two blocking findings, relayed to A0 in comment 8267407548); #133 `APPROVED f81fdcdfe9db674c2d1c663b90d4e0fd5023071e` (comment 8267191489).
- [x] A0 (short session): addressed A9's two blocking findings on `refactor/a0-wave0-foundation` — new head `10751f63deedc440119d7f92d039d9a1b1cfa652` (2026-12-31T23:08Z; commits `8df72272` ratchet `--no-errors-on-unmatched`, `08c905e9` lane-check `--no-renames`, `27ebac67` T10 path, `10751f63` docs; no rebase); R10 checks 4/4 `success` on that head.
- [ ] #132: A0 merges integration `2efeb25d` into `refactor/a0-wave0-foundation` (R11 sync, merge commit); A9 `APPROVED <synced-head-sha>`; orchestrator delta re-review + R10 verification; merge #132 by merge commit (R4/R6/R8/R10/R11).
- [x] #133 MERGED 2026-12-31T23:53:14Z — merge commit `2efeb25d60aa9a02302369c4a4952e0bc0be9310` on the approved head `f81fdcdf` (A9 comments 8267191489 and 8268309368; R10 4/4 `success`, check runs 164228915205 / 164228914624 / 164228914733 / 164228914379; R11c held because integration had not advanced). Owner directed this order (decision log): the sync obligation the plan had placed on #133 moves to #132, and one A9 re-review is saved because #132 had no approval on `10751f63` to void.
- [ ] Kit-amendment PR **#134** opened 2026-12-31T23:59Z (`refactor/o-kit-amendment@efa678b1` → integration; docs only): decisions D1–D12, rulings R8–R16, quick-win waived (D2/D3), the A7 headers rule, Ringwood (D12), A9's 12 requested amendments mapped in the PR body. Awaiting R10 checks + A9 `APPROVED efa678b1…`; then the orchestrator merges.
- [ ] Wave 0 release: re-verify #131 on the integration tip, merge by merge commit, wait for `main` CI + E2E, verify production.
- [ ] Create `refactor/READY` on integration (R16), then launch Wave 1 with one prompt per agent.
- [ ] Wave 1 A1–A8 implementation and A9 reviews.
- [ ] Wave 2 A0 cross-area integration.
- [ ] Final release and metrics.

## Pull requests
| PR | Head → base | Checks on exact head | A9 | Orchestrator | Status |
|---|---|---|---|---|---|
| #131 release | `refactor/integration@2efeb25d` → `main@7389aeb1` | re-running on the new head (the budget job now runs on this PR — #133 merged); budget is an R10 required check here from now on | `CHANGES NEEDED` on `f43580f1` (comment 8265241488) — advisory under kit §7; findings adopted below. D1 applies at release: A9 `APPROVED <release-head-sha>` required | held open (R3) | open, `blocked` (checks pending on `2efeb25d`) |
| #132 A0 Wave 0 foundation | `refactor/a0-wave0-foundation@10751f63deedc440119d7f92d039d9a1b1cfa652` → integration | quality ✅ · Chromium ✅ · WebKit ✅ · Firefox ✅ on `10751f63` (4/4 `success`, 2026-12-31T23:39Z) — to be superseded by the R11 sync | `CHANGES NEEDED` was on `3452df97` (comment 8267191285); both findings fixed in `8df72272` / `08c905e9`; **no A9 verdict on `10751f63` yet** | review PASS on `3452df97`; delta re-review (4 commits) pending | **not merged (R4/R8/R11)** — the head does not contain the integration tip `2efeb25d` → A0 syncs (merge commit), fresh R10 checks, fresh A9 `APPROVED <synced-head-sha>`, orchestrator merges |
| #133 A0 budget on release PR | `refactor/a0-budget-release-pr@f81fdcdfe9db674c2d1c663b90d4e0fd5023071e` → integration | quality ✅ · Chromium ✅ · WebKit ✅ · Firefox ✅ · budget correctly skipped on this PR | `APPROVED f81fdcdfe9db674c2d1c663b90d4e0fd5023071e` (comment 8267191489) | review PASS; merge recommended (D2) | **MERGED 2026-12-31T23:53:14Z** — merge commit `2efeb25d60aa9a02302369c4a4952e0bc0be9310` (gate record in the merge-commit body); the budget gate is in force on the release PR from now on (D2) |
| #134 kit amendment (orchestrator) | `refactor/o-kit-amendment@efa678b1bc637c506c5cb1626c3d838c286a780e` → integration `2efeb25d` | CI run 53058947416 + E2E run 53058947477 running (started 23:59:59Z); budget skipped (lane PR) | pending — owner to run the A9 prompt below | opened by the orchestrator; docs only (`refactor/SPRINT-KIT.md` +58/−16 incl. new §9; `AGENTS.md` +2); not a lane, lane-check exits 0 as for `o-board` | open; merges after R10 green + A9 approval (R4/R8/R10/R11) |

## Agent state
| Agent | State | Branch @ SHA (verified) | Next |
|---|---|---|---|
| GLM-5.4 Max | Active (session 4) | `refactor/o-board` (this board) | #133 merged; #134 opened. Next: merge #134 after R10 + A9; merge the A6 visual-baseline PR after A9; #132 sync (A0) → A9 → merge; release #131 (D1 + R12); READY (R16) |
| A0 | #132 revised (`10751f63`: findings 1–2 and T10 fixed); #133 merged | `refactor/a0-wave0-foundation` @ `10751f63` | **Short session (owner to open):** R11 sync of #132 — `git fetch origin`, merge `origin/refactor/integration` (`2efeb25d`) into `refactor/a0-wave0-foundation` with a merge commit (never rebase), confirm the only net change versus integration is #132's own file set, push, wait for R10 4/4 `success`, report the synced head SHA in `refactor/status/a0.md`. Do not merge. |
| A1 | Recon complete | `refactor/a1-status` @ `b2ec31f3` | Wait for READY; then PR 1 (MapLibre out of entry — see D2/D3) |
| A2 | Recon complete | `refactor/a2-status` @ `bbcef486` | Wait for READY |
| A3 | Recon complete | `refactor/a3-recon` @ `0baab4b8` | Wait for READY; owns the `KeyCentres ↔ ScopeCard` cycle (R9) and the `Home.tsx` index deferral (routing T2) |
| A4 | Recon complete | `refactor/a4-recon` @ `80cc8ee3` | Wait for READY |
| A5 | Recon complete | `refactor/a5-recon` @ `b0ec7c05` | Wait for READY |
| A6 | Recon complete | `refactor/a6-status` @ `6a12ea41` | **D7 approved — owner to open the A6 visual-baseline session now** (prompt in "Launch prompts" below); PR into integration; A9 review; orchestrator merges before the release |
| A7 | Recon complete | `refactor/a7-status` @ `bcdeb97e` | Wait for READY |
| A8 | Recon complete | `refactor/a8-recon` @ `5ad594a7` | Wait for READY; needs D4/D5 |
| A9 | Plan audit + reviews of #131/#132/#133 delivered | `refactor/a9-recon` @ `d7d43e6d` (verified 23:55Z: A9 added only `refactor/status/a9.md` on top of the seeded kit; R1-compliant) | Session 3 done (23:46Z). Next, in order (owner to open; prompt below): review PR #134 on `efa678b1`, then the A6 visual-baseline PR, then #132's synced head |

## Orchestrator review of #132 and #133 (independent, 2026-12-31T22:00Z)
- #132 touches only A0-scope paths: `scripts/ci/lane-check.mjs`, `package.json` (+2 script keys, parsed JSON otherwise identical), `biome.jsonc` (new, positive allow-list; CSS/Markdown/fixtures excluded), `.github/workflows/ci.yml` (adds a PR-only format ratchet and a lane-check self-test step; no existing step removed or relaxed), `refactor/status/a0.md`, two `refactor/requests/a0-*.md`, and `coordination/reports/2026-12-31-a0-wave0-handoff.md`. No `src/`, `tests/`, frozen data, lockfile or dependency change.
- Reproduced locally on `3452df97`: `node scripts/ci/lane-check.mjs --self-test` → 52 cases passed; lane-check on A0's branch → exit 0; a probe branch `refactor/a1-probe` editing A0's files → exit 1 with the correct per-file ownership messages.
- #133 changes one `if:` on the `budget` job only; test, profile, 6,000 ms bar, timeout and retries untouched; budget stays skipped on lane PRs and runs on the release PR.
- A0's Wave 0 scope followed ruling R2 item by item. The quick-win item is blocked, not fabricated (request `a0-quick-win-patch-missing.md`).

## Rulings (orchestrator; binding unless the owner overrides)
- **R1 — Pre-READY rules for A1–A8.** Read-only reconnaissance and planning only. One non-implementation status branch per agent (`refactor/a<N>-status` or `-recon`) holding only `refactor/status/a<N>.md` and `refactor/recon/a<N>/`. No implementation branches, source edits or PRs before `refactor/READY` exists on remote integration. `refactor/o-board` is orchestrator-only.
- **R2 — A0 Wave 0 scope.** Delivered in #132/#133 except the quick-win (blocked). A0 may tighten its own lane to a strict list only if the owner asks.
- **R3 — Release PR.** #131 stays open as the Wave 0 release PR and is merged only when integration carries the approved Wave 0 PRs and every required check is green on that exact head.
- **R4 — A9.** Reviews every integration PR and the release PR; approval is the exact comment `APPROVED <full-current-head-sha>`; any new commit voids it.
- **R5 — Ownership enforcement gap.** Closed by #132 once merged; until then ownership is verified by diff review (done for every existing branch: all compliant).
- **R6 — Merge method.** Merge commits; one integration PR merged at a time.
- **R7 — No persistent monitoring.** The orchestrator checks GitHub only when a session runs; no schedule exists.
- **R8 — Integration-PR gate (resolves A9 finding 1 for lane PRs).** Every PR into integration requires, on the exact current head: all required checks successful (R10), the orchestrator's ownership/behaviour review, and A9's `APPROVED <full-head-sha>`. A9's `CHANGES NEEDED` on #131 is advisory for the Wave 0 release under kit §7, but its 16 findings are adopted here as rulings and owner decisions. Whether the Wave 0 *release* PR also needs A9 approval is decision D1.
- **R9 — The one import cycle has one owner (A9 finding 5).** `src/features/KeyCentres.tsx ↔ src/features/ScopeCard.tsx` is removed by A3 (PR 3, inside A3's exclusive ownership). A0's Wave 2 owns cross-folder cycles only and the regression test that prevents new ones. Policy for that test: value-import cycles fail; type-only cycles are reported, not failing (baseline: 1 value cycle, 1 type-only cycle `src/layers/detail/index.ts:34 → src/map/data.ts`); the value-cycle count must be 0 after A3 PR 3 and never rise.
- **R10 — Required checks, enumerated (A9 finding 8).** On every PR: `lint, test, build, lane check`; `Playwright — Chromium at desktop and phone sizes`; `Playwright — WebKit at desktop and phone sizes`; `Playwright — Firefox at desktop and phone sizes`. On the release PR, once #133 is merged: also `main-content budget (6 s on the Lighthouse mid-range phone profile)`. `deploy to Cloudflare` is never a PR check. The `render` and `claude` App check suites are not gates. A check in the required set that is missing, skipped, cancelled, queued, running or failed is not passed.
- **R11 — "Stale" checks defined (A9 finding 7).** A check run counts only if (a) it is attached to the PR's exact current head SHA, (b) it completed with `success`, and (c) the PR head contains the current integration tip (`git merge-base --is-ancestor <integration-tip> <head>`). When integration advances, the author merges integration into the branch with a merge commit (never rebase), waits for a fresh green run, and obtains a fresh A9 approval.
- **R12 — Post-release verification (A9 finding 16).** After the release PR merges, the orchestrator waits for the `main` push runs of **both** `CI` (including `deploy to Cloudflare`) and `E2E` (three Playwright jobs and the budget job) to succeed, then performs the kit §7 production checks. A failed post-merge run stops further releases and starts the revert procedure.
- **R13 — Baseline of record** (see section below; A9 finding 13 adopted).
- **R14 — Pre-READY finalization reports (A8 request).** A pre-READY session's finalization or handoff record lives on its own status branch under `refactor/recon/a<N>/`. `coordination/reports/` is for sessions that carry an implementation PR (as A0 did in #132).
- **R15 — Cross-agent requests** are answered once, in the routing table below; agents do not need to re-open sessions to receive them.
- **R16 — Creating READY.** After Wave 0 production verification, the orchestrator adds `refactor/READY` to integration as a single direct commit whose body records the released merge SHA and verification time. This is the one direct push to integration the kit assigns to the orchestrator; every other integration change goes through a PR under R8.

## Owner decisions — ANSWERED 2026-12-31T22:30Z
| # | Decision | Answer / action taken |
|---|---|---|
| D1 | A9 approval on release PRs that carry code | **APPROVED** (owner accepted all five gate items). A9's `APPROVED <full-head-sha>` is required on every release PR that carries code, including the Wave 0 release. |
| D2 | Wave 0 quick-win patch missing | **WAIVED from Wave 0** — owner delegated the call to the orchestrator ("handle it if you can"). Ruling: executed in Wave 1 as A1 PR 1 with tests and the budget gate in force (#133); the kit's quick-win references are amended out at the kit-amendment PR. |
| D3 | MapLibre loading-order change | **AUTHORIZED for Wave 1**, conditional on #133 merged first and A3's `Home.tsx` `loadSuburbIndex()` deferral landing before or with A1 PR 1 (routing T2). |
| D4 | "Legacy agent folders" A8 may archive | **DEFAULT APPLIED (owner may override):** Wave 1 archives zero-reference items only (A8 Phase A.1) into `docs/archive/`; `agents/`, `orchestrator/`, `docs/prompts/`, `.agent-workflow/`, `coordination/` stay frozen. |
| D5 | A8 archive layout; the three root packs | **DEFAULT APPLIED:** documents → `docs/archive/`; packs → `archive/packs/` via `git mv`, only after A8 files the request confirming the attractions pack is not in active use and the owner approves that specific move. |
| D6 | Test-count floor | **APPROVED.** A0 removes `--passWithNoTests` from `package.json` (Wave 1 PR); A6 adds the floor assertion 1,514 total / 1,512 passed / 2 skipped (floor may rise, never fall). |
| D7 | Visual baseline before READY | **APPROVED** as a Wave 0 add-on PR by A6, before the Wave 0 release. |
| D8 | Deploy waits for all checks | **APPROVED** — A7's first Wave 1 PR: `deploy` needs quality + the three browser jobs + budget. |
| D9 | Repository security settings | **APPLIED via API on owner authorization (22:35–22:50Z), evidence below** — branch protection on both branches, `diag` disabled. Secret scanning / push protection / Dependabot: not available to the fine-grained PATs (API 404); owner UI checklist below. |
| D10 | Rotate the two GitHub PATs | **PENDING OWNER (manual), after the Wave 0 release.** |
| D11 | Type-check gate for `tests/` and `scripts/e2e/` | **APPROVED** as an A6 PR after its PR 2; the 146 errors are fixed without weakening tests. |
| D12 | Ringwood as sixth test place | **APPROVED — add Ringwood** (A6, Wave 1; documentation corrected to match). |

## Security settings (D9) — applied and pending, 2026-12-31T22:50Z
**Applied by the orchestrator via API (owner-authorized), verified by read-back:**
- Branch protection on `main`: required checks = the four R10 PR checks; pull request required (0 approvals — the single-account approval protocol is A9's comment); force pushes and deletions blocked; admins included. Release = PR merge with green checks; nobody pushes to `main` directly.
- Branch protection on `refactor/integration`: same four required checks; admins NOT enforced, so the orchestrator's single direct `refactor/READY` commit (R16) stays possible.
- The budget job is deliberately NOT a required context: it runs only on the release PR (after #133) and on `main` pushes; requiring it would block every other PR to `main`.
- Orphaned `diag` workflow (id 471504961): `state: disabled_manually`.

**Owner UI checklist (the fine-grained PATs cannot change these; two minutes at Settings → Code security and analysis):** enable **Secret scanning**, **Push protection**, and **Dependabot security updates** (all three confirmed currently disabled via the alerts APIs). Also rotate the two PATs after the Wave 0 release (D10): GitHub → Settings → Developer settings → Fine-grained tokens.

## Cross-agent request routing (answers are final once the owner settles D1–D12)
| # | From → to | Request | Routing |
|---|---|---|---|
| T1 | A1 → A0 | Quick-win overlap with A1 PR 1 | Resolved by D2: waived from Wave 0; A1 PR 1 does it in Wave 1. |
| T2 | A1 → A3 | Defer `src/features/Home.tsx` `loadSuburbIndex()` until the map is ready | A3 adds it as a small PR before or with A1 PR 1 (D3). |
| T3 | A1 → A0, A3 | Zod out of the entry (`src/core/contracts.ts` split; lazy schemas in `src/features/{landUse,seifa,walkability,landmarks}.ts`) | A0 owns the `src/core/` half, A3 the `src/features/` half, A1 the `data.ts` half; one request file by A1 after READY, one PR each. |
| T4 | A1 → A6 | `tests/e2e/budget.e2e.ts` header comment after A1 PR 1 | A6, after A1 PR 1 merges. Comment only. |
| T5 | A5 → A0 | Formatting rule for 2-space `scripts/data` / `scripts/context` files; kernel stays in `scripts/data/lib/` | Answer: the ratchet checks only files a PR touches, so each A5 file is formatted when A5 edits it; the shared kernel stays in `scripts/data/lib/` (no new top-level directory). |
| T6 | A5 → A4 | Keep `src/media/schema.ts` importable from `scripts/media/` | A4 preserves that export path. |
| T7 | A6 → A0, A7 | `setupFiles: ["tests/setup.ts"]` in `vite.config.ts`; type-check gate wiring | `setupFiles` is approved for A0 as a shared-file change after READY (behaviour-neutral, removes boilerplate from 25 test files); type-check gate per D11. |
| T8 | A7 → A0 | Lane-check allow-list for `refactor/a7-*` | Already in #132 (`.github/`, `scripts/ci/` minus lane-check, `wrangler.jsonc`, `public/_headers`). A7 verifies against the merged file. |
| T9 | A7 → A6 | Optional opt-in to serve `dist/_headers` in e2e | A6 considers it alongside A7's headers PR (D8-era work, Wave 1). |
| T10 | A8 → A0 | Lane-check error-message path at the legacy manifest line | A0 checks in #132 review; A9 verifies. |
| T11 | A8 → A0 | Confirm A8 lane map and who edits `README.md` | #132 gives A8 `docs/`, `archive/`, `agents/`, `orchestrator/`, `visual/` plus root documentation and packs; A8 owns the `README.md` gate-list edit requested in `a0-readme-format-gates.md`. |
| T12 | A8 → orchestrator | Where pre-READY finalization reports go | R14. |

## Path to READY (order of operations)
1. ~~**Owner:** settle D1–D12.~~ **DONE 2026-12-31T22:30Z — answers recorded in the decisions table above.**
2. ~~**A9 (new session):** review #132 and #133 on their current heads.~~ **DONE 2026-12-31T22:41Z — #132 `CHANGES NEEDED` (comment 8267191285; two blocking findings); #133 `APPROVED f81fdcdf` (comment 8267191489). Findings relayed to A0 on #132 (comment 8267407548).**
3. **A0 (short session; owner to open):** push fixes for A9's two blocking findings on `refactor/a0-wave0-foundation` (ratchet `--no-errors-on-unmatched`; lane-check `--no-renames`; correct the PR-body and handoff statements; T10 one-liner optional), report the new head SHA in `refactor/status/a0.md`. Do not merge.
4. **A0 (short session):** R11 sync of #132 — merge integration `2efeb25d` into `refactor/a0-wave0-foundation` (merge commit, never rebase), push. **A9 (new session):** `APPROVED <synced-head-sha>`; **orchestrator:** delta re-review, fresh R10 checks on that exact head (R10/R11), merge #132 by merge commit. *(Revised 2026-12-31T23:58Z: #133 merged first — see step 6.)*
5. ~~**A0 (short session):** merge integration into `refactor/a0-budget-release-pr`…~~ **OBSOLETE (2026-12-31T23:58Z)** — #133 merged on its original head (step 6); no sync commit was needed.
6. ~~**A9:** approve the new #133 head; **orchestrator:** merge #133~~ **DONE 2026-12-31T23:53Z** — #133 merged on `f81fdcdf` (A9-approved, R10 green, R11c held): merge commit `2efeb25d`. D2 answered — the budget gate is in force on the release PR.
7. ~~**Orchestrator:** open the kit-amendment PR~~ **OPENED 2026-12-31T23:59Z — PR #134** (`refactor/o-kit-amendment@efa678b1`; docs only: in-place corrections of every line A9 flagged, plus a new §9 with D1–D12, R8–R16, the quick-win waiver, the A7 headers rule and Ringwood; the A8 allow-list follow-up is recorded as routed to A0). **A9** reviews (prompt below); **orchestrator** merges after R10 green + `APPROVED efa678b1…`.
8. **D7 approved:** A6 captures the visual baseline in a Wave 0 add-on PR (prompt below; owner to open the session); A9 reviews; orchestrator merges.
8b. **#132 — required before the release (inserted 2027-01-01T00:05Z; R3 says the release carries the approved Wave 0 PRs, R5 says #132 closes the ownership-enforcement gap).** Best placed *after* #134 and the visual-baseline PR have merged, so A0 syncs the branch with integration **once**: A0 merges `origin/refactor/integration` into `refactor/a0-wave0-foundation` (merge commit), A9 `APPROVED <synced-head-sha>`, orchestrator delta re-review + R10 on that head, merge #132.
9. **Orchestrator:** confirm every required check (R10) is green on #131's new head, apply D1, merge #131 by merge commit, run R12 and the kit §7 production checks.
10. **Orchestrator:** create `refactor/READY` (R16) and publish one launch prompt per agent on this board.

## Launch prompts (owner: open a new session and paste; a changed head SHA voids the prompt's SHA — ask the orchestrator for a fresh one)

### A9 — review the kit-amendment PR #134 (short session, open now)

```
You are A9, the independent reviewer of the Urbanica Refactor Sprint (https://github.com/assadigit/Urbanica). Read AGENTS.md, refactor/SPRINT-KIT.md on refactor/integration, refactor/status/a9.md on refactor/a9-recon, and refactor/status/orchestrator.md on refactor/o-board (rulings R4, R8, R10 and R11 define the review gate).
Review PR #134 (https://github.com/assadigit/Urbanica/pull/134), head efa678b1bc637c506c5cb1626c3d838c286a780e (refactor/o-kit-amendment → refactor/integration @ 2efeb25d60aa9a02302369c4a4952e0bc0be9310): the orchestrator's docs-only kit amendment — owner decisions D1–D12, rulings R8–R16, the quick-win waiver (D2/D3), the A7 headers rule and the Ringwood addition (D12), as in-place corrections plus a new §9 in refactor/SPRINT-KIT.md and one paragraph in AGENTS.md.
Inspect the full diff against the correct base; confirm it is docs only (no source, tests, workflows, dependencies, frozen paths or secrets); check every item of your §7 "Requested kit amendments" against the mapping table in the PR body and flag anything missing, weakened, or contradicted elsewhere in the kit; verify the head contains the integration tip (R11) and that the branch is not a lane (lane-check exiting 0 is expected); confirm the required checks (R10) are `success` on that exact head.
Comment exactly `APPROVED efa678b1bc637c506c5cb1626c3d838c286a780e` or `CHANGES NEEDED` with file/line evidence on PR #134. Do not implement, merge or push anything except updating refactor/status/a9.md on refactor/a9-recon.
```

### A6 — visual baseline (Wave 0 add-on PR, decision D7; open now)

```
You are A6 of the Urbanica Refactor Sprint (https://github.com/assadigit/Urbanica), owner of tests/, scripts/e2e/ and playwright.config.ts. Read AGENTS.md, refactor/SPRINT-KIT.md on refactor/integration (including §9 — owner decision D7 authorises this PR), refactor/status/a6.md on refactor/a6-status, and refactor/status/orchestrator.md on refactor/o-board.
This is the Wave 0 visual-baseline add-on PR that D7 approves. It is the only implementation work allowed before refactor/READY, and it touches only your own paths. Purpose: before any Wave 1 refactor PR lands, persist a reference of the application exactly as it is today, so A9 and every lane can compare before/after screenshots for "no visual change" claims.
Capture the seven docs/UI-UX-LAWS.md §8 views — desktop overview, narrow desktop, mobile overview, transition zoom, inner-city locality zoom, outer-fringe locality zoom, information/legend open — on all six Playwright projects (Chromium, WebKit, Firefox × desktop, phone; "narrow desktop" may be an extra viewport on the desktop project), against the application source at refactor/integration 2efeb25d60aa9a02302369c4a4952e0bc0be9310. First prove that source equals main@7389aeb1b6efc081d31a3ce7e57ab759b09f50ca for the application: `git diff --stat 7389aeb1 2efeb25d -- src index.html public` must be empty; record the result.
Requirements:
- A deterministic capture script under scripts/e2e/ (no new dependency; Playwright 1.66.1 is installed) that builds, serves with the committed fixture server, waits for data-map-ready="true", places the camera through the existing camera helpers, waits for a settled end state (tiles, fonts and animations finished; if you emulate reduced motion, say so in the manifest), and screenshots each view. It must be re-runnable on any branch or commit to produce the same views for side-by-side comparison.
- Persist the PNGs inside your lane, e.g. tests/e2e/visual-baseline/<project>/<view>.png, with a manifest (view, project, viewport, camera centre and zoom, source SHA, capture time) and a short README on how to regenerate and compare. Report the total size in the PR body; if the set exceeds about 25 MB, say so and propose an alternative instead of silently committing more.
- Prove determinism: capture twice and compare (byte-identical, or pixel-identical after masking you document). Report the result.
- Do not add toHaveScreenshot assertions to any job that is a required check (R10): the baseline is a review reference, not a CI gate, and must not make `lint, test, build, lane check` or the three Playwright jobs flaky.
- Change nothing else: no source, config, workflow, dependency, frozen path, test deletion or assertion change. `npm test` stays 1,514 total / 1,512 passed / 2 skipped.
Branch refactor/a6-visual-baseline from origin/refactor/integration; open the PR into refactor/integration with the kit §5 body (what changed, why behaviour is unchanged, exact commands and results, evidence, limitations); wait until the R10 checks are `success` on the exact head; update refactor/status/a6.md with the PR number and head SHA. Do not merge; do not create refactor/READY; do not start any other Wave 1 work.
```

## Current blockers / cautions
- **Blocker (updated 2026-12-31T23:58Z):** #132 is fixed on `10751f63` but has no A9 verdict and is now out of date (R11c: integration is `2efeb25d`). A0 syncs (merge commit), A9 approves the synced head, the orchestrator merges. Original findings (A9 comment 8267191285), now fixed in `8df72272` / `08c905e9`: Finding 1: the format ratchet inside the `lint, test, build, lane check` job exits 1 on PRs with no Biome-formattable file (Biome 2.6.12 `No files were processed`), which would turn the required R10 quality check red on the kit-amendment, visual-baseline, A8-archive and A7 PRs and on #133's integration sync. Finding 2: lane-check's `git diff --name-only` lists only rename destinations, so out-of-lane deletions via `git mv` go undetected and D4's freeze is unenforceable for A8's main Wave 1 activity. A9-verified fixes relayed to A0 (comment 8267407548): `--no-errors-on-unmatched` and `git diff --name-only --no-renames ${base}...HEAD`. **Owner action now: open a short A0 sync session for #132 (prompt in "Agent state").**
- #133 is merged (`2efeb25d`). A9's ratchet note now applies to **#132's sync**, where it is safe: #132's branch carries the fixed ratchet (`--no-errors-on-unmatched`) and its changed set contains Biome-formattable files.
- A9 follow-ups recorded (non-blocking): T10 not done (`lane-check.mjs:619` names `orchestrator/OWNERSHIP-MANIFEST-DETAIL.md`, which exists only under `docs/map-detail-round/map-detail-pack/orchestrator/`); A8's allow-list predates D4 — routed to the kit-amendment PR.
- Owner decisions are answered (above). Remaining manual owner actions: the UI checklist in "Security settings" (three toggles) and PAT rotation after the Wave 0 release (D10).
- Branch protection is active on `main` and `refactor/integration` (D9 applied). Residual: `refactor/o-board` stays unprotected by design (the orchestrator pushes it directly).
- **Required before the release but absent from the owner's session-4 list:** PR #132 (Wave 0 scope; R3 — the release carries the approved Wave 0 PRs; R5 — #132 closes the ownership-enforcement gap; without it lane-check exits 0 for every `refactor/a<N>-*` branch during Wave 1). Recommended placement: after #134 and the A6 visual-baseline PR have merged, so A0 syncs it once (step 8b). A0 sync prompt: "You are A0 … `git fetch origin`, merge `origin/refactor/integration` into `refactor/a0-wave0-foundation` with a merge commit (never rebase), confirm the only net change versus integration is #132's own file set, push, wait for R10 4/4 `success`, report the synced head SHA in `refactor/status/a0.md`; do not merge."
- **Risk:** integration advances on every merge; every other open PR then needs a sync commit and fresh checks (R11). Keep lane PRs small and sequential.
- **Credentials:** the Cloudflare API token re-supplied 2027-01-01 is also invalid (`user/tokens/verify` → `Invalid API Token`; the earlier one was too). Not gating: deploys use the Actions secret and production checks use public URLs. The GitHub fine-grained PAT works (all API calls this session succeeded). Both GitHub PATs remain owner-admin (D10: rotate after the Wave 0 release).
- **Hygiene (A7, after READY):** the `diag` workflow (id 471504961) is registered without a file.

## Baseline of record (`main@7389aeb1`; R13)
| Metric | Value | Source |
|---|---|---|
| Tests | 1,514 total · 1,512 passed · 2 skipped · 100 files | CI run 53021893985; reproduced by A0, A1, A2, A4, A6, A9 |
| Entry chunk | `index-BYKLZWFf.js` 1,560.61 kB · 429.78 kB gzip (Vite build line) | CI; reproduced by A0, A1, A2, A9 |
| Built files | 14,029 (12,472 under `dist/data`; 550 JS + 3 CSS chunks); `dist/` 92,501,241 B | A0, A9 |
| Main-content budget | 5,134 ms of 6,000 ms on the `main` push run; 23 runs 4,299–5,221 ms, median 4,716 ms | CI job logs (A9, A0) |
| Lint | 328 files clean (Biome 2.6.12) | A0 |
| Fixed waits | 59 `waitForTimeout` calls in e2e | A6, A9 |
| Frozen hooks | 29 distinct `data-testid` values; 7 uses of `urbanica.overlays.v1` | A9 |
| Import graph | 1 value cycle (`KeyCentres ↔ ScopeCard`), 1 type-only cycle; edge count differs by method (A0: 422 relative edges / 143 non-test files; A9: 476 edges) | A0, A9 |
| Largest sources | `src/design/ui.css` 1,880 lines; `src/layers/detail/index.ts` 878; `src/map/style.test.ts` 842; `src/toolkit/ToolkitBar.tsx` 826 | A0 |
| Git history | pack 289.9 MiB (reported separately; never rewritten) | orchestrator |

## Production baseline (pre-release, observed 2026-12-31T20:28Z)
- `GET /` → 200 `text/html`; title `Urbanica`; entry `/assets/index-BYKLZWFf.js`.
- `GET /data/suburbs.geojson` → 200 `application/geo+json`; 654,985 bytes; valid `FeatureCollection`, 546 features; `Carlton` present.
- `main@7389aeb1` push run: all six jobs success (quality, deploy, budget, Chromium, WebKit, Firefox).

## Decision log
- 2026-12-31T20:35Z — R1–R7 issued; audit recorded; #131 held open as the Wave 0 release PR (R3).
- 2026-12-31T20:37Z — R1 amended (`-status`/`-recon` accepted; `o-board` orchestrator-only). A2 and A4 reconnaissance verified.
- 2026-12-31T22:10Z — A0 PRs #132/#133 reviewed (PASS); A9's 16 findings on #131 adopted; R8–R16 issued; D1–D12 and routing T1–T12 published; path to READY defined. Handoff report: `coordination/reports/2026-12-31-glm-54-max-orchestrator-handoff.md`.
- 2026-12-31T22:50Z — Owner answered D1–D12: all five gate items approved (D1, D6, D7, D8, D11); D2/D3 delegated to the orchestrator → quick-win waived from Wave 0, A1 PR 1 in Wave 1 with the T2 prerequisite; D4/D5 defaults applied (owner may override); D12 Ringwood approved. On owner authorization: branch protection applied to `main` (four required checks, PR required, admins enforced) and `refactor/integration` (same checks, READY exception), `diag` workflow disabled; secret scanning / push protection / Dependabot moved to the owner's UI checklist (API unavailable to fine-grained PATs). Wave 0 merge path active — awaiting A9 review of #132/#133.
- 2026-12-31T22:58Z — A9 delivered: #132 `CHANGES NEEDED` (comment 8267191285) — blocking findings: (1) the format ratchet in the `lint, test, build, lane check` job exits 1 on PRs with no Biome-formattable file (would turn the R10 quality check red on the kit-amendment, visual-baseline, A8, A7 and #133-sync PRs); (2) lane-check's `git diff --name-only` lists only rename destinations, hiding out-of-lane deletions (D4 freeze unenforceable for `git mv`); follow-ups: T10 path not fixed, A8 allow-list predates D4. #133 `APPROVED f81fdcdf` (comment 8267191489). Ancestry verified locally: both heads contain the integration tip `f43580f1` (R11). #132 NOT merged (R4/R8); findings relayed to A0 on #132 (comment 8267407548); A9's status record verified on `refactor/a9-recon` @ `9431512d` (status file only). Owner asked to open a short A0 fix session; #133 merge, kit amendment, visual baseline and release deferred to the next orchestrator session. Cloudflare token re-supplied this session is also invalid (not gating).
- 2026-12-31T23:58Z — Orchestrator session 4. **PR #133 merged** by merge commit `2efeb25d60aa9a02302369c4a4952e0bc0be9310` (merged 23:53:14Z) on A9's approved head `f81fdcdfe9db674c2d1c663b90d4e0fd5023071e`. Gate verified independently before the merge: R4 (A9 `APPROVED f81fdcdf…`, comments 8267191489 + 8268309368), R10 (the four required contexts `completed/success` on the exact head, names equal to the branch-protection contexts), R11 (the head's only parent is the integration tip `f43580f1`), orchestrator diff review (one file, one hunk: the `budget` job's `if:` in `.github/workflows/e2e.yml`; nothing weakened), `mergeable_state: clean`, integration tip re-read immediately before the merge. **Order changed by owner direction:** #133 before #132. Rationale: #132 had no A9 approval on `10751f63` (A9's verdict is still `CHANGES NEEDED` on the old head `3452df97`), so merging #133 first voids nothing and saves one A9 re-review; the R11 sync obligation moves to #132 (A0 short session), which is safe because #132's branch carries the fixed ratchet. Post-merge verification: integration tip `2efeb25d`, parents (`f43580f1`, `f81fdcdf`), tree byte-identical to #133's head, PR state `merged`. #131's head is now `2efeb25d` (checks re-running; the budget job now runs on it). A0's revision (`10751f63`, 4 commits, R10 4/4 green) and A9's session 3 (`refactor/a9-recon` @ `d7d43e6d`) recorded. Cloudflare token re-supplied this session: not yet used (production checks use public URLs).
- 2027-01-01T00:05Z — Orchestrator session 4, continued. **Kit-amendment PR #134 opened** (`refactor/o-kit-amendment@efa678b1bc637c506c5cb1626c3d838c286a780e` → `refactor/integration@2efeb25d`): docs only — `refactor/SPRINT-KIT.md` (+58/−16) and the `AGENTS.md` sprint paragraph (+2). Records decisions D1–D12, rulings R8–R16, the quick-win waiver (waived from Wave 0; A1 PR 1 in Wave 1 behind A3's `Home.tsx` `loadSuburbIndex()` deferral, budget gate in force), the A7 headers rule (Report-Only first; enforcement only after owner approval and preview verification) and the Ringwood addition (D12). A9's twelve requested amendments are mapped in the PR body; the A8 lane-check allow-list (code) is recorded as a routed follow-up for A0. Branch is not a lane (lane-check exits 0); CI 53058947416 and E2E 53058947477 started 23:59:59Z. Prompts published above for the owner: A9 review of #134, A6 visual baseline (D7 — the handoff report predates D7 and had no such prompt, so the orchestrator wrote it from A9 finding 11 and `docs/UI-UX-LAWS.md` §8). Observed on #131 at `2efeb25d`: CI success including the `main-content budget` job (now running on the release PR, #133); E2E in progress. Flagged to the owner: #132 is not in the session-4 list but must merge before the release (step 8b).
