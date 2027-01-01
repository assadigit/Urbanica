# Visual baseline (refactor sprint, decision D7)

Reference screenshots of the application exactly as it was before any Wave 1
refactor PR: the seven `docs/UI-UX-LAWS.md` §8 views on the six Playwright
projects of `playwright.config.ts`. Every lane's "no visual change" claim and
A9's review compare against these pictures.

Captured from `refactor/integration` `2efeb25d60aa9a02302369c4a4952e0bc0be9310`.
For the application (`src/`, `index.html`, `public/`) that commit is
identical to `main` `7389aeb1b6efc081d31a3ce7e57ab759b09f50ca`:
`git diff --stat 7389aeb1 2efeb25d -- src index.html public` is empty, and
`manifest.json` records the three tree ids that prove it per path.

**This is a review reference, not a gate.** Nothing here runs in
`npm run e2e` or CI, no spec gained a `toHaveScreenshot` assertion, and the
R10 checks are untouched (ruling R10).

## Layout

```
tests/e2e/visual-baseline/
  README.md            this file
  manifest.json        one entry per PNG: view, project, viewport, camera,
                       source SHA, capture time, size, sha256, settle readings
  <project>/<view>.png e.g. chromium-desktop/desktop-overview.png
```

## Views

| View | Projects | How the camera is placed (committed helpers in `scripts/e2e/lib/camera.mjs`) |
|---|---|---|
| `desktop-overview` | desktop | the app's own opening camera |
| `narrow-desktop` | desktop | the opening camera at 1024×768 |
| `mobile-overview` | phone | the app's own opening camera |
| `transition-zoom` | all | the Zoom in button from the opening until `data-zoom-band` reads `transition` (zoom 10.3 desktop, 10.2 phone) |
| `locality-inner` | all | `flyToCentre("melbourne-central-city")` — the CBD at zoom 12 |
| `locality-fringe` | all | `flyToCentre("frankston")` — Frankston at zoom 12 |
| `legend-open` | all | the information card ("Councils & centres") and the map key open. Both are open by default on desktop, so this view equals `desktop-overview` there; on phones the information card is the expanded bottom sheet |
| `map-key-open` | phone | the map key over the collapsed sheet (the expanded sheet covers it in `legend-open`) |

Projects: `chromium-desktop`, `chromium-phone`, `webkit-desktop`,
`webkit-phone`, `firefox-desktop`, `firefox-phone` — read from
`playwright.config.ts`, so the viewport, device scale, user agent and the
Firefox WebGL preferences are exactly the gates'.

36 PNGs in total: 6 per project (the two overview sizes, the four shared views, and one
phone-only map-key view).

## Regenerate

```sh
npm ci
npx playwright install chromium webkit firefox    # add --with-deps where you have root
node scripts/e2e/visual-baseline.mjs --out /tmp/baseline-after
```

The script builds (`npm run build`, or `--skip-build` to serve the existing
`dist/`), serves the build with `scripts/e2e/serve.mjs` and the committed
detail-tile fixture (`tests/fixtures/detail-tiles`, as the gates' webServer
does), and captures every view in a fresh browser context. Useful options:
`--projects chromium-desktop,chromium-phone`, `--views overview,legend-open`,
`--port`.

On Linux without a display, run it under Xvfb as the CI workflow does:
`xvfb-run --auto-servernum node scripts/e2e/visual-baseline.mjs …` (Firefox
needs an X display for GLX).

Each view is written only once the page has settled — `data-map-ready`,
the map loaded and idle, fonts and images done, no animation running, no
request in flight — and two screenshots 500 ms apart are byte-identical.
A view that never settles fails the run (exit 1) instead of persisting a
frame that cannot be reproduced.

One engine quirk needs a documented step. The app's labels and markers are
composited layers (`will-change: transform`) that the camera moves, and
Chromium keeps the raster it took while they were moving: after the same
fly-to, six fresh sessions produced six different frames with identical
label positions (the glyph raster phase depended on how the camera had
arrived; up to 3.9 % of the pixels, all inside label text). Once the page
has settled, the script therefore drops `will-change` on every composited
overlay of the map shell for two frames and restores it, so the engine
rasterises each overlay at its final position — the canonical frame any
later repaint (a hover, a resize) shows, and the same one in every
session. The manifest records this under `settle.rasterNormalisation`
and the number of re-rastered overlays per view. Nothing else in the page
is touched. Motion is not emulated: the shots are the
normal-motion end state (`reducedMotion: "no-preference"` in the manifest);
colour scheme and time zone are pinned and recorded.

## Compare

```sh
node scripts/e2e/visual-baseline.mjs --compare tests/e2e/visual-baseline /tmp/baseline-after
```

For every PNG: `byte-identical` means the same pixels. Otherwise the output
gives the number and bounding box of differing pixels (via `sharp`), and
any view whose camera, viewport or overlay readings changed between the two
manifests. Exit status 1 when anything differs.

Compare like with like. A screenshot depends on the browser build, the GL
renderer and the system fonts (`manifest.json → environment` records the
Playwright and browser versions and the GL renderer string; the app uses
the system sans-serif stack). If your environment differs from the
manifest's, first regenerate the baseline at the base commit in your
environment, then capture your branch in the same environment, and compare
those two captures:

```sh
git checkout <base-commit> && node scripts/e2e/visual-baseline.mjs --out /tmp/before
git checkout <your-branch> && node scripts/e2e/visual-baseline.mjs --out /tmp/after
node scripts/e2e/visual-baseline.mjs --compare /tmp/before /tmp/after
```

## Determinism

The committed set was captured twice in the same environment and the two
captures compared with `--compare`: every PNG byte-identical, every camera
and overlay reading identical, no masking (see the PR body for the run
details).
