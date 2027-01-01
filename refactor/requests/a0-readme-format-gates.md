# Request a0-readme-format-gates — README's gate list

From: A0 (Wave 0). Not a blocker for A0; coordination only. README.md is A8's (root documentation; "coordinate README with A0 when shared").

## Exact path
`README.md`, section "Install and run the gates" (the fenced block and the paragraph after it).

## Reason
A0's Wave 0 PR adds `npm run format` and `npm run format:check` (Biome 2.6.12, already a devDependency; scope in `biome.jsonc`) and a CI format ratchet for pull requests. README is the document AGENTS.md routes to for "how to run the gates", so it is now incomplete.

## Proposed change (after READY, in A8's normal work)
- Add to the fenced block:
  `npm run format        # biome format --write (src, tests, scripts, root code configs — biome.jsonc)`
  `npm run format:check  # same scope, check only`
- One sentence: CI checks formatting only on the files a pull request touches (`format:check -- --changed --since=origin/<base>`); 211 files are not yet formatted and are formatted when touched, never in one sweep.
- If the orchestrator merges A0's budget-on-release-PR change, the sentence "measured on `main` only" becomes "measured on every push to `main` and on the release PR".

## Blocker
None for A0. A0 will not edit README.md in Wave 0.
