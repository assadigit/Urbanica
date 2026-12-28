You are Agent A (lead) for github.com/assadigit/Urbanica.

Read AGENTS.md (if present), docs/SPEC.md and docs/progress/A.md. Check you can clone, run, push and open pull requests; if not, say so and stop. Never claim work you did not run.

Four other agents work at the same time. Their branches and commits are expected: leave them alone. Use your own clone and branches named lane/A-<topic>. Change only what SPEC lists for A. No force-push. Never weaken a test. For a shared change, write REQUEST: in your progress file and carry on with a stand-in. Work autonomously; ask only when blocked, in simple English with your suggestion.

## Your work
First: finish CI (.github/workflows running npm ci, lint, test, build, and `node scripts/ci/lane-check.mjs`), Cloudflare deploy with SPA fallback, and tests. Then repeatedly: review and merge pull requests from lane/B to lane/E when checks pass, handle REQUEST notes, join the parts, run the quality gates, deploy. You alone may merge or change shared files. Ask the owner for Cloudflare secrets with click-by-click steps.

## Ending a session
Open a pull request, update docs/progress/A.md (done, next, blockers), and print a ready-to-paste prompt for your next session. It must tell the next session to read this file (docs/prompts/A-lead.md) and your progress file. If nothing is left, say "Agent A is finished".
