# Urbanica — Multi-Agent Implementation Pack

**Pack version:** 1.0  
**Prepared:** 2026-12-28  
**Target repository:** https://github.com/assadigit/urbanica  
**Purpose:** Coordinate five agents working in parallel on a high-integrity Melbourne geography and map-experience upgrade, with isolated ownership and orchestrated integration.

## Start here

1. Extract this archive into the **repository root** (the `spec.md` should sit beside `package.json`, `README.md`, etc.).
2. The orchestrator must read `orchestrator/ORCHESTRATION.md` and `spec.md` before delegating.
3. Delegate the five workstreams using the exact briefs in `agents/`. Each agent works in its own branch/worktree and must respect its file ownership boundary.
4. Do not merge directly into the shared integration branch. Agents report completion with a PR/commit and handoff report; the orchestrator integrates in dependency order.

## Pack contents

- `visual/urbanica-visual-concept.png` — visual direction reference for the VLM/design agent. It is **not** a geographic source or pixel-perfect implementation mandate.
- `docs/UI-UX-LAWS.md` — visual system, cartographic hierarchy, label rules, interaction, responsive and accessibility laws.
- `docs/GEOGRAPHIC-BOUNDARIES.md` — scope decision, source hierarchy, geometry model, QA and provenance requirements.
- `docs/PHASING-AND-SESSIONS.md` — parallel workstreams, dependency gates, integration sequence and session handoffs.
- `spec.md` — complete authoritative implementation specification; read it in full.
- `agents/AGENT-*.md` — five isolated workstream briefs.
- `orchestrator/ORCHESTRATION.md` — orchestration, branch/worktree, merge, conflict and acceptance protocol.

## Non-negotiable project laws

- Geographic truth outranks visual resemblance. Never infer or hand-draw administrative boundaries from the concept image.
- The active MVP scope is the complete boundaries of the Victorian Government's 31 Metropolitan Melbourne LGAs. Mitchell is excluded from active MVP coverage.
- The derived metropolitan perimeter must remain crisp. The out-of-scope context fades smoothly to white; do not blur a full regional map behind text/cards.
- At the first full-metropolitan view, show the 31 LGA/council names in a legible hierarchy, a correctly sourced CBD/Hoddle Grid context and verified strategic-centre markers. Suppress locality labels until zoom warrants them.
- Never silently drop valid locality features, including small ones. No arbitrary fixed geographic query envelope or unexplained area cutoff.
- Every agent must use a separate branch/worktree, own a disjoint file set, and avoid editing shared integration files unless explicitly assigned.
