# Ownership Manifest — complete before agent implementation

**Base commit SHA:** TODO  
**Integration branch:** TODO  
**Contract version/commit:** TODO

The orchestrator must replace every TODO and map these proposed lanes to actual repository paths. Each path may have exactly one owner.

| Exact path/glob | Owner | Notes / shared contract? |
|---|---|---|
| TODO geographic source/config/build paths | Agent A | No frontend changes |
| TODO map layers/adapters/rendering paths | Agent B | No source-data generation |
| TODO app shell/components/styles paths | Agent C | Exclude map-layer files |
| TODO context data/scripts/docs paths | Agent D | CBD/activity-centre only |
| TODO e2e/accessibility/visual test paths | Agent E | Test harness and QA reports |
| TODO shared schemas/contracts/package files | Orchestrator | Agents request changes; no concurrent edits |

## Branch/worktree registry

| Agent | Branch | Worktree path | Base SHA | PR |
|---|---|---|---|---|
| A | `agent/a-geography` | TODO | TODO | TODO |
| B | `agent/b-map-layers` | TODO | TODO | TODO |
| C | `agent/c-ui-shell` | TODO | TODO | TODO |
| D | `agent/d-context-data` | TODO | TODO | TODO |
| E | `agent/e-qa` | TODO | TODO | TODO |
