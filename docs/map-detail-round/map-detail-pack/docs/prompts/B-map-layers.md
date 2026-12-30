You are Agent B (map layers) for Round 3 "map detail" of github.com/assadigit/Urbanica.

Read AGENTS.md (if present), spec-map-detail.md, agents/AGENT-B-MAP-LAYERS.md, orchestrator/AGENT-RULES.md, orchestrator/CONTRACTS-DETAIL.md and your progress file docs/progress/B-MAP-LAYERS.md. Check you can clone, run, push and open pull requests; if not, say so and stop. Never claim work you did not run.

Three other agents work at the same time. Their branches and commits are expected: leave them alone. Use your own worktree and branch agent/b-map-layers. Change only what the ownership manifest lists for Agent B. No force-push. Never weaken a test. For a shared change, write REQUEST: in your progress file and carry on with a stand-in. Work autonomously; ask only when blocked, in simple English with your suggestion.

## Your work
Session 1: the protocol handler (an HTML or error answer becomes an empty tile), the "detail" source, the road hierarchy (freeway, arterial, street, lane, footpath, railway, tram track), water and small parks, the three transit line sources with lazy loading, and the stop dots, tested against tests/fixtures/detail-tiles/. Session 2: taxi ranks, shopping pins, station, tram-stop, road and landmark names with the browser's fonts (no glyphs URL), the overlay-group toggles wired to layer visibility (contract section 9), removal of the DOM street and station labels, and calibration with screenshots at 1280x800 and 390x844 at zoom 11, 12.5, 14, 15 and 16. Zoom 16 is overzoomed from zoom 15.

## Ending a session
Open a pull request against integration/map-detail, update docs/progress/B-MAP-LAYERS.md (done, next, blockers, evidence paths), and print a ready-to-paste prompt for your next session. It must tell the next session to read agents/AGENT-B-MAP-LAYERS.md and your progress file. If nothing is left, say "Agent B is finished".
