# Phasing, Parallel Workstreams & Session Protocol

## 1. Coordination model

Five agents work in parallel in **isolated branches/worktrees**. Parallelism is safe only when each agent has an explicit, disjoint ownership boundary and shared contracts are agreed before implementation. Agents do not push directly to the integration branch and do not edit another agent's owned files.

The orchestrator owns the integration branch, shared contracts, dependency gates, conflict resolution, final QA and release. A “done” message means the agent's assigned work is complete in its branch/PR and its handoff report is delivered; it does not mean the feature is merged or released.

## 2. Five agent workstreams

| Agent | Role | Primary ownership | Can work in parallel? |
|---|---|---|---|
| A | Geographic data & source audit | `scripts/data/**`, `config/**` geographic config, `data/**` generated artifacts, `docs/GEOGRAPHIC-SCOPE.md`, geographic data tests | Yes; foundational workstream. No frontend edits. |
| B | Map layers & label hierarchy | `src/layers/**`, map-specific source/layer adapters and map rendering tests, only after shared map-data contract is agreed | Scaffold/implementation can start against contract; final integration waits for A. |
| C | UI shell, panels & responsive UX | App shell/components/styles outside map-layer ownership, responsive layout, search/info/legend presentation | Yes, using existing layer API and mock/stub data; no map source/data edits. |
| D | CBD & strategic context research/data | `data/context/**`, `scripts/context/**`, `docs/CONTEXT-SOURCES.md`, context data tests | Yes; separate from active coverage data. Must verify current official source metadata and never invent geometries/coordinates. |
| E | QA, accessibility, visual regression & documentation | `tests/e2e/**`, accessibility/visual QA harness, `docs/QA-REPORT.md`, screenshots and checklists | Yes; tests can be prepared against agreed contracts; final pass after integration. |

**Important:** Before launch, inspect the real repository and adjust these paths to match its current structure. The orchestrator must publish an ownership manifest with exact paths. If ownership overlaps, split files or serialize the task before agents start. The table above is a proposed ownership model, not permission to assume these exact paths exist.

## 3. Shared contracts (orchestrator-owned)

The orchestrator alone owns and merges shared interface contracts, such as:

- Geographic data manifest/schema and canonical 31-LGA IDs.
- GeoJSON/property contracts between data pipeline and map layers.
- Context-layer schema for CBD and activity centres.
- Layer IDs, source IDs, style tokens and zoom/visibility configuration interfaces.
- Build/test scripts and package-level dependency changes.

Agents propose changes through a contract request in their handoff; they do not concurrently edit shared contract files. The orchestrator creates a small contract commit before dependent implementation begins.

## 4. Dependency graph

```text
Orchestrator: baseline audit + ownership map + shared contracts
        |
        +--------------------+--------------------+--------------------+
        |                    |                    |                    |
       A: Geography         C: UI shell           D: Context research  E: QA harness
        |                    |                    |                    |
        +--------------------+--------------------+--------------------+
                             |
                    B: Map layers / labels
                    (can scaffold against contract;
                     final data integration waits for A)
                             |
                Orchestrator integration checkpoint
                             |
                   E: integrated QA / accessibility
                             |
                   Orchestrator release decision
```

Agent B can build the map layer/label architecture using fixtures and agreed schemas while A builds authoritative data. It must not make up production geometry or bypass A's QA. Agent D builds separate context data; it must not alter the metropolitan coverage polygon. Agent C can implement white surfaces, panel layout and responsive components independently of source data. Agent E can prepare test cases and harnesses early, then run them on the integrated branch.

## 5. Recommended execution sessions

### Session 0 — Orchestrator setup (before delegation)

- Read this pack and full `spec.md`.
- Inspect repository branch, clean/dirty status, latest commit, live deployment commit if discoverable, current scripts and ownership boundaries.
- Create a baseline report and exact file ownership manifest.
- Create five isolated worktrees/branches from the same pinned base commit.
- Agree shared data and rendering contracts; commit them before dependent agents change interfaces.
- Record dependency versions and baseline test/build results.

### Session 1 — Parallel discovery and foundations

- A: official source audit, 31-LGA membership, current pipeline failure analysis and proposed data changes.
- B: map-layer/label architecture audit and implementation plan; build fixtures only if contract is approved.
- C: UI shell/style audit and responsive component plan; implement independent white/soft-white shell improvements if ownership permits.
- D: verify CBD/Hoddle Grid source and strategic-centre source/status/coordinates; produce context dataset proposal.
- E: baseline automated test, accessibility and screenshot harness; record current visual defects.

Each agent produces an audit/handoff. Orchestrator reviews evidence and resolves any source/contract ambiguity before production geometry is changed.

### Session 2 — Parallel implementation

- A implements authoritative 31-LGA geometry, locality fetch/clipping, provenance, fail-closed QA and regression tests.
- B implements LGA overview layer, zoom-dependent labels, locality label transition and perimeter rendering against agreed contract/fixtures.
- C implements Apple-style white UI surfaces, search/info/legend layout, mobile panels and control polish.
- D implements independently sourced CBD/Hoddle Grid and strategic-centre context data, with provenance and explicit official/indicative status.
- E expands unit/integration/accessibility/visual tests and prepares test data.

No agent changes files outside its ownership. Do not merge until each PR passes its own tests and the orchestrator reviews the diff.

### Session 3 — Integration and visual refinement

- Orchestrator merges A's validated data contract/output first, then D context data, then B map layers, then C shell/UI, then E tests (unless dependencies dictate a safer order).
- B integrates real data and tunes label thresholds at desktop/mobile sizes.
- C and B jointly tune layout, but changes are submitted as separate commits in their respective owned files.
- Implement the white fade only on regional context; keep active perimeter crisp.
- Resolve cross-agent issues through orchestrator-created integration tickets, not direct cross-branch edits.

### Session 4 — End-to-end verification and release candidate

- E runs geographic regression, unit, integration, e2e, accessibility, reduced-motion and visual regression suites.
- A confirms the final built dataset and source provenance; D confirms context layer source/status.
- B verifies map rendering, label hierarchy, perimeter and zoom transitions.
- C verifies desktop/mobile UI, clean white text surfaces and no map clutter behind content.
- Orchestrator checks all acceptance criteria and production deployment safety.

### Session 5 — Consolidation and closeout

- Orchestrator resolves remaining conflicts, squashes/rebases if appropriate, merges approved PRs and updates canonical docs.
- Run a clean build from the final integration commit.
- Confirm deployed build/data correspond to the final commit.
- Publish final QA report, source manifest, screenshots, known limitations and rollback instructions.

## 6. Race-condition and Git safety laws

1. Never let multiple agents share a working directory or branch.
2. Pin all agent branches to the same recorded base commit; each agent uses a dedicated worktree.
3. One owner per file. No overlapping ownership without explicit serialization.
4. Shared contracts and package manifests are orchestrator-owned. Agents submit change requests rather than racing on them.
5. Agents must not run deployment, production data publication, migrations or destructive commands.
6. Data agent writes generated outputs only to its assigned staging/output paths; production artifact replacement is orchestrator-controlled after QA.
7. Do not have two agents run formatters that rewrite the same shared files.
8. Agents commit small, coherent changes and open PRs; no direct pushes to main/integration.
9. Orchestrator integrates in dependency order, resolves conflicts and reruns tests after each merge group.
10. If an agent discovers a required change outside its ownership, it files an integration request with exact path, reason and proposed diff; it does not edit the file.
11. Never merge a PR with unresolved geography/source uncertainty or failing critical QA.
12. Preserve last-known-good generated data and deployment; geographic pipeline fails closed.

## 7. Agent session completion report

Every agent must end each session with:

- `AGENT X — DONE` or `AGENT X — BLOCKED`.
- Base commit SHA and branch/worktree name.
- Files created/modified (exact paths).
- Summary of changes and design/data decisions.
- Commands run and pass/fail results.
- Tests, screenshots and evidence produced.
- Source URLs, retrieval dates, metadata and unresolved limitations (for data/context agents).
- Commit SHA and PR link/status.
- Cross-agent dependencies or requested contract changes.
- Risks and known follow-up work.
- A ready-to-paste prompt for the next session in that agent's workstream.

Do not say “done” if tests were not run; say exactly what remains blocked.

## 8. Orchestrator consolidation checklist

- Confirm all five agents used the same base commit and respected file ownership.
- Review all PR diffs for unintended files, generated noise, secrets, or architecture changes.
- Merge only after individual checks pass.
- Merge in dependency order and rerun full checks after integration.
- Confirm 31-LGA coverage, Mitchell exclusion, no fixed bbox, no blanket locality-area cutoff, complete source pagination and independent geometry comparison.
- Confirm CBD and strategic centres are sourced, correctly named and independent of coverage geometry.
- Confirm overview labels, zoom transition, white fade, crisp perimeter, desktop/mobile layout and reduced motion.
- Confirm methodology, provenance, licences, source dates and limitations are published.
- Confirm deployment is built from the intended final commit and retain rollback artifacts.
