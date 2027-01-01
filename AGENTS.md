# AGENTS.md — Urbanica

*Created 2026-12-30 by the owner's instruction, as the routing entry point for AI coding
agents. This file routes you to the project's real systems and deliberately adds no
rules of its own except the workflow-kit pointers below.*

## Read this first

1. **`README.md`** — what this repository is and how to run the gates
   (`npm ci` · `npm run lint` · `npm test` · `npm run build` · `npm run e2e`).
2. **`docs/SPEC.md`** — the only specification. Read it first among the docs.
3. **`spec.md`** (repo root) — the geographic-integrity round spec, including its §15
   session protocol, when working that round.
4. **`orchestrator/AGENT-RULES.md`**, **`orchestrator/ORCHESTRATION.md`**,
   **`orchestrator/OWNERSHIP-MANIFEST.md`**, **`orchestrator/CONTRACTS.md`** — the
   five-agent ownership and integration system. These are THE authority for lane work.
5. **`docs/PLAN.md`** (when present) and the relevant **`docs/progress/<letter>.md`**.
6. `docs/UI-UX-LAWS.md`, `docs/GEOGRAPHIC-BOUNDARIES.md`,
   `docs/PHASING-AND-SESSIONS.md` as relevant to the assignment.

## The five-agent system is the authority for lanes

The orchestrator system (`orchestrator/` + `agents/` + `docs/prompts/`) governs all
parallel lane work and stays exactly as it is: exactly one owner per path
(`scripts/ci/lane-check.mjs` enforces it in CI), isolated worktrees on
`agent/<letter>-<role>` branches, PRs targeting the integration branch (merge order
A → D → B → C → E), the `REQUEST:` protocol for cross-lane paths, evidence standards
(no geographic claim from a picture), and the mandatory session reports ending in
`AGENT <X> — DONE` or `AGENT <X> — BLOCKED`. No force-push, no direct pushes to
`main` or integration branches, no deploy from agent branches (deploys fire
automatically from `main`).

## Multi-agent workflow kit (owner-authorized)

Two owner-authorized folders were installed 2026-12-30 — do not remove, relocate, or
tidy them away:

- **`.agent-workflow/`** — the Multi-Agent Git Workflow Kit: `README.md` (start
  there), `QUICK_REFERENCE_FLASHCARD.md`, `prompts/` (seven protocol prompts) and
  `templates/` (session tracker, agent handoff report).
- **`coordination/`** — `trackers/` (one tracker per development programme),
  `reports/` (finalization / handoff / integration / tidy-up reports), `templates/`.

What every session does with it:

1. The reading order above stays exactly as it is; after it, read
   `.agent-workflow/README.md`.
2. Follow `.agent-workflow/prompts/PARALLEL_AGENT_PROTOCOL.md` throughout — one
   agent = one assignment = one isolated writable workspace = one dedicated branch
   (the lane branches already implement this); separate browser sessions are NOT
   separate workspaces; never assume your sandbox or local changes persist.
3. Use `.agent-workflow/prompts/SESSION_TASK_PROMPT.md` when assigning a new task to
   a new agent/session.
4. Follow `.agent-workflow/prompts/SESSION_FINALIZATION_PROTOCOL.md` before ending
   ANY session (including lane sessions): inspect staged and unstaged changes,
   untracked files, relevant ignored files, local commits, stashes, worktrees,
   subagent outputs and deliverables outside the repository — then commit, push,
   and verify the commit on the remote, and report full commit SHAs + verification
   status (`coordination/reports/`).
5. Use `SESSION_CONTINUATION_PROMPT.md` only when concrete unfinished work remains —
   never invent a continuation when requirements are genuinely complete (the spec's
   session-handoff protocol stays in force).
6. Follow `INTEGRATION_PROMPT.md` when combining completed work (the orchestrator
   remains the sole integrator for lane rounds); `REPOSITORY_TIDY_UP_PROMPT.md` for
   maintenance; `PROMPT_LIBRARY_MAINTENANCE.md` to improve the kit.

**Preservation rules (non-negotiable):** important work must be committed, pushed,
AND remotely verified; every finalization report carries full commit SHAs + remote
verification status; a clean `git status` proves nothing; session / preservation /
integration / programme completion are separate statuses; no destructive Git cleanup
without the tidy-up safeguards; never merge unfinished work just to reduce branch
count.

**Precedence:** where this file or the kit conflicts with `docs/SPEC.md`,
`spec.md`, or the orchestrator documents, those documents win for their programmes;
the kit governs coordination and preservation only.

---

## Active programme: Urbanica Refactor Sprint (GLM-5.4 Max + A0–A9)

This sprint is a separate, owner-authorized programme. It does not delete, retire, or rewrite the historical five-agent or geographic-integrity systems above. For other rounds, continue following their original instructions.

**Sprint entry point:** read `refactor/SPRINT-KIT.md` on `refactor/integration`. It contains the current plan, rules, ownership map, launch prompts for GLM-5.4 Max and A0–A9, and the sprint's release gates. GitHub is authoritative; never rely on a local copy if the remote file has changed.

**Topology:** GLM-5.4 Max is chief orchestrator and does not implement. A0 owns Wave 0, shared contracts, `src/core/`, the existing `scripts/ci/lane-check.mjs`, cross-area work and Wave 2. A1–A8 are specialist implementation team leads with disjoint ownership defined in the sprint kit. A9 is an independent reviewer and owns no application source. Each A1–A8 may use up to two direct sub-agents; no nested delegation; maximum eight active sub-agents project-wide.

**Parallel launch gate:** A1–A8 may launch simultaneously for read-only reconnaissance and proposed task breakdowns. They MUST NOT create implementation branches, edit source, or open implementation PRs until `refactor/READY` exists on the remote `refactor/integration` branch. A9 may perform read-only plan/baseline review now and review PRs once available. A0 works Wave 0.

**Git and safety:** specialist PRs target `refactor/integration`; the release PR targets `main`. No sprint agent directly pushes to `main` or `refactor/integration`, force-pushes, deploys, edits frozen data/assets, weakens tests, or commits credentials. Use one isolated worktree and branch per agent/sub-agent. Only GLM-5.4 Max merges approved PRs under the sprint kit's gates.

**Sprint amendments (2026-12-31; amended 2027-01-01):** the kit's §9 records the owner's decisions D1–D13 and the orchestrator's rulings R8–R17; the live record is the board `refactor/status/orchestrator.md` on `refactor/o-board`, and where the board is newer the board wins. In force from now: A9's `APPROVED <full-head-sha>` is required on every release PR that carries code, the Wave 0 release included (D1); no quick-win patch is applied in Wave 0 — the MapLibre loading-order change is A1 PR 1 in Wave 1, landing after or with A3's `Home.tsx` deferral and with the budget gate in force (D2, D3); A7 ships any CSP as `Content-Security-Policy-Report-Only` first and enforces it only after the owner's written approval and verification on a preview deployment; A8 does not archive or move `agents/`, `orchestrator/`, `docs/prompts/`, `.agent-workflow/` or `coordination/` during the sprint (D4; finalization reports still go to `coordination/reports/`); a visual baseline is captured before READY (D7); Ringwood becomes the sixth test place (D12).

**Precedence:** for this sprint, `refactor/SPRINT-KIT.md` defines ownership and coordination; the existing `scripts/ci/lane-check.mjs` remains the CI enforcement point and A0 alone may extend it. Existing product specifications, UI/UX laws, geographic boundaries, provenance requirements, and the `.agent-workflow/` preservation/finalization protocol remain in force.

