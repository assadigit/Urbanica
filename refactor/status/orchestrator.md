# Urbanica Refactor Sprint — Orchestrator Board

Updated: 2026-12-31T22:10Z (UTC) — orchestrator: Wave 0 PRs reviewed; rulings R8–R16 issued; owner decisions D1–D12 pending
Integration branch: `refactor/integration` @ `f43580f164d2f78e9f4de6cb45bab2b016f93ba2` (unchanged since sprint setup)
Board branch: `refactor/o-board`
Baseline `main`: `7389aeb1b6efc081d31a3ce7e57ab759b09f50ca`
Release PR: #131 — https://github.com/assadigit/Urbanica/pull/131 (integration → main; the Wave 0 release PR, held open under R3)

## Phase
- [x] GitHub connection verified; orchestrator read-only capability audit complete (previous board revision).
- [x] Sprint kit seeded on integration; release PR #131 open; all applicable checks green on `f43580f1`.
- [x] A1–A9 read-only reconnaissance: all nine status branches verified (status/recon files only, no source changes).
- [x] A0 Wave 0 foundation implemented: PR #132 (lane-check sprint lanes + self-test, Biome format ratchet, CI steps) and PR #133 (optional budget gate on the release PR) — both green on exact heads.
- [x] Orchestrator independent review of #132 and #133: PASS (nothing weakened; self-test reproduced; sabotage probe rejected).
- [ ] A9 review of #132 and #133 (`APPROVED <full-head-sha>` or `CHANGES NEEDED`).
- [ ] Owner decisions D1–D12 (below).
- [ ] Merge #132, then sync/re-check/approve/merge #133 (or close it if D2 declines the gate).
- [ ] Kit-amendment PR applying the owner's decisions and R8–R16 (docs only), A9-reviewed.
- [ ] Wave 0 release: re-verify #131 on the integration tip, merge by merge commit, wait for `main` CI + E2E, verify production.
- [ ] Create `refactor/READY` on integration (R16), then launch Wave 1 with one prompt per agent.
- [ ] Wave 1 A1–A8 implementation and A9 reviews.
- [ ] Wave 2 A0 cross-area integration.
- [ ] Final release and metrics.

## Pull requests
| PR | Head → base | Checks on exact head | A9 | Orchestrator | Status |
|---|---|---|---|---|---|
| #131 release | `refactor/integration@f43580f1` → `main@7389aeb1` | quality ✅ · Chromium ✅ · WebKit ✅ · Firefox ✅ · deploy/budget skipped (PR) | `CHANGES NEEDED` (comment 8265241488) — non-gating for Wave 0 under kit §7; findings adopted below | held open (R3) | open, `clean` |
| #132 A0 Wave 0 foundation | `refactor/a0-wave0-foundation@3452df9795604500f396be08f337c67fb0019d5c` → integration | quality ✅ · Chromium ✅ · WebKit ✅ · Firefox ✅ (runs 53038672555, 53038672712) | **pending** | review PASS | awaiting A9 |
| #133 A0 budget on release PR | `refactor/a0-budget-release-pr@f81fdcdfe9db674c2d1c663b90d4e0fd5023071e` → integration | quality ✅ · Chromium ✅ · WebKit ✅ · Firefox ✅ · budget correctly skipped on this PR | **pending** | review PASS; merge recommended (D2) | awaiting A9; will need an integration sync after #132 merges (R11) |

## Agent state
| Agent | State | Branch @ SHA (verified) | Next |
|---|---|---|---|
| GLM-5.4 Max | Active | `refactor/o-board` (this board) | Merge #132 after A9 approval; then #133; then kit amendments; then release |
| A0 | Wave 0 PRs delivered; session closed | `refactor/a0-wave0-foundation` @ `3452df97` · `refactor/a0-budget-release-pr` @ `f81fdcdf` | After #132 merges: sync #133 with integration; address any A9 findings |
| A1 | Recon complete | `refactor/a1-status` @ `b2ec31f3` | Wait for READY; then PR 1 (MapLibre out of entry — see D2/D3) |
| A2 | Recon complete | `refactor/a2-status` @ `bbcef486` | Wait for READY |
| A3 | Recon complete | `refactor/a3-recon` @ `0baab4b8` | Wait for READY; owns the `KeyCentres ↔ ScopeCard` cycle (R9) and the `Home.tsx` index deferral (routing T2) |
| A4 | Recon complete | `refactor/a4-recon` @ `80cc8ee3` | Wait for READY |
| A5 | Recon complete | `refactor/a5-recon` @ `b0ec7c05` | Wait for READY |
| A6 | Recon complete | `refactor/a6-status` @ `6a12ea41` | Wait for READY; candidate for the visual baseline if D7 is approved |
| A7 | Recon complete | `refactor/a7-status` @ `bcdeb97e` | Wait for READY |
| A8 | Recon complete | `refactor/a8-recon` @ `5ad594a7` | Wait for READY; needs D4/D5 |
| A9 | Plan audit + #131 review delivered | `refactor/a9-recon` @ `752dd823` | **Review #132 and #133 now** (new session required) |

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

## Owner decisions needed (reply "accept all recommendations" or itemise)
| # | Decision | Orchestrator recommendation |
|---|---|---|
| D1 | Does the Wave 0 release PR (which now carries code) need A9 approval? (A9 finding 1) | **Yes** — require `APPROVED <head-sha>` on any release PR that carries code. |
| D2 | Wave 0 quick-win: `refactor/wave0/quick-win.patch` does not exist. Supply it, or waive it? | **Waive.** Move the change to Wave 1 as A1 PR 1 with tests and the budget gate. A1 showed the likely content (MapLibre reaches the entry via `src/map/tileProtocol.ts:22`; entry 429.78 → 156.14 KB gzip) and that it needs A3's `Home.tsx` index deferral to stay under 6 s (6,632 ms alone). Merging #133 first gives that change a pre-merge budget gate. |
| D3 | Is the MapLibre loading-order change an authorised behaviour-timing change? (A9 finding 4) | **Authorise for Wave 1**, conditional on #133 being merged first and A3's deferral landing before or with A1 PR 1. |
| D4 | Exact list of "legacy agent folders" A8 may archive (A9 finding 3; `AGENTS.md` says `orchestrator/`, `agents/`, `docs/prompts/` stay as they are). | **Wave 1:** A8 archives only zero-reference items (its Phase A.1) into the existing `docs/archive/`. `agents/`, `orchestrator/`, `docs/prompts/` and `.agent-workflow`/`coordination` stay frozen; moving them is a separate later decision. |
| D5 | A8: archive layout, and moving the three root packs (A8 requests). | Documents → `docs/archive/`; non-document packs → new `archive/packs/` via `git mv`; confirm the attractions pack is not in active use first. |
| D6 | Test-count floor: `npm test` uses `--passWithNoTests` with no count assertion (A9 finding 10). | **Approve.** Remove `--passWithNoTests` (A0, `package.json`) and add a floor assertion of 1,514 total / 1,512 passed / 2 skipped (A6) as one Wave 1 PR; the floor is raised, never lowered. |
| D7 | Visual baseline before READY: there are 0 screenshot assertions, so A9 cannot compare before/after (A9 finding 11). | **Approve as a Wave 0 add-on PR by A6** (owner of `tests/`, `playwright.config.ts`): capture the `docs/UI-UX-LAWS.md` §8 views on all six Playwright projects at the Wave 0 release candidate and commit the snapshots. |
| D8 | `deploy` runs after `quality` alone; E2E and budget are measured after production has changed (A9 finding 14). | **Approve for A7's first Wave 1 PR:** deploy waits for all quality and browser checks and the budget. |
| D9 | Repository settings (owner-only): branch protection requiring the R10 checks on `main` and `refactor/integration`; secret scanning + push protection; Dependabot; disable the orphaned `diag` workflow (A9 finding 15; A7 request). | **Enable all four.** Until then every gate is discipline-only. |
| D10 | Rotate the two GitHub PATs (admin-scoped, pasted into agent prompts; A9/A7/A8 request). | **Rotate after Wave 0 release**, issuing the new token only to the orchestrator and agents that must push. |
| D11 | A6: add a type-check gate for `tests/` and `scripts/e2e/` (146 errors today; needs A0 + A7 wiring). | **Approve** as an A6 PR after its PR 2; fixing the 146 errors must not weaken existing tests. |
| D12 | A6: the "six test places" gate visits five; add Ringwood? (product decision) | Owner's call; no recommendation. |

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
1. **Owner:** settle D1–D12.
2. **A9 (new session):** review #132 and #133 on their current heads.
3. **Orchestrator:** merge #132 by merge commit after `APPROVED 3452df9795604500f396be08f337c67fb0019d5c`.
4. **A0 (short session):** merge integration into `refactor/a0-budget-release-pr`, push, let checks run.
5. **A9:** approve the new #133 head; **orchestrator:** merge #133 (or close it if D2 declines the gate).
6. **Orchestrator:** open the kit-amendment PR (docs only: `refactor/SPRINT-KIT.md` and the `AGENTS.md` sprint paragraph) recording D1–D12 and R8–R16; A9 reviews; orchestrator merges.
7. **If D7 is approved:** A6 captures the visual baseline in a Wave 0 add-on PR; A9 reviews; orchestrator merges.
8. **Orchestrator:** confirm every required check (R10) is green on #131's new head, apply D1, merge #131 by merge commit, run R12 and the kit §7 production checks.
9. **Orchestrator:** create `refactor/READY` (R16) and publish one launch prompt per agent on this board.

## Current blockers / cautions
- **Blocker:** #132 and #133 cannot merge until A9 reviews them (R8). A9's session has ended; a new A9 session is required.
- **Blocker:** owner decisions D1–D12 gate the kit amendments and the launch prompts.
- **Risk:** `main` is unprotected (D9). Nothing on GitHub prevents a direct push or a premature merge.
- **Risk:** integration advances on every merge; every other open PR then needs a sync commit and fresh checks (R11). Keep lane PRs small and sequential.
- **Credentials:** the Cloudflare API token is invalid (not gating). Both GitHub PATs are owner-admin (D10).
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
