# Ownership Manifest — Geographic Integrity & Map Experience pack

**Pack:** `urbanica-multi-agent-pack.zip` v1.0 (extracted: `spec.md`, `agents/`, `docs/{UI-UX-LAWS,GEOGRAPHIC-BOUNDARIES,PHASING-AND-SESSIONS}.md`, `visual/`, `orchestrator/`).
**Pinned base commit:** `51e9f7c29486204c84cc3f8a00656fce405d93db` (`main`, "Add files via upload").
**Integration branch:** `integration/geographic-integrity` (created from the pinned base; promoted to `main` only by the orchestrator after every gate passes).
**Contract version / commit:** `geo-map/1.0` — `249615fc1c3d6f0f4050c6cf4b1f3497277127bd` on `integration/geographic-integrity` (the five agent branches start from it).
**Enforcement:** `scripts/ci/lane-check.mjs` (orchestrator-owned) rejects any `agent/*` branch that changes a path outside its row below, diffed against the pull request's base branch. The orchestrator reviews diff scope before every merge.

> **Letter mapping warning.** The repository's original lanes (`docs/SPEC.md`, `docs/progress/A.md`–`E.md`, `docs/prompts/`) use A = lead, B = data, C = map, D = interface, E = content. **This pack re-maps the letters** (A = geography, B = map layers, C = UI shell, D = context data, E = QA). Pack agents write to `docs/progress/<LETTER>-<ROLE>.md`, never to the legacy `docs/progress/<letter>.md` files. Where `spec.md` §13 refers to "Agent A (Lead)" or "Agent B (Data)" in the old sense, read "orchestrator" and "Agent A (Geography)" respectively.

## 1. File ownership (exactly one owner per path)

| Exact path / glob | Owner | Notes |
|---|---|---|
| `scripts/data/**` (incl. `lib/`, `data.test.mjs`, `README.md`, `SOURCES-rows.md`) | **Agent A** | geographic pipeline + the existing water/parks/streets/stations/landmarks builders (keep them green) |
| `config/city.json`, `config/city.schema.json` | **Agent A** | geographic config; the canonical 31-LGA list lives here |
| `public/data/suburbs.geojson` | **Agent A** | rebuilt; `suburbId` contract stable |
| `public/data/lgas.geojson` | **Agent A** | new |
| `public/data/metro-boundary.geojson` | **Agent A** | new |
| `public/data/regional-context-lgas.geojson` | **Agent A** | new |
| `public/data/metadata.json`, `public/data/qa-report.json` | **Agent A** | new |
| `docs/GEOGRAPHIC-SCOPE.md`, `docs/13-data-sources.md` | **Agent A** | scope decision, terminology, limitations |
| `docs/progress/A-GEOGRAPHY.md`, `docs/progress/evidence/A-GEOGRAPHY/**` | **Agent A** | session report and evidence |
| `src/map/**` (incl. `theme.ts`, `style.ts`, `data.ts`, `MapView.*`, `bounds.ts`, `sample.ts`, `fixtures/`, `zoomBands.ts`, colocated `*.test.ts`) | **Agent B** | map engine, layers, labels, fade, opening camera, attribution line |
| `src/layers/**` | **Agent B** | one module per layer (`lgas/`, `metro/`, `regional/`, `central-city/`, `centres/`, `precincts/` added beside the existing five) |
| `index.html` | **Agent B** | preload links only |
| `docs/progress/B-MAP-LAYERS.md`, `docs/progress/evidence/B-MAP-LAYERS/**` | **Agent B** | |
| `src/design/**` (`tokens.css`, `ui.css`, `Tile.tsx`) | **Agent C** | global design tokens — single owner |
| `src/features/**` (incl. colocated tests) | **Agent C** | shell chrome, search, preview panel, bottom sheet, legend/scope card, council index, key-centres list, credits |
| `src/i18n/**` | **Agent C** | all English strings |
| `src/app/**` (incl. `App.test.tsx`) | **Agent C** | app shell / routing |
| `docs/progress/C-UI-SHELL.md`, `docs/progress/evidence/C-UI-SHELL/**` | **Agent C** | |
| `scripts/context/**` (builders, `*.test.mjs`, `SOURCES-rows.md`) | **Agent D** | context datasets + tests |
| `public/data/central-city-context.geojson` | **Agent D** | new |
| `public/data/strategic-centres.geojson` | **Agent D** | new |
| `public/data/central-precincts.geojson` | **Agent D** | optional |
| `docs/CONTEXT-SOURCES.md` | **Agent D** | source verification, terminology, limitations |
| `docs/progress/D-CONTEXT-DATA.md`, `docs/progress/evidence/D-CONTEXT-DATA/**` | **Agent D** | |
| `tests/**` (vitest gates, `tests/e2e/**`, `tests/fixtures/**`) | **Agent E** | product gates incl. `tests/data.test.ts` |
| `playwright.config.ts`, `scripts/e2e/**` | **Agent E** | browser harness and gzip/SPA test server |
| `docs/QA-REPORT.md`, `docs/SPEC-COMPLIANCE.md`, `docs/qa/**` | **Agent E** | final QA report, clause-by-clause spec compliance matrix, screenshots, checklists |
| `docs/progress/E-QA.md`, `docs/progress/evidence/E-QA/**` | **Agent E** | |
| `src/core/**` (`contracts.ts`, `loader.ts`, `store.ts`, tests) | **Orchestrator** | shared contracts — REQUEST only |
| `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `wrangler.jsonc` | **Orchestrator** | dependency/config changes — REQUEST only |
| `.github/**`, `scripts/ci/**` | **Orchestrator** | CI, deploy, lane check |
| `orchestrator/**`, `agents/**`, `spec.md`, `visual/**`, `docs/UI-UX-LAWS.md`, `docs/GEOGRAPHIC-BOUNDARIES.md`, `docs/PHASING-AND-SESSIONS.md` | **Orchestrator** | the pack |
| `README.md`, `docs/SPEC.md`, `docs/PLAN.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/11-open-questions.md`, other `docs/*.md`, `docs/archive/**`, `docs/assets/**`, `docs/prompts/**`, `BRAND-NAMING-STRATEGY.md` | **Orchestrator** | canonical docs; agents supply exact replacement text in their handoff |
| `docs/progress/A.md` … `E.md` | **Orchestrator** | legacy lane logs — untouched this round |
| `public/data/SOURCES.md` | **Orchestrator** | spliced from `scripts/data/SOURCES-rows.md` (A) and `scripts/context/SOURCES-rows.md` (D) |
| `public/data/water.geojson`, `parks.geojson`, `streets/**`, `stations.geojson`, `landmarks.geojson` | **Orchestrator** (no changes this round) | not regenerated; A's `build-all` must keep producing identical files |
| `content/**`, `fixtures/**`, `urbanica-multi-agent-pack.zip` | **Orchestrator** | out of scope |

Anything not listed is orchestrator-owned.

## 2. Branch / worktree registry

All five branches start from the **same contract commit** on `integration/geographic-integrity` (SHA in `orchestrator/BASELINE.md` §6). Each agent works only in its own worktree; `node_modules` in every worktree is a symlink to the orchestrator's install (do not run `npm install` / `npm ci`).

| Agent | Branch | Worktree | Base | PR target |
|---|---|---|---|---|
| A — Geographic data & boundary integrity | `agent/a-geography` | `worktrees/a-geography` | contract commit | `integration/geographic-integrity` |
| B — Map layers, cartography & labels | `agent/b-map-layers` | `worktrees/b-map-layers` | contract commit | `integration/geographic-integrity` |
| C — UI shell, surfaces & responsive UX | `agent/c-ui-shell` | `worktrees/c-ui-shell` | contract commit | `integration/geographic-integrity` |
| D — CBD & strategic context data | `agent/d-context-data` | `worktrees/d-context-data` | contract commit | `integration/geographic-integrity` |
| E — QA, accessibility, visual regression | `agent/e-qa` | `worktrees/e-qa` | contract commit | `integration/geographic-integrity` |

Worktree root: `/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/<name>`.

## 3. Dependency and integration rules

1. **Shared contracts first.** `orchestrator/CONTRACTS.md` (`geo-map/1.0`) and the `src/core/contracts.ts` types are committed before any agent starts. An agent that needs a contract change files a `REQUEST:` (path, reason, proposed diff) and continues with everything that does not depend on it.
2. **Parallel now:** A (data), C (shell/legend against the contract and synthetic data), D (context research/data), E (harness and contract-driven tests), B (layer/label architecture against synthetic fixtures in `src/map/fixtures/`).
3. **B integrates real files only after the orchestrator accepts A's and D's PRs.** B never invents production geometry, labels, centre coordinates or CBD boundaries.
4. **Merge order:** A → D → B → C → E (E's harness may merge earlier if green on the integration branch). After each merge group the orchestrator runs lint, unit tests, build and the Chromium e2e projects on the integration branch.
5. **Conflicts** touching another owner's files are resolved by the orchestrator (or by asking the owner to rebase); an agent never resolves a conflict by overwriting another owner's work.
6. **No production effects from agent branches:** no `wrangler deploy`, no push to `main`, no force-push, no production data publication. Merging to `main` is the orchestrator's final step and triggers the CI deploy.
7. **Generated data on a branch is staging.** A and D write their products into `public/data/` on their own branch (that is where the app and the tests read them); nothing is published until the integration branch is promoted to `main`.
8. **Docs reconciliation:** A supplies the exact replacement text for the geographic statements in `README.md`, `docs/SPEC.md`, `docs/PROGRESS.md` and `scripts/data/README.md` (the last is A's own file); the orchestrator applies the shared ones on the integration branch so one geographic definition exists everywhere.
