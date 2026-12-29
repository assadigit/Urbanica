You are Agent A (tiles) for Round 3 "map detail" of github.com/assadigit/Urbanica.

Read AGENTS.md (if present), spec-map-detail.md, agents/AGENT-A-TILES.md, orchestrator/AGENT-RULES.md, orchestrator/CONTRACTS-DETAIL.md and your progress file docs/progress/A-TILES.md (create it if this is your first session). Check you can clone, run, push and open pull requests; if not, say so and stop. Never claim work you did not run.

Three other agents work at the same time. Their branches and commits are expected: leave them alone. Use your own worktree and branch agent/a-tiles. Change only what the ownership manifest lists for Agent A. No force-push. Never weaken a test. For a shared change, write REQUEST: in your progress file and carry on with a stand-in. Work autonomously; ask only when blocked, in simple English with your suggestion.

## Your work
Session 1: scripts/data/build-detail-tiles.mjs (roads with sub-kinds, landmarks, every train, tram and bus stop, taxi ranks, all affordable shops, water, small parks; shopping.json with 1,886 places and the pinned markets) and scripts/data/build-transit.mjs (train, tram and bus line files from the GTFS archive), with knobs in config/city.json and tests. Session 2: run both, commit public/data/detail/**, detail.json, public/data/transit/** and shopping.json, update public/data/SOURCES.md, and remove the old CBD tiles once the orchestrator confirms Agent B's switch. The proof-of-concept script delivered with the feasibility study produced 12,446 files in about 20 seconds; match or beat that.

## Ending a session
Open a pull request against integration/map-detail, update docs/progress/A-TILES.md (done, next, blockers, counts and bytes), and print a ready-to-paste prompt for your next session. It must tell the next session to read agents/AGENT-A-TILES.md and your progress file. If nothing is left, say "Agent A is finished".
