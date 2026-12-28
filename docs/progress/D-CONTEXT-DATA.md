# Agent D — CBD & strategic context data

Branch `agent/d-context-data` · worktree `worktrees/d-context-data` · base: contract commit `geo-map/1.0` on `integration/geographic-integrity`.

Report format: `orchestrator/AGENT-RULES.md` §6. This file belongs to this agent only.

## Session 1 (2026-12-28 UTC / 2026-12-29 AEDT)

### 1. AGENT D — DONE (context points) / BLOCKED (Hoddle Grid outline)

`public/data/strategic-centres.geojson` is published with 7 verified point features. `public/data/central-city-context.geojson` is **not** written: there is no machine-readable Hoddle Grid Plan polygon and the plan figure could not be retrieved from the sandbox (the planning-schemes API returns HTTP 403 to the sandbox IP), so no digitisation was possible and nothing was guessed. Details and options: `docs/CONTEXT-SOURCES.md` §4.

### 2. Base, branch, worktree

- Contract commit `249615fc1c3d6f0f4050c6cf4b1f3497277127bd` (`geo-map/1.0`), branch `agent/d-context-data`, worktree `worktrees/d-context-data`.

### 3. Files created / modified

- `scripts/context/build-context.mjs` (new) — plain Node build (Vicmap Planning ACZ + Vicmap Admin locality → points), atomic write, evidence output.
- `scripts/context/context.test.mjs` (new) — vitest, no network (9 tests).
- `scripts/context/SOURCES-rows.md` (new) — credit lines + `SOURCES.md` row for the orchestrator to splice.
- `public/data/strategic-centres.geojson` (new, 7.9 KB).
- `docs/CONTEXT-SOURCES.md` (new) — source log, decisions, terminology, omissions, limitations.
- `docs/progress/D-CONTEXT-DATA.md` (this file).
- `docs/progress/evidence/D-CONTEXT-DATA/plan-for-victoria-legend-excerpt.txt`, `plan-for-victoria-map12-melbourne-framework-plan-1100px.jpg` (167 KB), `vicmap-acz-polygons-2026-12-28.csv` (214 rows), `centre-selection.json` (build output: pfi lists, locality tallies, points, cross-check URLs).

### 4. Summary and decisions

- **Centre list.** Plan for Victoria written plan (current PDF asset `Final-Plan-for-Victoria-For-Web.pdf`, 2025; the brief's `250227-…V.01.pdf` link is dead) names the MACs Box Hill (SRL East Precinct), Broadmeadows, Cloverton (future), Cobblebank (future), Dandenong, Epping, Footscray, Fountain Gate-Narre Warren, Frankston, Ringwood, Sunshine, plus "Melbourne central city". The plan is still the published plan on planning.vic.gov.au (the "plan on maps" page links this PDF and Map 12).
- **Published (existing):** Epping, Footscray, Frankston, Fountain Gate-Narre Warren, Ringwood, Sunshine — point-on-surface of all polygons of the centre's Activity Centre Zone schedule (Clause 37.08; Vicmap Planning `PLAN_ZONE` ACZ1, Casey ACZ2), with a locality cross-check recorded in the evidence. `positionalUncertaintyM` 1250–1550 m (half bbox diagonal of the zone set).
- **Melbourne central city:** `placeType: central_city`, point-on-surface of the gazetted bounded locality MELBOURNE (pfi 205410007), 3550 m uncertainty; documented as an administrative-locality anchor, not a central-city boundary (orchestrator may drop `melbourne-central-city`).
- **Omitted:** Box Hill, Broadmeadows, Dandenong (no Activity Centre Zone in Whitehorse/Hume/Greater Dandenong; Map 12 digitisation not done); Cloverton, Cobblebank (future, no official point). Catch in the audit: Casey ACZ1 is Cranbourne — Fountain Gate-Narre Warren is ACZ2.
- **CBD outline decision.** Hoddle Grid policy = Melbourne Planning Scheme Clause **11.03-6L-09** (C409melb, 21/09/2022; scheme GC327 gazetted 21/12/2026), applying to the "Local Area Boundary" on the Hoddle Grid Plan. No official polygon (CoM open data: 240 datasets, none; Vicmap Planning: no local-area layer; ordinance JSON: figure not included). Not digitised → nothing published; the brief's "Clause 11.03-1S" is the State activity-centres policy (VC300) and has no Hoddle Grid Plan.
- **Terminology.** Hoddle Grid (scheme local area) ≠ Melbourne central city (Plan for Victoria concept) ≠ CBD (colloquial). Future outline must be labelled "Indicative CBD / Hoddle Grid extent" unless an official polygon appears.
- **Central precincts:** not written (plan figures only).

### 5. Commands run and results

- `node scripts/context/build-context.mjs --evidence docs/progress/evidence/D-CONTEXT-DATA` — exit 0; 214 ACZ features, 6 locality features, 7 centre features written.
- `npx biome lint scripts/context` — 2 files, 0 errors, 0 warnings (after fixing one unused-parameter warning).
- `npm run lint` — exit 0: "Checked 96 files in 176ms. No fixes applied. Found 5 warnings." (0 errors; `npx biome lint scripts/context` reports none in Agent D's files).
- `npm test` — exit 0: "Test Files 29 passed (29)", "Tests 240 passed | 1 skipped (241)" (the skipped test is the CBD-file check, active only when `central-city-context.geojson` exists).
- `npm run build` — exit 0 ("✓ built in 571ms").

### 6. Tests and evidence

- `scripts/context/context.test.mjs`: 9 tests (8 run, 1 skipped while the CBD file is absent). Evidence paths in §3.
- No UI change → no screenshots.

### 7. Sources, dates, metadata, limitations

See `docs/CONTEXT-SOURCES.md` §2 (S1–S8 with UTC retrieval times) and §7. Key: Melbourne scheme GC327 (21/12/2026); Vicmap Planning `PLAN_ZONE` lastEditDate 2026-12-26T01:20:26Z; Vicmap Admin locality layer; Plan for Victoria PDF (created 2025-03-06). Unresolved: ACZ schedule texts (Clause 37.08) not read — zone-set ↔ centre identification rests on the scheme's single ACZ schedule plus locality coincidence; Hoddle Grid Plan figure not retrievable from the sandbox.

### 8. Commits and PR

- Commit `e546ec7` (`context: strategic-centre points from Plan for Victoria and Vicmap activity-centre zones; Hoddle Grid outline blocked`) plus the commit adding this addendum. PR: https://github.com/assadigit/Urbanica/pull/36 (base `integration/geographic-integrity`).

### 9. REQUESTs

- REQUEST (docs): `spec.md` §3 item 6 and `docs/GEOGRAPHIC-BOUNDARIES.md` §3 item 6 — replace "Clause 11.03-1S" with "Clause 11.03-6L-09 (Hoddle Grid local policy; Local Area Boundary on the Hoddle Grid Plan)"; replace the Plan for Victoria PDF URL with `https://www.planning.vic.gov.au/__data/assets/pdf_file/0033/739473/Final-Plan-for-Victoria-For-Web.pdf`.
- REQUEST (orchestrator, network): obtain the Hoddle Grid Plan figure or clause PDF (`https://api.app.planning.vic.gov.au/planning/v2/generate/melb/ordinanceId/22784107`) from a network outside the WAF block and drop it under `docs/progress/evidence/D-CONTEXT-DATA/` so Agent D can georeference and digitise it in session 2.
- REQUEST (contracts/E): `CONTRACTS.md` §7 expects ≥ 8 visible existing centre markers on desktop and ≥ 6 on phone; only 6 existing MAC markers exist until Box Hill, Broadmeadows and Dandenong get an authoritative point. Either lower the floors to 6/5 or accept Map 12 digitisation (±500–1000 m) for those three.
- REQUEST (orchestrator decision): keep or drop `melbourne-central-city` (locality interior point). Proposed wording for the legend if kept: "Melbourne central city — strategic place marker (locality anchor), not a boundary".
- Splice `scripts/context/SOURCES-rows.md` into `public/data/SOURCES.md`.

### 10. Risks and follow-up

- Schedule-text verification of the six ACZ sets (read Clause 37.08 schedules through the API from an unblocked network).
- Digitise the Hoddle Grid Plan Local Area Boundary (indicative, ≤ 50 m) once the figure is available; add `central-city-context.geojson` and switch the CBD test from skipped to active.
- Digitise Box Hill / Broadmeadows / Dandenong from Map 12 with a documented georeferencing if the owner accepts the uncertainty; add Cloverton / Cobblebank only with an official point.
- Re-run the build when Agent A's `lgas.geojson` / `metro-boundary.geojson` land (the coverage test switches to them automatically).

### 11. Next step once upstream PRs merge

After A's PR merges: merge `origin/integration/geographic-integrity`, re-run `node scripts/context/build-context.mjs --evidence docs/progress/evidence/D-CONTEXT-DATA && npm test`, confirm the coverage test reports `metro-boundary.geojson`, and open a follow-up PR with the Hoddle Grid outline if the plan figure has been supplied.
