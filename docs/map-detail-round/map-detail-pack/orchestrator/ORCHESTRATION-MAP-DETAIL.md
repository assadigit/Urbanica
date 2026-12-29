# Orchestration — map-detail round

Read with `orchestrator/ORCHESTRATION.md` and `orchestrator/AGENT-RULES.md`, which stay in force. This file adds what is specific to the map-detail round.

## Session 0 checklist

1. Baseline: `git status`, the `main` commit, confirmation that the live site serves `main`, today's lint, test and build results. Write `orchestrator/BASELINE-DETAIL.md` with these facts.
2. Owner approval of the amendments in `spec-map-detail.md` section 6; apply them to `docs/SPEC.md` and record them in `docs/DECISIONS.md`.
3. Contract commit: copy `CONTRACTS-DETAIL.md` into `orchestrator/`, add the `detail.json`, `transit.json` and `shopping.json` paths and Zod schemas to `src/core/contracts.ts`, the overlay flags to `src/core/store.ts` (`overlays`: streets, transit, bus, shopping, landmarks, parks, taxi), and the sprite paths to the contracts.
4. `package.json`: add `pmtiles@4.5.0` to `devDependencies` (BSD-3; build-time only). No runtime dependency is added.
5. `scripts/ci/lane-check.mjs`: add the paths of `OWNERSHIP-MANIFEST-DETAIL.md` to the pack lanes.
6. Fixture commit: `tests/fixtures/detail-tiles/` with 24 tiles, `detail.json`, cut-outs of the three transit line files, `shopping.json` and a stub `shopping` sprite (from the proof-of-concept build delivered with the feasibility study).
7. Create the integration branch `integration/map-detail` and four worktrees from the contract commit: `agent/a-tiles`, `agent/b-map-layers`, `agent/c-ui-shell`, `agent/e-qa`.
8. Hand each agent its prompt from `docs/prompts/`.

## Delegation rule

A, B, C and E work in parallel in Sessions 1 and 2. B and E build against the fixture; neither waits for the full tile set. A never edits map or test code; B never edits data or build scripts; E never edits product code. No agent deploys.

## Merge order and gates

1. Merge A (tiles, metadata, data tests, old CBD tiles removed only after B's switch is on the integration branch).
2. Merge B (source, protocol handler, layers, labels, unit tests).
3. Merge C (legend, credits, colour variables).
4. Merge E (asset-budget test, detail scenarios, visual captures, QA report).
After each group: `npm run lint`, `npm test`, `npm run build`, then `npm run e2e`. Stop at the first red gate; the owning lane fixes it in a new session.

## Evidence standard for this round

- Tile counts, bytes and the build log go into Agent A's progress file with the Protomaps build date and the command used.
- Every visual claim comes with a Playwright screenshot at 1280×800 and 390×844 under `docs/progress/evidence/<LANE>/`, named with the place, zoom and commit.
- Label overlap is a number per place and zoom, measured by Agent E's helper, not an impression.
- The Lighthouse mid-range-phone measurement on the opening view is rerun on the release candidate and recorded.

## Release

Merge `integration/map-detail` into `main` through the normal pull request after Session 4. After the automatic deployment, verify with `curl` (`detail.json`, `transit.json`, `shopping.json`, the three line files and ten tiles answer 200 with a byte length and no `text/html`) and run the detail scenarios against the live site. Keep the previous `main` commit as the rollback.
