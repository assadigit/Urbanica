# Agent D — CBD & strategic context data

Branch `agent/d-context-data` · worktree `worktrees/d-context-data` · base: contract commit `geo-map/1.0` on `integration/geographic-integrity`.

Report format: `orchestrator/AGENT-RULES.md` §6. This file belongs to this agent only.

> **Orchestrator note (2026-12-29, round 3).** On the owner's request an indicative CBD extent is now published: `scripts/context/build-cbd.mjs` derives the Hoddle Grid between Spencer, Flinders, Spring and La Trobe Streets from OpenStreetMap street centrelines (1.74 km²), the callout reads "CBD", and `docs/CONTEXT-SOURCES.md` §4 was rewritten with the sources and the method. Agent D's session record below is kept as written; its "BLOCKED — file not written" state describes round 1.

## Session 1 (2026-12-28 UTC / 2026-12-29 AEDT)

### 1. AGENT D — DONE (strategic-centre points) / BLOCKED (Hoddle Grid outline)

`public/data/strategic-centres.geojson` is published with 11 verified point features (session 1b below). `public/data/central-city-context.geojson` is **not** written: no machine-readable Hoddle Grid Plan polygon exists and no official text naming the grid's bounding streets could be read from the sandbox, so neither digitisation nor the spec §8.6-A street-centreline derivation was performed and nothing was guessed. Details and options: `docs/CONTEXT-SOURCES.md` §4.

### 2. Base, branch, worktree

- Contract commit `249615fc1c3d6f0f4050c6cf4b1f3497277127bd` (`geo-map/1.0`), branch `agent/d-context-data`, worktree `worktrees/d-context-data`.

### 3. Files created / modified

- `scripts/context/build-context.mjs` — plain Node build (Vicmap Planning ACZ + Vicmap Admin localities → points), atomic write, evidence output.
- `scripts/context/context.test.mjs` — vitest, no network (10 tests; 1 skipped while the CBD file is absent).
- `scripts/context/SOURCES-rows.md` — credit lines + `SOURCES.md` row for the orchestrator to splice.
- `public/data/strategic-centres.geojson` (12.6 KB).
- `docs/CONTEXT-SOURCES.md` — source log S1–S9, decisions, terminology, omissions, limitations.
- `docs/progress/D-CONTEXT-DATA.md` (this file).
- `docs/progress/evidence/D-CONTEXT-DATA/plan-for-victoria-legend-excerpt.txt`, `plan-for-victoria-map12-melbourne-framework-plan-1100px.jpg` (167 KB), `vicmap-acz-polygons-2026-12-28.csv` (214 rows), `centre-selection.json` (build output: pfi lists, locality tallies, points, cross-check URLs, the logged Cloverton omission).

### 4. Summary and decisions

- **Centre list.** Plan for Victoria written plan (current asset `Final-Plan-for-Victoria-For-Web.pdf`, 2025; the brief's `250227-…V.01.pdf` link is dead) names the MACs Box Hill (SRL East Precinct), Broadmeadows, Cloverton (future), Cobblebank (future), Dandenong, Epping, Footscray, Fountain Gate-Narre Warren, Frankston, Ringwood, Sunshine, plus "Melbourne central city". Still the published plan on planning.vic.gov.au.
- **Method A (activity-centre zone), existing:** Epping, Footscray, Frankston, Fountain Gate-Narre Warren, Ringwood, Sunshine — point-on-surface of all polygons of the centre's Activity Centre Zone schedule (Clause 37.08; Vicmap Planning `PLAN_ZONE`, Casey ACZ2, others ACZ1); uncertainty 1250–1550 m (half bbox diagonal).
- **Method B (gazetted locality), added in session 1b:** Box Hill, Broadmeadows, Dandenong (existing) and Cobblebank (`status: future`) — point-on-surface of the bounded locality of the same name (Vicmap Admin `LOCALITY_POLYGON`); uncertainty 1550–2950 m, recorded per feature. Used only because Whitehorse, Hume, Greater Dandenong and Melton planning schemes have no Activity Centre Zone.
- **Melbourne central city** (`placeType: central_city`): kept; interior point of the gazetted locality MELBOURNE (pfi 205410007), 3550 m; documented as a locality anchor, not a central-city boundary.
- **Omitted:** Cloverton (future) — not a gazetted bounded locality (build-time query returns none); Map 12 digitisation not performed (would need georeferencing control points; ±500–1000 m). Audit catch: Casey ACZ1 is Cranbourne — Fountain Gate-Narre Warren is ACZ2.
- **CBD outline decision.** Hoddle Grid policy = Melbourne Planning Scheme Clause **11.03-6L-09** (C409melb, 21/09/2022; scheme GC327 gazetted 21/12/2026), applying to the "Local Area Boundary" on the Hoddle Grid Plan. No official polygon (City of Melbourne open data: 240 datasets, none; Vicmap Planning: no local-area layer; ordinance JSON: figure not included). The spec §8.6-A fallback needs an official source naming the bounding streets: the City of Melbourne engagement page and website return bot blocks (CloudFront 403 / "Request blocked") to the sandbox even in a real browser, WebFetch/WebSearch were over quota, and the planning-schemes API returns HTTP 403 — so no derivation. The brief's "Clause 11.03-1S" is the State activity-centres policy (VC300) and has no Hoddle Grid Plan.
- **Terminology.** Hoddle Grid (scheme local area) ≠ Melbourne central city (Plan for Victoria concept) ≠ CBD (colloquial). A future outline must be labelled "Indicative CBD / Hoddle Grid extent" unless an official polygon appears.
- **Central precincts:** not written (plan figures only).

### 5. Commands run and results

- `node scripts/context/build-context.mjs --evidence docs/progress/evidence/D-CONTEXT-DATA` — exit 0 (session 1b: 214 ACZ features, 11 locality features, 11 centre features, "OMIT Cloverton: no bounded locality CLOVERTON" logged).
- Session 1b gates, run before the final push:
  - `npm run lint` — exit 0: "Checked 96 files in 94ms. No fixes applied. Found 4 warnings." (the four baseline warnings; none in `scripts/context`).
  - `npm test` — exit 0: "Test Files 29 passed (29)", "Tests 241 passed | 1 skipped (242)".
  - `npm run build` — exit 0 ("✓ built in 546ms").
- Session 1 (first push, commit `e546ec7`): build exit 0; lint exit 0 with "Found 5 warnings"; tests "240 passed | 1 skipped (241)"; build exit 0. Correction: the fifth warning was Agent D's unused `cov` in `context.test.mjs`; my first report wrongly said none of the warnings were in my files.

### 6. Tests and evidence

- `scripts/context/context.test.mjs`: 10 tests — 9 pass (schema/enums, rounding/range, official-name list, future-status rule, all points inside coverage, coordinate basis + uncertainty, unique ids, no polygons, CBD absent-and-documented); 1 skipped (CBD file validation, active only when the file exists).
- Evidence paths in §3. No UI change → no screenshots.

### 7. Sources, dates, metadata, limitations

`docs/CONTEXT-SOURCES.md` §2 (S1–S9 with UTC retrieval times) and §7. Key: Melbourne scheme GC327 (21/12/2026); Vicmap Planning `PLAN_ZONE` lastEditDate 2026-12-26T01:20:26Z; Vicmap Admin locality layer (CLOVERTON absent at 20:35 UTC); Plan for Victoria PDF (created 2025-03-06). Unresolved: ACZ schedule texts (Clause 37.08) not read; no official bounding-street description readable from the sandbox.

### 8. Commits and PR

- `e546ec7` (session 1 data/tests/docs), `913b0e0` (session 1 report), `d76484c` (session 1b: locality anchors, lint fix, CBD still blocked), plus the commit adding this report.
- PR: https://github.com/assadigit/Urbanica/pull/36 (base `integration/geographic-integrity`).

### 9. REQUESTs

- REQUEST (docs): `spec.md` §3 item 6 and `docs/GEOGRAPHIC-BOUNDARIES.md` §3 item 6 — replace "Clause 11.03-1S" with "Clause 11.03-6L-09 (Hoddle Grid local policy; Local Area Boundary on the Hoddle Grid Plan)"; replace the Plan for Victoria PDF URL with `https://www.planning.vic.gov.au/__data/assets/pdf_file/0033/739473/Final-Plan-for-Victoria-For-Web.pdf`.
- REQUEST (orchestrator, network): from a network outside the sandbox blocks, save either the Hoddle Grid Plan figure (clause PDF `https://api.app.planning.vic.gov.au/planning/v2/generate/melb/ordinanceId/22784107`) or the City of Melbourne page text that names the bounding streets under `docs/progress/evidence/D-CONTEXT-DATA/`. Agent D then derives the outline from the OSM street centrelines of the named streets with measured widths and half-width uncertainty.
- REQUEST (contracts/E): with 9 existing markers the `CONTRACTS.md` §7 floors (≥8 desktop / ≥6 phone) are now satisfiable; note that Box Hill, Broadmeadows and Dandenong are locality anchors (1.5–3 km) — fly-to-centre at zoom 13 lands on the locality interior, not necessarily the station/core.
- REQUEST (orchestrator decision): keep or drop `melbourne-central-city` (locality interior point). Legend wording if kept: "Melbourne central city — strategic place marker (locality anchor), not a boundary".
- Splice `scripts/context/SOURCES-rows.md` into `public/data/SOURCES.md`.

### 10. Risks and follow-up

- Verify the six ACZ schedule texts (Clause 37.08) from an unblocked network.
- Hoddle Grid outline once an official street description or the plan figure is available (`central-city-context.geojson`, test flips from skipped to active).
- Cloverton: Map 12 digitisation with documented georeferencing, or another official point source.
- Re-run the build when Agent A's `lgas.geojson` / `metro-boundary.geojson` land (the coverage test switches to them automatically).

### 11. Next step once upstream PRs merge

Merge `origin/integration/geographic-integrity`, run `node scripts/context/build-context.mjs --evidence docs/progress/evidence/D-CONTEXT-DATA && npm test`, confirm the coverage test reports `metro-boundary.geojson`, and open a follow-up PR with the Hoddle Grid outline if the plan figure or street description has been supplied.
