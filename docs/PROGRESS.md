# Progress

**Planning and specification:** done (December 2026) — [docs/SPEC.md](SPEC.md) is the only specification.

**Research:** recorded — [competitors](12-competitors.md), [data sources](13-data-sources.md), [stack audit](STACK-AUDIT.md), [open questions](11-open-questions.md).

**Build (MVP):** live on https://urbanica.urbanica.workers.dev as of 28 December 2026. All 21 pull requests from five agents are merged; every gate is green (CI, data gates, the six-project Playwright matrix, the main-content budget at 4473 ms against the 6000 ms bar). The map shows all 546 bounded localities of the 31 metropolitan local government areas (coverage defined in `docs/GEOGRAPHIC-SCOPE.md`), the 31 council outlines and the derived metropolitan perimeter, search, preview panel, CBD streets and stations, and real sourced content for the CBD and Carlton. Per-agent session logs: [docs/progress/](progress/).

**Geographic integrity and map experience (29 December 2026):** `spec.md` (owner-approved) rebuilt the active coverage as the complete Vicmap Admin polygons of the 31 metropolitan LGAs with a dissolved perimeter (Mitchell Shire, the fixed query envelope and the 50,000 m² locality drop removed; 69 envelope-dropped and 9 area-dropped localities restored where they intersect the coverage; display simplification measured at ≤ 40 m instead of up to 1.5 km). The map opens on the full metropolitan overview with council labels, a central-city callout and Plan for Victoria activity-centre markers; locality labels appear with zoom; regional context dissolves to white. Evidence: `public/data/qa-report.json`, `docs/QA-REPORT.md`, `docs/progress/*-*.md`. Known limitation: the Hoddle Grid outline is not published (the planning-scheme figure is not machine-readable and was unreachable from the build sandbox) — the central-city callout anchors to the gazetted locality instead; see `orchestrator/SPEC-CORRECTIONS.md`.

**Current round (started 29 December 2026):** [docs/PLAN.md](PLAN.md) — the coordinator's Round 2 plan. It closes the last MVP gap (the map moves to a selected suburb), starts the Fill phase (official rent for every suburb, sourced content for inner Melbourne), and fixes the visible polish items. Status lives in the agents' progress files; this page tracks only the state of the project as a whole.

**Not started:** street names and landmarks on the CBD map, remaining inner-Melbourne content, a custom domain (which would also unlock Cloudflare Web Analytics), credential rotation. Candidates for a later round are listed in `docs/PLAN.md` §9.
