# Urbanica Refactor Sprint — Orchestrator Board

Updated: 2026-12-31 UTC
Integration branch: `refactor/integration`
Release PR: #131 — https://github.com/assadigit/Urbanica/pull/131
Current integration HEAD at board creation: `f43580f164d2f78e9f4de6cb45bab2b016f93ba2`

## Phase
- [x] GitHub connection verified (authenticated account: assadigit; repository push/admin permission confirmed).
- [x] `refactor/integration` created from main.
- [x] Sprint routing added to `AGENTS.md`.
- [x] Master plan and launch prompts uploaded to `refactor/SPRINT-KIT.md`.
- [x] Release PR opened.
- [ ] A0 Wave 0 implementation.
- [ ] Wave 0 release checks and production verification.
- [ ] Create `refactor/READY` only after Wave 0 release and verification.
- [ ] Wave 1 A1–A8 implementation and A9 reviews.
- [ ] Wave 2 A0 cross-area integration.
- [ ] Final release and metrics.

## Agent state
| Agent | State | Branch / PR | Next |
|---|---|---|---|
| GLM-5.4 Max | Ready for orchestration | this board | Run read-only capability audit; monitor PR #131 and agent reports |
| A0 | Not started | — | Start Wave 0 on `refactor/a0-<topic>` |
| A1 | Standby reconnaissance allowed | — | Read-only inventory only until READY |
| A2 | Standby reconnaissance allowed | — | Read-only inventory only until READY |
| A3 | Standby reconnaissance allowed | — | Read-only inventory only until READY |
| A4 | Standby reconnaissance allowed | — | Read-only inventory only until READY |
| A5 | Standby reconnaissance allowed | — | Read-only inventory only until READY |
| A6 | Standby reconnaissance allowed | — | Read-only inventory only until READY |
| A7 | Standby reconnaissance allowed | — | Read-only inventory only until READY |
| A8 | Standby reconnaissance allowed | — | Read-only inventory only until READY |
| A9 | Read-only plan/baseline review allowed | — | Audit plan and wait for PRs to review |

## Current blockers / cautions
- PR #131 is open and not yet merged. At the first check inspection, the quality job and three browser jobs were still running; the budget job was skipped because the current workflow runs it only on main pushes. Recheck all checks on the exact current head before merge.
- The current GitHub combined-status endpoint returned no status entries for the baseline SHA; inspect Actions runs/checks directly.
- Historical test and bundle figures in the plan are not freshly reproduced; A0 must measure them.
- A1–A8 must not create implementation branches or edit source until the remote READY marker exists.
- No persistent 30-minute monitoring schedule has been created or verified.

## Release PR
- PR: #131
- Head SHA: `f43580f164d2f78e9f4de6cb45bab2b016f93ba2`
- Base: `main`
- Status: open; mergeability/check state not yet verified as ready.
