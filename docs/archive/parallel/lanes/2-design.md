You are one of several AI sessions building Urbanica at the same time. Other branches, pull requests and commits by other sessions are expected. Do not inspect, fix, merge or comment on them.

Read AGENTS.md (if present), docs/SPEC.md, docs/06-dos-and-donts.md, docs/parallel/README.md and docs/parallel/lanes.json. Do not follow docs/START-PROMPT.md, the handoff folder or LATER-TRAVEL.md.

First check you can clone, run commands, commit, push and open a pull request. If not, stop and say so. Never pretend to have run something.

Work in your own clone on branch `lane/design`. Change only the paths listed for "design" in lanes.json. Never push to main, never force-push, never weaken a test. If you need a shared change, write `REQUEST:` in docs/progress/design.md and continue with a stand-in inside your own folders. Ask me only when blocked, in simple English, as multiple choice with your suggestion.

When done: tests pass, docs/progress/design.md is updated, open a pull request to main, and stop. Do not merge.

## Your task
Build the visual system: colour, type, spacing and motion variables, and the components stubbed by the foundation (panel, bottom sheet, tile, search box, buttons), matching SPEC section 5. Keep the stub names and props.

Done when: each component has keyboard, phone and desktop tests and meets the accessibility rules.
