# A7 reconnaissance — evidence

Raw observations behind `refactor/status/a7.md`. Everything here was read-only.
Times are UTC. Repository: `assadigit/Urbanica` (public). `main` @ `7389aeb1b6efc081d31a3ce7e57ab759b09f50ca`; `refactor/integration` @ `f43580f164d2f78e9f4de6cb45bab2b016f93ba2`.

## A. Workflow runs on `main` (last ten pushes)

| CI run (quality + deploy) | E2E run for the same commit | E2E outcome | Deploy finished before E2E concluded? |
|---|---|---|---|
| #388 — 2.5 min (quality 1.4, deploy 0.9) | #368 — 28.6 min | Chromium 14.1 · WebKit 15.7 · Firefox 9.5 · budget 1.3, success | yes |
| #387 — 2.1 min (quality 1.2, deploy 0.9) | #367 — 19.3 min | Chromium 14.2 · WebKit 18.6 · Firefox 10.5 · budget 1.1, success | yes |
| #386 — 1.9 min | #366 — 3.6 min | **cancelled** | yes; E2E never concluded |
| #385 — 2.0 min | #365 — 19.4 min | success | yes |
| #384 — 2.3 min | #364 — 17.5 min | success | yes |
| #382 — 2.3 min | #362 — 19.0 min | success | yes |
| #380 — 2.3 min | #360 — 35.8 min | success | yes |
| #379 — 4.3 min | #359 — 8.7 min | **cancelled** | yes; E2E never concluded |
| #378 — 2.1 min | #357 — 25.2 min | success | yes |
| #377 — 2.2 min | #356 — 18.4 min | success | yes |

The eleventh push before that (`9445b80d`: CI #366 success, E2E #345 cancelled after 32.1 min) is the third cancelled case cited in the status file.
Job-level durations are from the jobs API for the two newest runs; whole-run durations for the rest. A successful CI run on a `main` push includes a successful `deploy` job (its `if:` is true there).

Across the last 60 runs: `quality` 1.1–1.4 min; `deploy` 0.9 min; E2E workflow 13.7–35.8 min (pushes and PRs).
PR runs where E2E failed while CI was green: #354 (E2E, `5bf39566`) with #375 (CI) success; #353 (`d30407e2`) with #374 success.
Cancellation cause: the E2E workflow uses concurrency group `e2e-refs/heads/main`; a queued run is replaced when a newer push queues behind a running one.

## B. PR #131 head `f43580f164d2f78e9f4de6cb45bab2b016f93ba2` — check runs

| Check | Result |
|---|---|
| `lint, test, build, lane check` | success |
| `Playwright — Chromium at desktop and phone sizes` | success |
| `Playwright — WebKit at desktop and phone sizes` | success |
| `Playwright — Firefox at desktop and phone sizes` | success |
| `deploy to Cloudflare` | skipped (push-to-main only) |
| `main-content budget (6 s on the Lighthouse mid-range phone profile)` | skipped (push-to-main only) |

## C. Repository Actions settings (read-only API)

| Setting | Value |
|---|---|
| Default `GITHUB_TOKEN` workflow permissions | `read` (`can_approve_pull_request_reviews: true`) |
| Repository secrets (names only) | `CLOUDFLARE_ACCOUNT_ID` (2026-12-29T15:55:17Z), `CLOUDFLARE_API_TOKEN` (2026-12-29T15:55:16Z) |
| Environments | none |
| Branch protection | `main`: none ("Branch not protected"); `refactor/integration`: none |
| Rulesets | none |
| Code scanning default setup | `not-configured` |
| Dependabot alerts | disabled (API 403) |
| Secret scanning | disabled (API 404) |
| Registered workflows | `CI` (471501187, `ci.yml`, active) · `diag` (471504961, `diag.yml`, active, no file on any branch, one failed run from deleted `lane/A-diag` on 2026-12-28) · `E2E` (471608062, `e2e.yml`, active) |

## D. Action tags → commit SHAs (API-resolved at 20:30Z)

| Reference in workflow | Tag target | Latest release |
|---|---|---|
| `actions/checkout@v7` | `3d3c42e5aac5ba805825da76410c181273ba90b1` | v7.0.1 (2026-07-20) |
| `actions/setup-node@v7` | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | v7.2.0 (2026-12-02) |
| `actions/upload-artifact@v4` | `ea165f8d65b6e75b540449e92b4886f43607fa02` | v7.0.2 (2026-10-07); the v4 upload step still succeeded on runs 52964842075 and 52961554775 |

Re-resolve before pinning: a floating tag may have moved since.

## E. Production response headers (`https://melbourne.urbanica.workers.dev`, ~20:30Z)

| Path | Status | `content-type` | `cache-control` | `etag` | `cf-cache-status` |
|---|---|---|---|---|---|
| `/` | 200 | text/html | public, max-age=0, must-revalidate | none | HIT |
| `/data/suburbs.geojson` | 200 | application/geo+json | public, max-age=0, must-revalidate | `W/"75e6d3dc…"` | HIT |
| `/data/metadata.json` | 200 | application/json | public, max-age=0, must-revalidate | `W/"c15295c4…"` | HIT |
| `/assets/index-BYKLZWFf.js` | 200 | text/javascript | public, max-age=0, must-revalidate | `W/"550b7551…"` | MISS |
| `/photos/abbotsford-500.webp` | 200 | image/webp | public, max-age=0, must-revalidate | `"42b18ff2…"` | MISS |
| `/research/melbourne-top-100-attractions.xlsx` | 200 | application/vnd.openxmlformats-officedocument.spreadsheetml.sheet | public, max-age=0, must-revalidate | `"e5d0e86b…"` | MISS |
| `/nonexistent-path-a7-probe` | **200** | text/html (SPA fallback) | public, max-age=0, must-revalidate | none | HIT |

Present on every response: `server: cloudflare`, `cf-ray`, `nel`, `report-to`, `alt-svc`. Absent on every response: `content-security-policy`, `x-content-type-options`, `x-frame-options`, `referrer-policy`, `permissions-policy`, `strict-transport-security`.
A conditional `GET /` with `If-None-Match` returns 200 (no ETag on the HTML).

## F. Scratch build of `main@7389aeb1` (Node 24.24.0; `npm ci` then `npm run build`; both exit 0)

| Measure | Value | Cloudflare limit (Free) |
|---|---|---|
| Files in `dist/` | **14,029** | 20,000 per version (Paid 100,000) → 70.1 % used |
| `dist/data/` | 12,472 (12,446 `detail/*.pbf`) | |
| `dist/assets/` | 553 (550 `.js`, 3 `.css`) | |
| `dist/photos/` | 960 | |
| Largest file | 2.78 MiB `data/search-index.json` | 25 MiB per file |
| Next largest | 1.49 MiB `assets/index-BYKLZWFf.js` (gzip ≈ 430 KB) | |
| Total `dist/` | 127 MB | — |
| `_headers` rules / line length | plan uses < 10 | 100 / 2,000 characters |

`npm ci` warning: "5 packages have install scripts not yet covered by allowScripts" (better-sqlite3 13.2.0 and 12.11.1, esbuild 0.28.2, msgpackr-extract 3.0.7, one more).
Lockfile (version 3): `wrangler` 4.177.0, `@playwright/test` 1.66.1, `@biomejs/biome` 2.6.12 — all with integrity hashes.

## G. Application facts a CSP must respect (`git grep` over `src/`)

| Fact | Where | CSP consequence |
|---|---|---|
| Worker script set to a same-origin asset URL in production; blob URL in development only | `src/map/worker.ts` | `worker-src 'self'` (+ `blob:` only if the test shows it is needed) |
| Elevation tiles fetched cross-origin with `mode: "cors"` from `https://s3.amazonaws.com/elevation-tiles-prod/terrarium` | `src/toolkit/elevation/tiles.ts` | `connect-src https://s3.amazonaws.com` |
| Object URLs for export; landmark pictures embedded as data URLs | `src/toolkit/ToolkitBar.tsx`, `src/toolkit/export/*` | `img-src data: blob:` |
| React inline `style={{…}}` (11 sites) and MapLibre's own style handling | various | `style-src 'unsafe-inline'` |
| No `glyphs` in the map style; no `@font-face`; no geolocation, camera, microphone, clipboard or fullscreen calls | `src/map/style.ts`, whole `src/` | no font or permissions exceptions |
| External links only as `<a target="_blank" rel="noreferrer">` | `src/features/*`, `src/media/*`, `src/layers/landmarks/Card.tsx` | none (navigation is not restricted by CSP) |
| Client-side routes `/` and `/suburbs/:suburbId` | `src/app/App.tsx` | `not_found_handling: "single-page-application"` must stay |
| Missing detail tiles are recognised by the `200 text/html` SPA answer | `src/map/tileProtocol.ts` | the SPA answer must stay |

## H. Secret hygiene checks

- History scan: `git log --all -p` filtered for `github_pat_`, `ghp_`, `gho_`, `cfut_`, `CLOUDFLARE_API_TOKEN=<literal>`, `sk-ant-`, `AKIA`, `-----BEGIN … PRIVATE KEY-----` — no matches. Tracked files matching `\.env|credential|secret|\.pem|\.key|\.netrc|token`: only `src/design/tokens.css` and `tokens.test.ts` (design tokens).
- Removed one-off workflow `delete-old-worker.yml` (added `b0963ba6`, removed `6e44c474`): `permissions: contents: read`, `workflow_dispatch` only, secrets in job env, guards before deletion, no echo of the token; its two dispatch runs failed and the file was then removed.
- Cloudflare token supplied in A7's brief: `GET /user/tokens/verify` → `{"success":false,"errors":[{"code":1000,"message":"Invalid API Token"}]}` at 20:37Z. Not used for anything else; not stored.
- GitHub token: passed per command as `GH_TOKEN` through a one-shot in-memory credential helper (`credential.helper` cleared, no store/cache), never written to `.git/config`, a remote URL or a file.

## I. Sources consulted

- `refactor/SPRINT-KIT.md`, `AGENTS.md` (integration), `.agent-workflow/prompts/SESSION_FINALIZATION_PROTOCOL.md`, `PARALLEL_AGENT_PROTOCOL.md`, board `refactor/status/orchestrator.md` @ `refactor/o-board` (rulings R1–R7).
- `.github/workflows/ci.yml`, `.github/workflows/e2e.yml`, `scripts/ci/lane-check.mjs`, `wrangler.jsonc`, `package.json`, `package-lock.json`, `playwright.config.ts`, `vite.config.ts`, `README.md`, `orchestrator/BASELINE.md`, `orchestrator/FINALIZATION-DETAIL.md`.
- Cloudflare docs: Workers Static Assets — Headers (<https://developers.cloudflare.com/workers/static-assets/headers/>), overview (<https://developers.cloudflare.com/workers/static-assets/>), platform limits (<https://developers.cloudflare.com/workers/platform/limits/>), all "last updated Dec 22, 2026".
- GitHub REST API v3 for the repository, read-only.
