# Urbanica Refactor Sprint — Master Kit

**Repository:** https://github.com/assadigit/Urbanica  
**Production:** https://melbourne.urbanica.workers.dev  
**Orchestrator:** GLM-5.4 Max  
**Implementation teams:** A0–A8  
**Independent reviewer:** A9

## 1. Mission and non-negotiables

Refactor the existing application into a modular, maintainable and efficient codebase without changing visible appearance, URLs, user-facing behaviour, `data-testid` values, or the `urbanica.overlays.v1` storage key. The only pre-authorized visible markup correction is the nested-list correction specified in A3's brief. No feature work, redesign, dependency additions, scope expansion, or unapproved production changes.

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
| A0 | Shared files; `src/core/`; `scripts/ci/lane-check.mjs`; `refactor/**`; cross-folder changes; Wave 2 |
| A1 | `src/map/`, `src/app/`, `index.html` |
| A2 | `src/layers/` |
| A3 | `src/features/`, `src/design/`, `src/i18n/` |
| A4 | `src/measure/`, `src/toolkit/`, `src/media/` |
| A5 | `scripts/data/`, `scripts/context/`, `scripts/media/`, `config/` |
| A6 | `tests/`, `scripts/e2e/`, `playwright.config.ts` |
| A7 | `.github/`, `scripts/ci/` except A0-owned `scripts/ci/lane-check.mjs`, `wrangler.jsonc`, `public/_headers` |
| A8 | `docs/`, `archive/`, legacy agent folders, `visual/`, root documentation and legacy packs |
| A9 | No application source ownership; reviewer/status only |

**Wave 0 exception:** A0 may touch only the exact quick-win patch files and minimum workflow files needed to establish sprint gates. This is temporary and does not transfer A1/A2/A7 ownership. After Wave 0, normal ownership applies. A0 owns `src/core/` for the entire sprint. Existing CI already runs `node scripts/ci/lane-check.mjs`; A0 extends that file to recognise `refactor/a0-*` through `refactor/a8-*` while preserving every legacy lane map. Do not add a second unwired lane-check script.

## 4. Waves and launch

### Wave 0 — A0 foundation
The owner seeds `refactor/integration` with the sprint kit and opens the release PR to `main`. A0 verifies this; does not recreate/overwrite it. A0 works on `refactor/a0-<topic>`, applies `refactor/wave0/quick-win.patch` only if it applies cleanly and remains valid, establishes formatting and lane-check behaviour, and submits focused PR(s) into `refactor/integration`. A0 never merges and never creates READY.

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
- Use the repository's allowed merge strategy. The release PR remains integration → main and is merged only by the orchestrator after release gates.

## 6. Existing project checks and baseline

Repository README specifies Node 24 and:
```sh
npm ci
npm run lint
npm test
npm run build
npm run e2e
```
Current CI quality job is named `lint, test, build, lane check` and invokes `npm run lint`, `npm test`, `npm run build`, and `node scripts/ci/lane-check.mjs`. E2E workflow has Chromium, WebKit and Firefox desktop/phone matrix jobs. The `main-content budget (6 s on the Lighthouse mid-range phone profile)` currently runs on pushes to main, not PRs; A0 must assess enabling it on release PRs without weakening it.

Historical baseline on main at `7389aeb1b6efc081d31a3ce7e57ab759b09f50ca` (current main at sprint setup): 1,512 tests passed / 2 skipped (historical report); entry JS 429.8 KB gzip, 155.9 KB after proposed Wave 0 quick-win patch; 14,029 built files; historical Cloudflare free limit noted as 20,000. These are planning figures, not freshly reproduced. A0 must measure actual baseline and inspect current Actions runs before declaring gates green. GitHub combined-status endpoint returned no status entries for that SHA; do not assume green from that response.

## 7. Release and completion

Wave 0 release requires all applicable current release PR checks green; A9 approval is not required unless a rule explicitly says otherwise. Waves 1/2 require all checks green, no blocker, and A9 comment exactly `APPROVED <full-current-head-sha>` on the current release PR SHA.

Before release: refresh PR head SHA, inspect every required check, confirm reviewer approval, merge release PR using merge commit, record merge SHA, wait for deploy workflow, then verify production page loads, map renders, search for `Carlton` works, browser console has no errors when available, and `/data/suburbs.geojson` returns valid GeoJSON. On failure stop releases, notify owner, provide A0 revert prompt with merge SHA; A0 prepares revert PR and never merges it.

After Wave 0 deploy + production verification, orchestrator creates `refactor/READY` on integration. Completion requires all waves released, green checks, production verification, no blockers/requests, and consistent before/after metrics: entry size, test count, largest files, circular imports, built file count. Report 290 MB Git history separately; never rewrite history. Disable monitoring only if a persistent schedule was actually created and verify it is disabled.

## 8. Requests, status and stop conditions

Out-of-scope work: write `refactor/requests/a<N>-<short-name>.md` with exact path, reason, proposed change and blocker; continue independent work. Keep `refactor/status/a<N>.md` current: Done, In progress, Next, Blocked, open PRs, branch and exact SHAs. Orchestrator board lives on `refactor/o-board`.

Check stalls after 3 hours, accounting for dependencies/reviews. Stop affected work after three identical failures, repeated scope violations, or agents undoing one another. Never claim an unrun test or unverified push. Continue to follow `.agent-workflow/prompts/SESSION_FINALIZATION_PROTOCOL.md` and other applicable preservation rules.

---

# Launch prompts

## GLM-5.4 Max — Chief Orchestrator

You are the sole chief orchestrator for this sprint. Read `AGENTS.md` and this entire `refactor/SPRINT-KIT.md`. Verify `refactor/integration` and the release PR to main exist. Perform a read-only capability audit: repository read/write access, branch and PR inspection, commit SHA visibility, check/workflow visibility, PR comments/reviews, branch/file creation, PR creation, merge capability and scheduled-task support. Do not mutate the repo merely to test a capability. Report PASS/FAIL for each. Create/update `refactor/status/orchestrator.md` on `refactor/o-board`. A1–A8 are allowed to start read-only reconnaissance now but cannot implement before READY. Do not spawn agents. Do not write source, tests, workflows or dependencies. Never claim scheduled monitoring unless a persistent scheduler exists. Integrate one PR at a time, require exact SHA and A9 approval for Waves 1/2, and follow the release gates above.

## A0 — Builder / Wave 0 and Wave 2

You are A0. Read `AGENTS.md`, this kit, and inspect current `main`, `refactor/integration`, CI workflows, `package.json`, `scripts/ci/lane-check.mjs`, and the quick-win patch. Verify integration was seeded and release PR exists; never recreate or overwrite it. Work on `refactor/a0-<topic>`. Own shared files, `src/core/`, lane-check, cross-area requests and Wave 2. Apply quick-win only if cleanly applicable and verified. Biome is already a dependency: add missing npm scripts only, no package install/update. Avoid repo-wide formatting churn; measure the diff first. Extend existing lane-check preserving legacy rules; no duplicate checker. Make minimal workflow edits to add format check and assess budget-on-release-PR. Preserve historical AGENTS guidance and sprint routing. Open focused PR into integration; never merge, never create READY. Run checks and report exact SHAs, test results, metrics, risks and next steps.

## A1 — Map engine and loading

Own `src/map/`, `src/app/`, `index.html`; A0 owns `src/core/`. Read the brief in the kit. Before READY: read-only inventory of largest modules, dependency graph, import cycles, public exports, map boot sequence, lazy-load boundaries and current behavior tests; propose split plan and risks only. After READY: preserve map appearance, URLs, map interactions and phased loading. Keep MapLibre out of initial load where feasible; investigate Zod entry weight without weakening validation; split map modules by responsibility, keep stable exports or coordinate requests. Add/preserve behavior tests first. Branch `refactor/a1-<topic>`; PR to integration; update status; report before/after entry measurements.

## A2 — Map layers

Own `src/layers/`. Before READY: read-only inventory of large layer modules, repeated label/marker/collision logic, draw order, layout reads, test coverage and dependencies; propose safe split plan. After READY: split detail/index.ts by feature group, standardize layer module shape, consolidate genuine repeated measuring/caching/collision logic. Preserve layer ordering, label placement and drag performance; avoid per-frame layout reads. Add/preserve behavior tests first. Branch `refactor/a2-<topic>`; PR to integration; status/evidence required.

## A3 — Interface, design and localization

Own `src/features/`, `src/design/`, `src/i18n/`. Before READY: read-only inventory of largest components/CSS, cascade dependencies, accessibility, RTL/LTR and tests; propose split plan. After READY: separate view/state/logic, split CSS without changing cascade order, consolidate validated dataset loading. The nested `<li>` correction in `LayerControl.tsx` is the only pre-approved markup change; no redesign. Verify keyboard, screen-reader, phone and desktop behavior and screenshots. Branch `refactor/a3-<topic>`; PR to integration.

## A4 — Measure, toolkit and media

Own `src/measure/`, `src/toolkit/`, `src/media/`. Before READY: read-only inventory of large modules, shared keyboard/panel/string logic, geometry/state/formatting functions, UI behavior tests. After READY: extract pure logic, consolidate genuine shared helpers, preserve keyboard/touch/export/visual behavior and CSS cascade order. Branch `refactor/a4-<topic>`; PR to integration.

## A5 — Data pipelines

Own `scripts/data/`, `scripts/context/`, `scripts/media/`, `config/`. Before READY: read-only inventory of long scripts, duplicated fetch/retry/cache/geometry/write logic, data inputs/outputs, determinism and frozen outputs. After READY: split scripts into focused modules; deterministic/idempotent output with stable ordering, source-derived timestamps or SOURCE_DATE_EPOCH, temp-file writes and atomic rename; prove byte-identical output by running twice on temporary output. Never overwrite `public/data/` or `public/photos/`. Branch `refactor/a5-<topic>`; PR to integration.

## A6 — Tests and browser automation

Own `tests/`, `scripts/e2e/`, `playwright.config.ts`; tests colocated under src stay with area owner. Before READY: read-only inventory test helpers, slow/flaky tests, fixed waits, config, coverage and existing CI. After READY: modularize tests, replace fixed waits with condition waits, investigate Vitest isolate:false only experimentally and keep only after ten consecutive successful runs. Never delete tests/reduce assertions/lower coverage; test count must not fall without owner approval. Branch `refactor/a6-<topic>`; PR to integration.

## A7 — CI/CD and security

Own `.github/`, `scripts/ci/` except A0-owned `scripts/ci/lane-check.mjs`, `wrangler.jsonc`, `public/_headers`. Before READY: read-only audit workflow dependencies, permissions, action pinning, secret exposure, cache headers and build limits. After READY: make deploy depend on all quality/browser checks, consolidate setup, least privilege, pin actions, safe headers and cache policy. Do not print/move/commit secrets. Request lane-check changes from A0. Branch `refactor/a7-<topic>`; PR to integration.

## A8 — Documentation and repository hygiene

Own `docs/`, `archive/`, legacy agent folders, `visual/`, root documentation and legacy packs; coordinate README with A0 when shared. Before READY: read-only repository-wide reference search, identify obsolete docs/zips and references/scripts/tests that depend on them. After READY: archive, do not delete; use git mv; preserve contracts including `docs/CONTEXT-SOURCES.md`; record old/new path map and caller updates; create concise architecture docs. Do not move .agent-workflow or coordination until preservation impact is documented and owner-approved. Branch `refactor/a8-<topic>`; PR to integration.

## A9 — Independent reviewer

No source ownership. Read kit and existing product specifications. Before READY: read-only baseline/plan audit and list contradictions, missing gates, scope overlaps and risky assumptions. After PRs appear: inspect full diff against correct base; verify ownership, behavior preservation, tests, config, frozen files, test IDs, storage keys, imports/cycles, error handling and secrets. Independently run checks where practical; compare CSS/build and phone/desktop screenshots for visual changes. Comment exactly `APPROVED <full-current-head-sha>` or `CHANGES NEEDED` with file/line/evidence. New commit invalidates approval. Never implement or merge.

## Direct sub-agent prompt template (A1–A8 only)

You are a direct sub-agent under parent A<N>. Your parent assigns this exact task: [TASK]. Your permitted, non-overlapping files are: [EXACT FILE LIST]. Read AGENTS.md and this kit. Use an isolated worktree and branch `refactor/a<N>-<topic>`. No nested delegation, no shared files, no work outside the exact list, no main/integration pushes, no merge/deploy. Add/preserve behavior tests first. Run relevant lint/tests/build/lane-check. Do not weaken gates or add dependencies. Commit and push your branch; report exact SHA, changed paths, commands/results, risks and incomplete work. Parent lead reviews and integrates your commit.
