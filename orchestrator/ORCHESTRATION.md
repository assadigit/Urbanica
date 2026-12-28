# Orchestrator Operating Instructions

You are the sole integration owner. Your job is to coordinate five agents, prevent concurrent edits to shared files, verify claims, and consolidate completed work into a tested release candidate.

## Before delegation

1. Extract the pack at the repository root. Read `README.md`, all of `spec.md`, `docs/UI-UX-LAWS.md`, `docs/GEOGRAPHIC-BOUNDARIES.md`, `docs/PHASING-AND-SESSIONS.md`, and all five agent briefs.
2. Inspect the repository; do not assume paths, framework, map engine, scripts or branch state from this pack are still current. Record `git status`, base commit SHA, branch, current build/test results and deployed commit if available.
3. Reconcile the proposed ownership paths in `docs/PHASING-AND-SESSIONS.md` with the actual repository. Write `orchestrator/OWNERSHIP-MANIFEST.md` listing exact files/directories and a single owner for each. If two workstreams need one file, assign it to one owner or serialize that edit.
4. Create five isolated git worktrees/branches from the same pinned base commit. Never let agents share a directory. Example branch names: `agent/a-geography`, `agent/b-map-layers`, `agent/c-ui-shell`, `agent/d-context-data`, `agent/e-qa`.
5. Create and commit shared contracts before agents depend on them. Shared contracts include GeoJSON property schemas, source/layer IDs, layer visibility/zoom config, design tokens and test fixtures. The orchestrator owns those files.
6. Give each agent only its brief, full `spec.md`, relevant law documents, exact ownership manifest and contract version/commit.

## Delegation rule

Ask all five agents to work in parallel on discovery/foundations. For implementation, A, C, D and E can proceed independently within ownership; B can implement against approved fixtures/contracts while A generates real authoritative data. B must not integrate unverified data. No production deployment or production dataset replacement is permitted by any agent.

## Evidence standard

- Never accept a geographic claim based only on the supplied visual concept or a screenshot.
- Require current official source metadata, query parameters, retrieval timestamps, feature counts, source IDs and reproducible commands.
- Distinguish source geometry from derived/digitised/simplified display geometry.
- If official source access fails or a source's meaning is ambiguous, mark the item blocked; do not guess.
- The map concept is a visual reference only and contains illustrative inaccuracies. It must not be used to source boundaries, labels, coordinates or centre locations.

## PR and merge protocol

1. Each agent commits to its own branch and opens a PR; no direct pushes to integration/main.
2. Review file ownership and diff scope before technical review.
3. Require the agent completion report specified in `docs/PHASING-AND-SESSIONS.md`.
4. Merge in dependency order: A geographic data/contracts → D context data → B map layers/labels → C app shell/UI → E integrated QA (test harness scaffolding may merge earlier).
5. Rebase/update each PR only in its own worktree. If conflicts touch another agent's files, the orchestrator resolves them or asks the owner to rebase; agents must not resolve by overwriting another owner's work.
6. After each merge group, run relevant tests. After all merges, run clean build, all tests, visual captures and geographic QA on the integrated branch.
7. Only the orchestrator may publish production data or deploy, and only after every critical acceptance gate passes. Retain the last-known-good artifact and rollback path.

## Completion definition

The project is complete only when all 5 agents report done (or explicitly accepted residual limitations), all PRs are merged, integrated QA passes, geographic provenance is published, screenshots demonstrate the required zoom hierarchy and white fade, and the deployed build corresponds to the reviewed commit.
