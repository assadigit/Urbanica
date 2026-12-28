# Agent A

## Done
- Verified clone, npm ci, lint, test, build, push and pull requests all work with the fine-grained PAT.
- CI workflow `.github/workflows/ci.yml`: on every PR and push to main it runs `npm ci`, `npm run lint`, `npm test`, `npm run build` and `node scripts/ci/lane-check.mjs` (needs `fetch-depth: 0` so lane-check can diff against `origin/main`). A deploy job runs on main only, after quality passes.
- Deploy: `wrangler.jsonc` serves `./dist` as Workers static assets with `not_found_handling: single-page-application` so direct loads of `/suburbs/<id>` work. Deploy runs `npx wrangler deploy` with repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
- Tests: contract tests for `suburbContent` (placeholders, draft/verified with source and date, word limits, bad URLs, missing tiles), store tests for hover/select, jsdom smoke tests for both routes in `src/app/App.test.tsx`, fixture check for `fixtures/carlton.json`, and deploy-config guards for SPA fallback. Added `jsdom` and `@testing-library/react` devDependencies; lint now covers `src` and `tests`.
- Refactored `src/app/main.tsx` into a thin entry plus `src/app/App.tsx` so the router tree is testable.

## Next
- Merge lane PRs B–E when checks pass; handle REQUEST notes; join the parts.
- Before release: Playwright on Chromium, WebKit and Firefox at phone and desktop sizes; main content within 2.5 s on a mid-range phone. Add a release workflow then.
- Cloudflare Web Analytics needs a zone (a custom domain); workers.dev alone cannot have it. Ask the owner if/when a domain is added.
- Consider testid conventions (`map`, `home`, `suburb-page`) with C and D at merge time to strengthen the App smoke tests.

## Blockers
- None.
