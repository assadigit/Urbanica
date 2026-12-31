# Urbanica — map-detail pack (Round 3)

**Pack version:** 1.3 · **Prepared:** 29 December 2026 · **Target repository:** https://github.com/assadigit/urbanica · **Integration branch:** `integration/map-detail`

Purpose: coordinate four agents plus an orchestrator so that every part of metropolitan Melbourne shows, from zoom 14, roads of every kind with names, railway lines and tram tracks, every train, tram and bus stop, taxi ranks, rivers, parks, landmarks and affordable shopping (supermarkets, fruit and vegetable shops, markets, discount stores, op shops, chemists), with train and tram lines as a network view from the mid zooms — all served from Urbanica's own static files on the Cloudflare Workers free plan.

**Pack version 1.1 (29 December 2026):** adds public transport, taxi ranks, affordable shopping, the road hierarchy and small parks. **Pack version 1.2 (same day):** the shopping layer widens to all affordable supermarkets, greengrocers, markets, discount stores, op shops and chemists (1,886 places), with pinned markets. **Pack version 1.3 (same day):** every layer group becomes an interactive overlay (tick-untick legend rows with icons, persisted per device), and supermarkets draw with their own brand logos, never labelled "affordable".

## Start here

1. The owner approves the specification changes listed in `spec-map-detail.md` section 6 (explained in the feasibility study delivered with this pack).
2. The orchestrator reads `spec-map-detail.md`, `orchestrator/ORCHESTRATION-MAP-DETAIL.md`, `orchestrator/CONTRACTS-DETAIL.md` and `orchestrator/OWNERSHIP-MANIFEST-DETAIL.md`, then runs Session 0 of `spec-map-detail.md`.
3. Each agent starts from its prompt in `docs/prompts/` and reads only its brief in `agents/` plus the spec. Agents work in their own worktree and branch, never share a directory, and never edit a path they do not own.
4. The orchestrator merges in the order A → B → C → E and deploys only after every gate in section 7 passes.

## Pack contents

- `spec-map-detail.md` — the round specification: goal, architecture, sessions, acceptance criteria, gates.
- `orchestrator/ORCHESTRATION-MAP-DETAIL.md` — how to run this round on top of the existing `orchestrator/ORCHESTRATION.md`.
- `orchestrator/CONTRACTS-DETAIL.md` — the tile set, landmark list, identifiers, zoom thresholds, budgets and colours. Orchestrator-owned.
- `orchestrator/OWNERSHIP-MANIFEST-DETAIL.md` — exact paths per lane for this round.
- `agents/AGENT-A-TILES.md`, `agents/AGENT-B-MAP-LAYERS.md`, `agents/AGENT-C-UI-SHELL.md`, `agents/AGENT-E-QA.md` — the four workstream briefs.
- `docs/prompts/` — starter prompts for the orchestrator and each agent.

## Non-negotiable laws for this round

- The site stays a static site on Cloudflare's free plan: no Worker script, no R2, no third-party map tiles at run time, no glyph server, no API keys.
- `public/data/` stays under 15,000 files and no file exceeds 1 MB; a CI test enforces both.
- Tiles exist for zooms 14 and 15 only; zoom 16 is overzoomed.
- Public-transport lines come only from the Department of Transport and Planning's GTFS data (CC BY 4.0), stops and shops only from OpenStreetMap; nothing is hand-placed except the pinned coordinates of the owner's shopping chains, each with a recorded source.
- Geographic truth outranks visual resemblance: every street, stop, park and landmark comes from the data through the build scripts.
- Every overlay group is a tick-untick legend row; the base map never changes; supermarket and chain logos are used unaltered, for identification only.
- Every agent uses a separate branch and worktree, owns a disjoint set of files, never weakens a test, never claims a command it did not run, and never deploys.
