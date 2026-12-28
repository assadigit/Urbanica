# Agent Rules — geographic-integrity pack (read before any work)

These rules apply to every pack agent (A–E). Your brief adds the work; this file fixes how to work. `spec.md`, `docs/UI-UX-LAWS.md` and `docs/GEOGRAPHIC-BOUNDARIES.md` remain the product laws.

## 1. Your workspace

- Work **only** inside your own worktree (`/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/<name>`) on your own branch `agent/<letter>-<role>`. Never touch another worktree, the orchestrator's clone, `main` or `integration/geographic-integrity`.
- `node_modules` in your worktree is a symlink to a shared install. **Never run `npm install`, `npm ci` or `npm update`**; `package.json` / `package-lock.json` are orchestrator-owned. If you truly need a dependency, write a `REQUEST:` with the exact pinned version and licence and carry on without it.
- Branch start: the contract commit named in your brief. If you are told to integrate newer work, merge `origin/integration/geographic-integrity` into your branch (`git merge`, never rebase shared history, never force-push).
- Sandbox: 2 CPUs, ~4 GB free RAM. Run heavy steps one at a time; keep temporary files in `/tmp`.

## 2. Ownership

- Change only paths listed under your letter in `orchestrator/OWNERSHIP-MANIFEST.md`. `scripts/ci/lane-check.mjs` rejects anything else in CI and the orchestrator reviews diff scope before reading the code.
- Need a change outside your paths? Write `REQUEST:` in your progress file — exact path, reason, proposed diff — and continue with a stand-in that lives in your own paths.
- Never weaken or delete a test you did not write to make a gate pass. If a test is wrong, say so with evidence in your report.
- Never edit `orchestrator/**`, `spec.md`, `src/core/**`, `package*.json`, `.github/**`, `scripts/ci/**`, `README.md`, `docs/SPEC.md`, `public/data/SOURCES.md`.

## 3. Git and pull requests

- Commit small and often; messages in the repository style (`data: …`, `map: …`, `ui: …`, `context: …`, `tests: …`, `docs(progress): …`). No attribution trailers.
- Push: `git push -u origin agent/<letter>-<role>` (credentials are stored; do not print or commit any token).
- Open the pull request with the GitHub CLI, targeting the integration branch:
  `gh pr create --base integration/geographic-integrity --head agent/<letter>-<role> --title "<type>: <summary>" --body-file /tmp/pr-body.md`
  The body lists: what changed, why, how it was verified (commands + results), evidence paths, REQUESTs and known limitations.
- No force-push. No direct pushes to `main` or the integration branch. No `wrangler deploy`, no deployment, no production data publication — the orchestrator does those after every gate passes.
- Before you push, run the gates that apply to your change and paste the real results in your report: `npm run lint`, `npm test`, `npm run build`; for anything visible also `npm run build && node scripts/e2e/serve.mjs --port 4173 &` + Playwright Chromium (see §5). Never claim a command you did not run.

## 4. Evidence standard (geography, context, visuals)

- No geographic claim from a picture, the visual concept or a screenshot. Cite the live source URL, the query, the retrieval timestamp (UTC), feature counts and the source's own metadata.
- Keep source geometry and derived/digitised/simplified geometry visibly distinct in data (`geometryStatus`), copy and reports.
- If a source cannot be reached or its meaning is ambiguous, mark the item **blocked** in your report and omit it; never guess a coordinate, name or boundary.
- Screenshots: real browser (Playwright Chromium is installed), desktop 1280×800 and phone 390×844, saved as PNG under `docs/progress/evidence/<LETTER>-<ROLE>/` (at most 10 files, each under 400 KB). Note the viewport and the commit in the file name or report.

## 5. Running the app for visual checks

```bash
npm run build                                   # tsc --noEmit && vite build → dist/
node scripts/e2e/serve.mjs --port 4173 &        # gzip + SPA fallback, like Cloudflare
# then drive http://127.0.0.1:4173 with Playwright (chromium) or the agent-browser skill
```
Kill the server when done (`kill %1` or `pkill -f serve.mjs`). If another worktree's server is already on 4173, use `--port 4174`.

## 6. Session report (mandatory, committed to your progress file)

Write `docs/progress/<LETTER>-<ROLE>.md` with these sections, commit it, and return the same content in a compact form (≤ 60 lines) as your final message:

1. `AGENT <X> — DONE` or `AGENT <X> — BLOCKED` (with the exact blocker).
2. Base/contract commit SHA, branch, worktree.
3. Files created/modified (exact paths).
4. Summary of changes and the design/data decisions you made.
5. Commands run and their pass/fail results (verbatim numbers).
6. Tests, screenshots and evidence produced (paths).
7. Source URLs, retrieval dates, metadata and unresolved limitations (A and D).
8. Commit SHA(s) and PR number/URL.
9. REQUESTs to the orchestrator / other agents (path, reason, proposed diff) and proposed replacement text for shared docs.
10. Risks and follow-up work.
11. The exact next step for your workstream once the upstream PRs merge.

Do not write "done" for anything you did not run.
