# Agent E — QA, Accessibility, Visual Regression & Release Verification

**Role:** Quality engineer. **Owns:** test harness, end-to-end/accessibility/visual tests, QA reports and release evidence.

## Read first

Read `spec.md` Sections 6, 10, 12–15 and both `docs/UI-UX-LAWS.md` and `docs/GEOGRAPHIC-BOUNDARIES.md`, plus ownership manifest/contracts.

## Mission

Build a repeatable verification suite that proves geographic integrity and the intended map UX. Start with baseline tests and fixtures while the other agents implement; run integrated tests after merge. Do not repair product code owned by another agent—file a precise issue and return it to that owner/orchestrator.

## Required work

1. Record baseline build/test commands and current failures.
2. Add/extend automated geographic tests for expected 31 LGAs, Mitchell exclusion, no fixed bbox dependency, locality completeness, no unexplained area filtering, geometry validity, perimeter containment and independent geometry comparison.
3. Add map rendering/e2e tests for overview council labels, locality-label suppression, transition zoom, locality zoom, CBD callout, strategic markers, crisp perimeter and regional fade to white.
4. Add responsive screenshots at desktop, narrow desktop and mobile; include overview, transition, inner-city and outer-fringe states.
5. Test keyboard operation, focus, contrast, accessible names, touch targets and `prefers-reduced-motion`.
6. Add fail-closed release test: critical geographic QA failure must not overwrite last-known-good data.
7. Produce a final QA report with commands, pass/fail, screenshots, environment, commit SHA and limitations.

## Ownership boundary

Only paths assigned in `OWNERSHIP-MANIFEST.md`, typically e2e/accessibility/visual test harness, test fixtures when assigned, and `docs/QA-REPORT.md`. Do not edit production geographic scripts, map layers, app shell or shared package files without orchestrator assignment.

## Definition of done

Integrated test suite passes or all residual failures are explicitly documented and accepted by orchestrator. Evidence must correspond to the final integration commit. End with `AGENT E — DONE` or `AGENT E — BLOCKED` and full session report.
