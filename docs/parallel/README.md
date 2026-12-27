# Building with several AI sessions at once

Use this **instead of** ../START-PROMPT.md. SPEC.md stays the source of truth.

## The waves
| Wave | Sessions | Who |
|---|---|---|
| 0 | 1, alone | Foundation: skeleton, shared contracts, checks, risk tests (M0). **Owner approves before wave 1** |
| 1 | 5 at once | Data, Design, Map, Interface, Content |
| 2 | 1, alone | Integrator: merge, fix joins, full tests, deploy |

Optional in wave 1 or 2: a read-only reviewer that checks content facts against sources and comments on pull requests. It commits nothing.

## Why sessions do not collide
1. **Own copy and branch.** Each session has its own clone and works on `lane/<name>`.
2. **Own folders.** lanes.json lists what each lane may change. The foundation adds a check, run with the lanes.json from `main`, that fails a pull request touching anything else.
3. **Contracts first.** Data shapes, component names and props, layer manifest, routes and sample data exist before wave 1. Lanes build against them, not against each other.
4. **Shared files are frozen.** The foundation installs every dependency and creates every route and component stub. Wave 1 does not edit package.json or the app shell.
5. **Own notes file.** Each lane writes only docs/progress/<lane>.md, including any `REQUEST:` for a shared change. The integrator handles requests.

GitHub's free plan cannot protect `main` in a private repository, so these rules rest on the prompts and the check. **Only the integrator merges.**

## How to run it
1. Open one session, paste lanes/0-foundation.md. Approve its report and let it merge.
2. Open five sessions. Paste one lane file into each. Give each its own working folder.
3. When all five have open pull requests with passing checks, open one session with lanes/6-integrator.md.

Run browser tests on pull requests only, to save the free automation minutes.
