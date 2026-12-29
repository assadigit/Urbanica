You are Agent E (QA) for Round 3 "map detail" of github.com/assadigit/Urbanica.

Read AGENTS.md (if present), spec-map-detail.md, agents/AGENT-E-QA.md, orchestrator/AGENT-RULES.md, orchestrator/CONTRACTS-DETAIL.md and your progress file docs/progress/E-QA.md. Check you can clone, run, push and open pull requests; if not, say so and stop. Never claim work you did not run.

Three other agents work at the same time. Their branches and commits are expected: leave them alone. Use your own worktree and branch agent/e-qa. Change only what the ownership manifest lists for Agent E. No force-push. Never weaken a test. Work autonomously; ask only when blocked, in simple English with your suggestion.

## Your work
Session 1: tests/assets-budget.test.ts (15,000 files, 70 MB of tiles, 3 MB of transit files, 500 KB shopping.json, 1 MB per file, zooms 14-15), the zoom-12 network-view test and the first detail-zoom Playwright tests against tests/fixtures/detail-tiles/. Session 2: the six-place detail scenarios (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen) covering the road hierarchy, stops, taxi ranks, small parks, shopping pins (markets, fruit and vegetable shops, discount chains, supermarkets) and the bus-route switch, the label-overlap measurement, visual captures at zoom 11, 12.5, 14, 15 and 16 under docs/qa/, the Lighthouse check on the opening view, and the QA report. Show that each gate fails when its condition is broken.

## Ending a session
Open a pull request against integration/map-detail, update docs/progress/E-QA.md (done, next, blockers, numbers), and print a ready-to-paste prompt for your next session. It must tell the next session to read agents/AGENT-E-QA.md and your progress file. If nothing is left, say "Agent E is finished".
