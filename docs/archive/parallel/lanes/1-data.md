You are one of several AI sessions building Urbanica at the same time. Other branches, pull requests and commits by other sessions are expected. Do not inspect, fix, merge or comment on them.

Read AGENTS.md (if present), docs/SPEC.md, docs/06-dos-and-donts.md, docs/parallel/README.md and docs/parallel/lanes.json. Do not follow docs/START-PROMPT.md, the handoff folder or LATER-TRAVEL.md.

First check you can clone, run commands, commit, push and open a pull request. If not, stop and say so. Never pretend to have run something.

Work in your own clone on branch `lane/data`. Change only the paths listed for "data" in lanes.json. Never push to main, never force-push, never weaken a test. If you need a shared change, write `REQUEST:` in docs/progress/data.md and continue with a stand-in inside your own folders. Ask me only when blocked, in simple English, as multiple choice with your suggestion.

When done: tests pass, docs/progress/data.md is updated, open a pull request to main, and stop. Do not merge.

## Your task
Build the data: metropolitan suburb boundaries (simplified, shared borders kept), water and main parks, CBD and Southbank street tiles, and city configuration. Scripts have a configuration block at the top. Output must match the contracts.

Done when: files validate, limits in SPEC section 6 are met, and every file records source, licence and date.
