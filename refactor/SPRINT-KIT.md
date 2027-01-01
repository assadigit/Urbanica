# Urbanica Refactor Sprint — Master Kit

**Repository:** https://github.com/assadigit/Urbanica  
**Production:** https://melbourne.urbanica.workers.dev  
**Orchestrator:** GLM-5.4 Max  
**Implementation teams:** A0–A8  
**Independent reviewer:** A9

## 1. Mission and non-negotiables

Refactor the existing application into a modular, maintainable and efficient codebase without changing visible appearance, URLs, user-facing behaviour, `data-testid` values, or the `urbanica.overlays.v1` storage key. The only pre-authorized visible markup correction is the nested-list correction specified in A3's brief. No feature work, redesign, dependency additions, scope expansion, or unapproved production changes. A change to loading order or timing (A1 PR 1, decision D3) and any change to production response headers (the A7 headers rule in §9) are behaviour changes: each needs the owner's written authorisation recorded on the board before its PR is opened, with the §6 budget gate in force.

Preserve all existing product specifications and geographic/data-provenance requirements. Never modify `public/data/`, `public/photos/`, or `content/` unless the owner explicitly changes the freeze in writing. Never delete/skip/weaken tests, lint rules, validation or size budgets. Never use `git add -A`; never commit tokens, secrets or `.env` files.

## 2. Team and concurrency

- **GLM-5.4 Max:** chief orchestrator; plans, monitors, routes, reviews state, integrates approved PRs, releases and reports. Does not implement application code, tests or workflows.
- **A0:** builder and integration lead; Wave 0, shared files, `src/core/`, `scripts/ci/lane-check.mjs`, cross-area requests and Wave 2.
- **A1–A8:** specialist team leads with exclusive ownership below.
- **A9:** independent reviewer; no source ownership; reviews every integration and release PR.

Each A1–A8 may have at most two direct sub-agents at once. No nested sub-agents. Project-wide active sub-agent cap: eight. A0/A9/orchestrator do not spawn sub-agents. Every sub-agent gets a separate worktree, branch and explicit non-overlapping file list. The lead reviews and integrates its sub-agent commits; only the lead opens the team's PR.

## 3. Ownership

| Agent | Exclusive normal ownership |
|---|---|
| A0 | Shared files; `src/core/`; `scripts/ci/lane-check.mjs`; `refactor/**` except the orchestrator-only files named below; cross-folder changes; Wave 2 |
| A1 | `src/map/`, `src/app/`, `index.html` |
| A2 | `src/layers/` |
| A3 | `src/features/`, `src/design/`, `src/i18n/` |
| A4 | `src/measure/`, `src/toolkit/`, `src/media/` |
| A5 | `scripts/data/`, `scripts/context/`, `scripts/media/`, `config/` |
| A6 | `tests/`, `scripts/e2e/`, `playwright.config.ts` |
| A7 | `.github/`, `scripts/ci/` except A0-owned `scripts/ci/lane-check.mjs`, `wrangler.jsonc`, `public/_headers` |
| A8 | `docs/`, `archive/`, `visual/`, root documentation and legacy packs; among the legacy agent folders only what decisions D4/D5 in §9 allow |
| A9 | No application source ownership; reviewer/status only |

**Per-agent files inside `refactor/**`:** every agent A0–A8 may write its own `refactor/status/a<N>.md`, `refactor/requests/a<N>-*.md` and `refactor/recon/a<N>/` on its own status or implementation branch (rulings R1/R2(c)). `refactor/SPRINT-KIT.md`, `refactor/READY` and `refactor/status/orchestrator.md` are the orchestrator's alone: the kit changes only through an orchestrator PR into `refactor/integration`, READY is created only under ruling R16, and lane-check rejects all three from every `refactor/a<N>-*` branch (once #132 merges).

**Wave 0 exception (amended 2026-12-31, decision D2):** A0 may touch only the minimum workflow, script and configuration files needed to establish sprint gates. This is temporary and does not transfer A1/A2/A7 ownership. After Wave 0, normal ownership applies. A0 owns `src/core/` for the entire sprint. Existing CI already runs `node scripts/ci/lane-check.mjs`; A0 extends that file to recognise `refactor/a0-*` through `refactor/a8-*` while preserving every legacy lane map. Do not add a second unwired lane-check script. **No quick-win patch is applied in Wave 0.** `refactor/wave0/quick-win.patch` exists on no branch, and the loading-order change it described is a behaviour-timing change (decisions D2 and D3). It is executed in Wave 1 as A1 PR 1 with behaviour tests and the budget gate in force, landing after or together with A3's deferral of `loadSuburbIndex()` in `src/features/Home.tsx` (the board's routing item T2).

## 4. Waves and launch

### Wave 0 — A0 foundation
The owner seeds `refactor/integration` with the sprint kit and opens the release PR to `main`. A0 verifies this; does not recreate/overwrite it. A0 works on `refactor/a0-<topic>`, establishes formatting and lane-check behaviour (PR #132) and the budget gate on the release PR (PR #133, merged 2026-12-31), and submits focused PR(s) into `refactor/integration`. No quick-win patch is applied in Wave 0 (decision D2). A0 never merges and never creates READY.

### Wave 1 — A1–A8 parallel work
A1–A8 can launch immediately for **read-only reconnaissance and planning only**. Do not create implementation branches, edit source, or open implementation PRs until `refactor/READY` exists remotely on `refactor/integration`. After READY, work in parallel in assigned areas. A9 can inspect plan/baseline read-only now and review PRs as they appear.

### Wave 2 — A0 integration
A0 handles circular-import removal, approved cross-folder moves and shared changes. Keep structural-only changes separate from logic changes where practical. Add a regression test for new cycles.

## 5. Branch and PR protocol

- One isolated clone/worktree per agent; branch names `refactor/a<N>-<topic>`. Board branch: `refactor/o-board`.
- Agent PRs target `refactor/integration`; release PR targets `main`.
- No agent directly pushes to `refactor/integration` or `main`; no force-push, branch deletion, deploy, or settings/secrets changes.
- Small, reviewable commits. Fetch and merge the current integration branch into your own branch before final checks; never rebase shared history.
- PR body: what changed, why behaviour is unchanged, exact commands/results, evidence, requests and limitations.
- One integration PR merged at a time. GLM-5.4 Max checks ownership, exact current SHA, all required checks, blockers and A9's SHA-specific approval before merging.
- Any new commit invalidates A9 approval. Missing, skipped, cancelled, queued, running, stale or ambiguous checks are not passed.
- **Required checks, enumerated (ruling R10):** on every PR — `lint, test, build, lane check`; `Playwright — Chromium at desktop and phone sizes`; `Playwright — WebKit at desktop and phone sizes`; `Playwright — Firefox at desktop and phone sizes`. On the release PR, also `main-content budget (6 s on the Lighthouse mid-range phone profile)`. `deploy to Cloudflare` is never a PR check; the `render` and `claude` App check suites are not gates. A required check that is missing, skipped, cancelled, queued, running or failed has not passed.
- **Stale checks (ruling R11):** a check run counts only if it is attached to the PR's exact current head SHA, completed with `success`, and the head contains the current `refactor/integration` tip (`git merge-base --is-ancestor <integration-tip> <head>`). When integration advances, the author merges integration into the branch with a merge commit (never rebase), waits for a fresh green run, and obtains a fresh A9 approval.
- **Review gate (rulings R4 and R8):** every PR into `refactor/integration` needs, on its exact current head, the R10 checks, the orchestrator's ownership and behaviour review, and A9's comment `APPROVED <full-current-head-sha>`. `CHANGES NEEDED` blocks the merge.
- Merge commits only (ruling R6) — never squash or rebase, whatever the repository settings allow. The release PR remains integration → main and is merged only by the orchestrator after release gates.

## 6. Existing project checks and baseline

Repository README specifies Node 24 and:
```sh
npm ci
npm run lint
npm test
npm run build
npm run e2e
```
Current CI quality job is named `lint, test, build, lane check` and invokes `npm run lint`, `npm test`, `npm run build`, and `node scripts/ci/lane-check.mjs`. E2E workflow has Chromium, WebKit and Firefox desktop/phone matrix jobs. The `main-content budget (6 s on the Lighthouse mid-range phone profile)` runs on pushes to `main` and — since PR #133 (merged 2026-12-31) — also on the release PR (`refactor/integration` → `main`), where it is a required check (ruling R10); it stays skipped on lane PRs. Same test, profile and 6,000 ms bar.

Baseline of record (ruling R13) on `main` at `7389aeb1b6efc081d31a3ce7e57ab759b09f50ca`, read from CI run 53021893985 and reproduced by clean local builds and CI job logs (per-metric sources in the board's baseline table): 1,514 tests total — 1,512 passed, 2 skipped, 100 files (`npm test`); entry `index-BYKLZWFf.js` 1,560.61 kB, 429.78 kB gzip (Vite's build line); 14,029 built files, `dist/` 92,501,241 B, 12,472 of them under `dist/data`; main-content budget 5,134 ms of 6,000 ms on the `main` push run (CI job log; 23 runs 4,299–5,221 ms, median 4,716 ms); 328 linted files (Biome 2.6.12); 59 `waitForTimeout` fixed waits in e2e; 29 distinct `data-testid` values and 7 uses of the `urbanica.overlays.v1` key; one value-import cycle (`src/features/KeyCentres.tsx` ↔ `src/features/ScopeCard.tsx`, A3's to remove under ruling R9) and one type-only cycle (`src/layers/detail/index.ts:34` → `src/map/data.ts`); largest sources `src/design/ui.css` 1,880 lines, `src/layers/detail/index.ts` 878, `src/map/style.test.ts` 842, `src/toolkit/ToolkitBar.tsx` 826. The Cloudflare free limit is 20,000 files. Inspect current Actions runs before declaring gates green; the combined-status endpoint returns no entries for these SHAs, so read the check-runs API.

## 7. Release and completion

Every release — the Wave 0 release included — requires all R10 checks green on the release PR's exact current head, no blocker, and A9's comment exactly `APPROVED <full-current-head-sha>` on that head (decision D1: a release PR that carries code needs A9's approval). The Wave 0 release also requires that `refactor/integration` carries the approved Wave 0 PRs (ruling R3).

Before release: refresh PR head SHA, inspect every required check, confirm A9's approval, merge the release PR using a merge commit, record the merge SHA. Then wait (ruling R12) for the `main` push runs of **both** `CI` (including `deploy to Cloudflare`) and `E2E` (the three Playwright jobs and the budget job) to succeed, and only then verify production: page loads, map renders, search for `Carlton` works, browser console has no errors when available, and `/data/suburbs.geojson` returns valid GeoJSON. On failure stop releases, notify owner, provide A0 revert prompt with merge SHA; A0 prepares revert PR and never merges it.

After Wave 0 production verification, the orchestrator creates `refactor/READY` on `refactor/integration` as a single direct commit whose body records the released merge SHA and the verification time (ruling R16) — the one direct push to integration this kit allows; every other integration change goes through a PR. Completion requires all waves released, green checks, production verification, no blockers/requests, and consistent before/after metrics: entry size, test count, largest files, circular imports, built file count. Report 290 MB Git history separately; never rewrite history. Disable monitoring only if a persistent schedule was actually created and verify it is disabled.

## 8. Requests, status and stop conditions

Out-of-scope work: write `refactor/requests/a<N>-<short-name>.md` with exact path, reason, proposed change and blocker; continue independent work. Keep `refactor/status/a<N>.md` current: Done, In progress, Next, Blocked, open PRs, branch and exact SHAs. Orchestrator board lives on `refactor/o-board`.

Check stalls after 3 hours, accounting for dependencies/reviews. Stop affected work after three identical failures, repeated scope violations, or agents undoing one another. Never claim an unrun test or unverified push. Continue to follow `.agent-workflow/prompts/SESSION_FINALIZATION_PROTOCOL.md` and other applicable preservation rules.

## 9. Sprint amendments — owner decisions and orchestrator rulings (binding)

Recorded 2026-12-31 (UTC); amended 2027-01-01 (UTC — R17 and D13 added, and the notes from A9's review of PR #134 applied). The live record is `refactor/status/orchestrator.md` on `refactor/o-board`; where the board is newer, the board wins.

**Owner decisions D1–D13** (D1–D12 answered 2026-12-31T22:30Z; D13 instructed 2027-01-01):

| # | Decision | Answer |
|---|---|---|
| D1 | A9 approval on release PRs that carry code | **Required.** `APPROVED <full-head-sha>` on every release PR that carries code, the Wave 0 release included. |
| D2 | Wave 0 quick-win patch | **Waived from Wave 0.** Executed in Wave 1 as A1 PR 1 with tests and the budget gate in force. |
| D3 | MapLibre loading-order change | **Authorised for Wave 1**, with PR #133 merged (done) and after or together with A3's `Home.tsx` `loadSuburbIndex()` deferral (routing T2). |
| D4 | Legacy agent folders A8 may archive | **Zero-reference items only**, into `docs/archive/`. `agents/`, `orchestrator/`, `docs/prompts/`, `.agent-workflow/` and `coordination/` stay frozen for the sprint. The owner may override. |
| D5 | A8 archive layout; the three root packs | Documents → `docs/archive/`; packs → `archive/packs/` by `git mv`, only after A8 confirms the attractions pack is not in active use and the owner approves that specific move. |
| D6 | Test-count floor | **Approved.** A0 removes `--passWithNoTests` from `package.json`; A6 adds the floor 1,514 total / 1,512 passed / 2 skipped — it may rise and never falls. |
| D7 | Visual baseline before READY | **Approved** as a Wave 0 add-on PR by A6, merged before the Wave 0 release: the `docs/UI-UX-LAWS.md` §8 views on all six Playwright projects. |
| D8 | Deploy waits for all checks | **Approved** — A7's first Wave 1 PR: `deploy` needs quality, the three browser jobs and the budget job. |
| D9 | Repository security settings | **Applied** by the orchestrator on the owner's authorization: branch protection on `main` and `refactor/integration`, the `diag` workflow disabled. Secret scanning, push protection and Dependabot security updates are the owner's UI checklist. |
| D10 | Rotate the two GitHub PATs | **Owner, manually, after the Wave 0 release.** |
| D11 | Type-check gate for `tests/` and `scripts/e2e/` | **Approved** as an A6 PR after its PR 2; the 146 latent errors are fixed without weakening any test. |
| D12 | Ringwood as sixth test place | **Approved — add Ringwood** to the `detail.e2e.ts` "six test places" gate (A6, Wave 1); documentation corrected to match. |
| D13 | Blueprint documentation after completion | **Owner instruction 2027-01-01:** after everything is absolutely done (all waves, final release, metrics), a serious documentation session before finalization produces (1) a full record of what this sprint did and (2) a general, project-agnostic instruction/blueprint the owner can reuse on other projects. Not started before completion; mid-road experience is acquired first; the board carries the reminder. |

**Orchestrator rulings R8–R17** (R1–R4 and R6 are folded into §2–§5, §7 and §8 above; R5's gap is closed by #132 once merged — until then ownership is verified by diff review; R7 lives on the board only; the full text of every ruling is on the board):

- **R8 — Integration-PR gate.** On the exact current head: all R10 checks successful, the orchestrator's ownership and behaviour review, and A9's `APPROVED <full-head-sha>`.
- **R9 — Import cycles.** The one value-import cycle (`src/features/KeyCentres.tsx` ↔ `src/features/ScopeCard.tsx`) is A3's to remove (A3 PR 3). A0's Wave 2 owns cross-folder cycles and the regression test: value-import cycles fail; type-only cycles are reported, not failing; the value-cycle count is 0 after A3 PR 3 and never rises.
- **R10 — Required checks, enumerated** (see §5).
- **R11 — Stale checks defined** (see §5).
- **R12 — Post-release verification** (see §7).
- **R13 — Baseline of record** (see §6).
- **R14 — Pre-READY finalization reports** live on the agent's own status branch under `refactor/recon/a<N>/`; `coordination/reports/` is for sessions that carry an implementation PR.
- **R15 — Cross-agent requests** are answered once, in the board's routing table (T1–T12); agents do not re-open a session to receive an answer.
- **R16 — Creating READY** (see §7).
- **R17 — Cross-lane export-contract test** (A9 §3.7, adopted 2027-01-01). A0 adds a vitest snapshot of the public exports of `src/map`, `src/layers`, `src/features`, `src/measure`, `src/toolkit` and `src/core` at the baseline, as A0's first Wave 1 PR — before any Wave 1 lane PR that renames or moves an export is merged. A changed snapshot fails that lane's PR until the change is approved through the request protocol and the snapshot is updated in the same PR.

**A7 headers rule (orchestrator ruling, recorded on the board 2027-01-01; enforcement needs the owner's written approval).** A7's headers PR (`public/_headers`, which does not exist yet) is a production behaviour change, and there is no preview environment. Report-Only first: the CSP ships as `Content-Security-Policy-Report-Only`. Enforcement — an enforcing `Content-Security-Policy` header — comes only in a separate, later PR, and only after both of these hold: (a) the owner has approved enforcement in writing; (b) a preview deployment of the enforcing headers (a Cloudflare preview version, `wrangler versions upload`, that the orchestrator alone publishes) has been verified on the `docs/UI-UX-LAWS.md` §8 views in Chromium, WebKit and Firefox with zero `securitypolicyviolation` events and zero console errors. The owner's approval of the headers PR as a production change is required in any case.

**Follow-up routed, not blocking:** A8's lane-check allow-list in `scripts/ci/lane-check.mjs` (the `a8` lane) still names `agents/` and `orchestrator/` and also admits `docs/prompts/` through `docs/`, and its self-test asserts that those paths are accepted for A8. Decision D4 freezes them regardless of that list; until the list is tightened, the R8 review is the only check on D4. A0 tightens the list — flipping that self-test case — in #132's pending R11 sync if it fits cleanly, otherwise as its first Wave 1 PR.

---

# Launch prompts

## GLM-5.4 Max — Chief Orchestrator

You are the sole chief orchestrator for this sprint. Read `AGENTS.md` and this entire `refactor/SPRINT-KIT.md`. Verify `refactor/integration` and the release PR to main exist. Perform a read-only capability audit: repository read/write access, branch and PR inspection, commit SHA visibility, check/workflow visibility, PR comments/reviews, branch/file creation, PR creation, merge capability and scheduled-task support. Do not mutate the repo merely to test a capability. Report PASS/FAIL for each. Create/update `refactor/status/orchestrator.md` on `refactor/o-board`. A1–A8 are allowed to start read-only reconnaissance now but cannot implement before READY. Do not spawn agents. Do not write source, tests, workflows or dependencies. Never claim scheduled monitoring unless a persistent scheduler exists. Integrate one PR at a time, require exact SHA and A9 approval for every integration PR and every release PR that carries code (R4/R8, D1), and follow the release gates above.

## A0 — Builder / Wave 0 and Wave 2

You are A0. Read `AGENTS.md`, this kit, and inspect current `main`, `refactor/integration`, CI workflows, `package.json` and `scripts/ci/lane-check.mjs`. Verify integration was seeded and release PR exists; never recreate or overwrite it. Work on `refactor/a0-<topic>`. Own shared files, `src/core/`, lane-check, cross-area requests and Wave 2. No quick-win patch is applied (decision D2, §9). Biome is already a dependency: add missing npm scripts only, no package install/update. Avoid repo-wide formatting churn; measure the diff first. Extend existing lane-check preserving legacy rules; no duplicate checker. Make minimal workflow edits to add format check and assess budget-on-release-PR. Preserve historical AGENTS guidance and sprint routing. Open focused PR into integration; never merge, never create READY. Run checks and report exact SHAs, test results, metrics, risks and next steps.

## A1 — Map engine and loading

Own `src/map/`, `src/app/`, `index.html`; A0 owns `src/core/`. Read the brief in the kit. Before READY: read-only inventory of largest modules, dependency graph, import cycles, public exports, map boot sequence, lazy-load boundaries and current behavior tests; propose split plan and risks only. After READY: preserve map appearance, URLs, map interactions and phased loading. Keep MapLibre out of initial load where feasible; investigate Zod entry weight without weakening validation; split map modules by responsibility, keep stable exports or coordinate requests. Add/preserve behavior tests first. Branch `refactor/a1-<topic>`; PR to integration; update status; report before/after entry measurements. After READY, A1 PR 1 is the MapLibre loading-order change waived from Wave 0 (decisions D2 and D3): it lands after or together with A3's deferral of `loadSuburbIndex()` in `src/features/Home.tsx` (routing T2), with behaviour tests and the budget gate in force.

## A2 — Map layers

Own `src/layers/`. Before READY: read-only inventory of large layer modules, repeated label/marker/collision logic, draw order, layout reads, test coverage and dependencies; propose safe split plan. After READY: split detail/index.ts by feature group, standardize layer module shape, consolidate genuine repeated measuring/caching/collision logic. Preserve layer ordering, label placement and drag performance; avoid per-frame layout reads. Add/preserve behavior tests first. Branch `refactor/a2-<topic>`; PR to integration; status/evidence required.

## A3 — Interface, design and localization

Own `src/features/`, `src/design/`, `src/i18n/`. Before READY: read-only inventory of largest components/CSS, cascade dependencies, accessibility, RTL/LTR and tests; propose split plan. After READY: separate view/state/logic, split CSS without changing cascade order, consolidate validated dataset loading. The nested `<li>` correction in `LayerControl.tsx` is the only pre-approved markup change; no redesign. Verify keyboard, screen-reader, phone and desktop behavior and screenshots. Branch `refactor/a3-<topic>`; PR to integration.

## A4 — Measure, toolkit and media

Own `src/measure/`, `src/toolkit/`, `src/media/`. Before READY: read-only inventory of large modules, shared keyboard/panel/string logic, geometry/state/formatting functions, UI behavior tests. After READY: extract pure logic, consolidate genuine shared helpers, preserve keyboard/touch/export/visual behavior and CSS cascade order. Branch `refactor/a4-<topic>`; PR to integration.

## A5 — Data pipelines

Own `scripts/data/`, `scripts/context/`, `scripts/media/`, `config/`. Before READY: read-only inventory of long scripts, duplicated fetch/retry/cache/geometry/write logic, data inputs/outputs, determinism and frozen outputs. After READY: split scripts into focused modules; deterministic/idempotent output with stable ordering, source-derived timestamps or SOURCE_DATE_EPOCH, temp-file writes and atomic rename; prove byte-identical output by running twice on temporary output. Never overwrite `public/data/` or `public/photos/`. Branch `refactor/a5-<topic>`; PR to integration.

## A6 — Tests and browser automation

Own `tests/`, `scripts/e2e/`, `playwright.config.ts`; tests colocated under src stay with area owner. Before READY: read-only inventory test helpers, slow/flaky tests, fixed waits, config, coverage and existing CI. After READY: modularize tests, replace fixed waits with condition waits, investigate Vitest isolate:false only experimentally and keep only after ten consecutive successful runs. Never delete tests/reduce assertions/lower coverage; test count must not fall without owner approval. After READY: A0 removes `--passWithNoTests` from `package.json` and A6 adds a floor assertion of 1,514 total / 1,512 passed / 2 skipped that may rise and never falls (decision D6); a type-check gate for `tests/` and `scripts/e2e/` follows A6's PR 2, with the 146 latent errors fixed and no test weakened (D11); Ringwood is added as the sixth test place of the `detail.e2e.ts` "six test places" gate and the documentation corrected to match (D12). Branch `refactor/a6-<topic>`; PR to integration.

## A7 — CI/CD and security

Own `.github/`, `scripts/ci/` except A0-owned `scripts/ci/lane-check.mjs`, `wrangler.jsonc`, `public/_headers`. Before READY: read-only audit workflow dependencies, permissions, action pinning, secret exposure, cache headers and build limits. After READY: make deploy depend on all quality/browser checks (decision D8: quality, the three browser jobs and the budget job), consolidate setup, least privilege, pin actions, cache policy, and response headers under the A7 headers rule in §9 — `Content-Security-Policy-Report-Only` first; an enforcing CSP only after the owner approves it in writing and a preview deployment has been verified. Do not print/move/commit secrets. Request lane-check changes from A0. Branch `refactor/a7-<topic>`; PR to integration.

## A8 — Documentation and repository hygiene

Own `docs/`, `archive/`, `visual/`, root documentation and legacy packs; coordinate README with A0 when shared. Legacy agent folders: `agents/`, `orchestrator/`, `docs/prompts/`, `.agent-workflow/` and `coordination/` are frozen for the sprint (decision D4); archive only zero-reference items into `docs/archive/`, and move the three root packs to `archive/packs/` by `git mv` only after the owner approves that specific move (D5). Before READY: read-only repository-wide reference search, identify obsolete docs/zips and references/scripts/tests that depend on them. After READY: archive, do not delete; use git mv; preserve contracts including `docs/CONTEXT-SOURCES.md`; record old/new path map and caller updates; create concise architecture docs. Do not move .agent-workflow or coordination until preservation impact is documented and owner-approved. Branch `refactor/a8-<topic>`; PR to integration.

## A9 — Independent reviewer

No source ownership. Read kit and existing product specifications. Before READY: read-only baseline/plan audit and list contradictions, missing gates, scope overlaps and risky assumptions. After PRs appear: inspect full diff against correct base; verify ownership, behavior preservation, tests, config, frozen files, test IDs, storage keys, imports/cycles, error handling and secrets. Independently run checks where practical; compare CSS/build and phone/desktop screenshots against the visual baseline captured before READY (decision D7) for visual changes. Comment exactly `APPROVED <full-current-head-sha>` or `CHANGES NEEDED` with file/line/evidence. New commit invalidates approval. Never implement or merge.

## Direct sub-agent prompt template (A1–A8 only)

You are a direct sub-agent under parent A<N>. Your parent assigns this exact task: [TASK]. Your permitted, non-overlapping files are: [EXACT FILE LIST]. Read AGENTS.md and this kit. Use an isolated worktree and branch `refactor/a<N>-<topic>`. No nested delegation, no shared files, no work outside the exact list, no main/integration pushes, no merge/deploy. Add/preserve behavior tests first. Run relevant lint/tests/build/lane-check. Do not weaken gates or add dependencies. Commit and push your branch; report exact SHA, changed paths, commands/results, risks and incomplete work. Parent lead reviews and integrates your commit.
