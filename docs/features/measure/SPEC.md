# Spec: map measuring tools and distance circles

Owner: Ali. Approved 29 December 2026. Branch: `feature/measure-tools`. Status: ready to build.

This is an owner-approved addition. It overrides the "Not now: ... distances" line in `docs/SPEC.md` for the three tools below only. Do not edit `docs/SPEC.md`.

## 1. Problem
A visitor cannot tell how far apart two places are, how big an area is, or what lies within a given distance of a point. The City of Melbourne map (https://maps.melbourne.vic.gov.au/) offers distance and area measuring, but the owner found no way to deselect its items. Ours must always be easy to switch off.

## 2. Out of scope
- Saving, share links, export. Everything is gone on reload.
- More than one circle centre.
- A different custom distance for each circle.
- Driving or walking distance, travel time, elevation, snapping to streets.
- More street data, new dependencies, any server or paid service.

## 3. Tools and controls
A vertical toolbar at the top right, below the header (top: 80px; inline-end: 12px), on desktop and phone. Do not put it near the zoom buttons: the phone attribution already sits above them. Three round 44 px buttons with inline SVG icons, accessible names and tooltips: **Measure distance**, **Measure area**, **Distance circles**. A fourth button, **Clear all**, shows only when something is drawn. A small card beside the toolbar (full width under the header on phones) shows the current result, one line of help, the tool's controls and a **×** (turn off) button. The card must not cover the bottom sheet.

### 3.1 On, off, switching (must be exact)
- At most one tool is **active** (receives taps).
- Pressing an inactive tool makes it active. Pressing the active tool again turns it off and removes its drawing. **×** and **Esc** do the same.
- Distance and area replace each other: starting one removes the other's drawing.
- Circles stay visible while you measure distance or area, so both can be used together.
- **Clear all** removes every drawing and turns every tool off.
- With no tool active, the map behaves exactly as it does today.

### 3.2 While a tool is active
- A tap or click adds or moves a point. It never selects a suburb, never highlights on hover and never moves the camera. The cursor is a crosshair.
- Clickable map markers and labels (for example centre markers) let the tap pass through to the map. Zoom buttons and attribution keep working.
- Double-click zoom is off; restore it when the tool turns off.
- Pan, pinch and scroll zoom keep working. A drag of the map never adds a point.

### 3.3 Distance
- Each tap adds a point. Draw the line, a dot per point, a label per segment (hide it if the segment is under 48 px on screen) and the total at the last point and in the card.
- Finish: tap the last point again (within 8 px with a mouse, 22 px by touch; this also covers double-click) or press **Done**. A tap after finishing starts a new line.
- **Undo** button and Backspace/Delete remove the last point. Points can be dragged; values update while dragging.

### 3.4 Area
- Same as distance. From 3 points, fill the shape and show area and perimeter. Tap the first point or **Done** to close.
- If the outline crosses itself, show "Shape crosses itself" in place of the area. Never show a wrong number.

### 3.5 Distance circles
- A tap places the centre. Another tap moves it. The centre can be dragged.
- While this tool is active, picking a different suburb in the search box moves the centre to that suburb's label anchor (`labelAnchor` in `src/map/geometry.ts`). The card then says "Centred on the middle of <suburb>". Existing search behaviour is unchanged.
- **3 circles by default**, evenly spaced. **+** adds one, **−** removes one. Minimum 1, maximum 10; disable the button at the limit.
- Keys: **Space**, `+` or `=` add a circle; `-` removes one. Show "Space" as a hint on the + button (not on touch devices).
- Spacing choices: 250 m, 500 m, 1 km, 2 km, 5 km, 10 km. When the centre is first placed, choose the largest spacing whose third circle fits inside the visible map (else 250 m). After that it changes only when the user picks one.
- **Every circle is labelled with its distance** at its north point, on a white pill. Where labels would overlap, drop inner ones first; the outermost is always labelled. The card lists all radii.

### 3.6 Keyboard
- Listen on `window` in the capture phase, and only while a tool is active. When you handle a key, call `preventDefault()` and `stopPropagation()`, so Esc does not also clear the selected suburb and `+`/`-` do not also zoom the map.
- Ignore keys typed in inputs, textareas, selects, comboboxes and editable elements.
- Space on a button or link focused by keyboard (`:focus-visible`) keeps its normal job. A button that only holds focus after a mouse click must not swallow or toggle on Space: Space adds a circle.
- With the map focused, **Enter** adds a point at the middle of the view (show a centre crosshair).
- Announce results through a polite live region when a point is added or a drag ends.

## 4. Numbers
Compute on a sphere, R = 6371008.8 m. Error against true ground distance is about 0.5 % or less.
- Distance: haversine.
- Area: spherical polygon area, `abs(sum((lon2-lon1) * (2 + sin(lat1) + sin(lat2))) * R*R / 2)`, angles in radians.
- Circle outline: 128 points from the destination-point formula, so the radius is true on the ground.

| Value | Format | Example |
|---|---|---|
| Distance under 1,000 m | whole metres | `850 m` |
| 1 km to under 10 km | 2 decimals | `1.24 km` |
| 10 km and over | 1 decimal | `12.4 km` |
| Circle labels | trim trailing zeros | `500 m`, `1.5 km` |
| Area under 10,000 m² | whole m² | `8,450 m²` |
| 1 ha to under 1 km² | hectares, 1 decimal | `97.7 ha` |
| 1 km² and over | 2 decimals | `12.40 km²` |

Test values (coordinates are [lng, lat]):
- [145,-37] to [145,-38] = 111,195 m (±1).
- [144.9671,-37.8183] to [144.9631,-37.8076] = 1,240.6 m (±0.5) and reads `1.24 km`.
- Square [144.96,-37.82], [144.97,-37.82], [144.97,-37.81], [144.96,-37.81] = 976,777 m² (±50) and reads `97.7 ha`.

## 5. Build design
- All new code in `src/measure/`: `geodesy.ts`, `format.ts`, `store.ts` (zustand, memory only), `strings.ts` (English strings, same pattern as `src/map/mapStrings.ts`), `MeasureTools.tsx`, `MeasureOverlay.tsx`, `measure.css`, and tests beside them.
- Draw with an SVG overlay using `map.project()` and `useOverlayUpdate` (import from `src/map/overlay.ts`). Do not add MapLibre sources or layers and do not touch `style.ts`: there is no glyph server, and the style is rebuilt as data loads.
- The overlay does not take pointer events except on drag handles. Its labels sit above place names. Do not join the label collision registry.
- Keep state in the store, so it survives a visit to a suburb page and is lost on reload. No localStorage, no URL.
- Look: existing tokens from `MapView.css` / `tokens.css`, white surfaces, quiet borders, teal or navy lines. Follow `docs/UI-UX-LAWS.md`. Honour reduced motion.

**The only existing file to change is `src/map/MapCanvas.tsx`:**
1. Render `<MeasureTools suburbs={data.suburbs} />` inside the map.
2. Return early from `onClick` and `onMouseMove` while a tool is active.
3. Make `HoverAtPointer` do nothing while a tool is active.

Anything else needed inside an existing file: stop and report it.

## 6. Working beside other agents
- Use your own fresh clone. Never use another agent's worktree or branch.
- Branch `feature/measure-tools` only. The name is outside the lane check on purpose.
- Never push to `main` (it deploys), never force-push, never rebase. Bring in updates with `git merge origin/main`.
- Do not edit `docs/progress/`, `orchestrator/`, `README.md`, `spec.md`, `package*.json`, `.github/`, `scripts/`, `src/core/`, `src/i18n/`, `src/design/`, `src/features/`, or existing tests.
- Keep your notes in `docs/features/measure/PROGRESS.md`.
- `orchestrator/AGENT-RULES.md` governs lanes A to E. You are not one of them; this spec governs your work.

## 7. Phases
**Phase 1, start now.** Everything in `src/measure/` with unit and component tests. No existing file changes. `npm run lint`, `npm test`, `npm run build` pass. Commit and push.

**Gate before Phase 2.** A visual round is changing `MapCanvas.tsx`. Run `git fetch --prune` and then, for each of `origin/integration/visual-fidelity`, `origin/agent/b-map-fidelity`, `origin/agent/e-qa-fidelity` that still exists:

`git rev-list --count origin/main..<branch> -- src/map/MapCanvas.tsx`

Every result must be 0. Also check that no other open pull request changes that file. If not, record it in PROGRESS.md, report and stop.

**Phase 2.** Merge `origin/main`, make the three changes, add `tests/e2e/measure.e2e.ts` (new file), run every gate including `npm run e2e` (all six browser projects), and check it yourself at 1280×800 and 390×844. Save up to 6 screenshots under `docs/features/measure/evidence/`.

**Release.** Open a pull request into `main`. When all checks pass on a branch that is up to date with `main`, merge it (merge commit). Confirm the deploy run succeeded and try all three tools on https://urbanica.urbanica.workers.dev.

## 8. Done when
- [ ] Unit tests cover the test values and every format row.
- [ ] Each tool can be turned off by its button, **×** and **Esc**, leaving nothing behind.
- [ ] Measuring over a suburb or a centre marker selects nothing and moves nothing.
- [ ] Circles start at 3; button and Space add one; stops at 10 and 1; every visible circle label is correct.
- [ ] Circles stay while measuring distance.
- [ ] Space right after clicking a toolbar button with the mouse adds a circle and does not turn the tool off.
- [ ] Drag, undo and self-crossing area work by mouse and touch.
- [ ] Reload leaves a clean map.
- [ ] All existing tests pass unchanged; no new dependency; measure code loads with the map chunk and adds under 12 KB gzip.

## 9. Known limit
Detailed streets exist only around the CBD. Elsewhere the tools work, but there is little to aim at. More streets is a separate task.
