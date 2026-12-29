# Round 2 plan: close the MVP, start the Fill phase

Written by the coordinator on 29 December 2026 at the owner's request. Read `docs/SPEC.md` first, then this file. It adds to the SPEC for one round. The owner starts the round by giving each agent its prompt; from then on this file is the instruction for the round. If the owner says something different in an agent's prompt, the owner wins.

## 1. Where we are (29 December 2026)

- `main` is at `2488e28`. All 21 pull requests are merged, every gate is green, and https://urbanica.urbanica.workers.dev serves exactly `main`.
- The SPEC MVP is about 94% done. Data, interface and platform work are complete. The map and content lanes have small items left.
- **One real gap.** The SPEC's done test is "a first-time visitor on a phone can find any suburb and see where it sits". Search finds every suburb, but the map does not move to a suburb that is not already on screen. Picking Cranbourne, or opening `/suburbs/pakenham`, updates the panel and leaves the map where it was.
- Smaller findings: CI checks a sample content file but not the real ones; `README.md` and `docs/PROGRESS.md` still say the build has not started; three UI strings in map files are not in i18n; suburb names show through the header; the phone sheet shows the suburb name twice; the phone attribution opens as a large card; the skip link is 38 px tall.
- Agent E's second session produced 9 content files that were never pushed. They are not in the repository.
- The owner's roadmap (`docs/archive/10-roadmap.md`) puts "Fill" after the MVP: real content for every area, with rent from official data. This round starts that phase.

## 2. Goals for this round

1. **Close the MVP.** The map moves to a selected suburb. Every content file is checked in CI. The README and PROGRESS tell the truth.
2. **Start Fill.** More sourced content for inner Melbourne. Affordability for every suburb from the official rent report. Landmark data for the CBD, ready for a later map layer.
3. **Fix the visible polish items** listed in section 1.

Not in this round: street names on the map, landmarks on the map, a custom domain, analytics, anything in `docs/LATER-TRAVEL.md`.

## 3. Rules for this round

- Read `docs/SPEC.md`, this file and `docs/progress/<letter>.md` before you start.
- Start a **new branch from `main`** with the name given in your lane's section. The branches named in older notes are merged; do not reuse them.
- Lane ownership, stand-ins, `REQUEST:` notes and "only A merges" are unchanged. No force-push. Never weaken a test. Never claim work you did not run.
- Each lane has **must** tasks and **stretch** tasks. Do the musts first. Open the pull request as soon as the musts pass, even if the stretches are undone.
- A task is done when the code and its tests pass every gate, and for anything visible you have checked it in a real browser and written down what you measured.
- If you are blocked, write it under Blockers in your progress file, move on to your next task, and say so plainly.
- End the session as your prompt says: pull request, progress file (done, next, blockers), and a ready-to-paste prompt that begins "Read docs/SPEC.md, docs/PLAN.md and docs/progress/<letter>.md".
- GitHub token: fine-grained tokens are 93 characters. If GitHub answers "Bad credentials", the copy probably lost the last character. `git push` over HTTPS works with this token; if your sandbox refuses it, the Git Data API method is described in `docs/progress/B.md`.

## 4. Shared contracts

Decided now so that lanes do not wait for each other. If a contract turns out to be wrong, write `REQUEST:` in your progress file and carry on with a stand-in.

### 4.1 Rent data: `public/data/rent.json`

Agent B writes the file. Agent A adds it to `src/core/contracts.ts`. Agent D shows it.

```
{
  "date": "2026-06-30",
  "measure": "all-dwellings",
  "source": "https://www.dffh.vic.gov.au/moving-annual-median-rent-suburb-and-town-june-quarter-2026",
  "publisher": "Homes Victoria, Victorian Government",
  "licence": "CC BY 4.0",
  "generated": "2026-12-29T04:00:00.000Z",
  "suburbs": { "carlton": { "median": 520, "count": 611 } }
}
```

- `date`: the last day of the quarter the moving year ends in.
- `measure`: `all-dwellings`, or `2-bedroom-flat` if the report has no all-dwellings column.
- `suburbs`: keyed by our `suburbId`. `median` is the moving annual median weekly rent in dollars. `count` is the number of rentals behind it; leave it out when the report does not give one. A suburb with too few rentals (fewer than 30, or the report's own suppression rule) is left out. A missing value is never written as zero.
- The file must be under 100 KB and every key must be a suburb in `public/data/suburbs.geojson`.
- Optional `index` per suburb: the rent as a ratio to metro Melbourne (metro = 100), from the same report. It is inflation-proof — between 2006 and 2026 an area's ratio moved about half a point a year while dollar rents roughly tripled — so the affordability tile shows it under the figure ("Rent index 107 (metro = 100)"). `public/data/rent-index.json` carries the full layer: each area's index now and 5/10/20 years back, the annual drift, forward estimates with their error band, and the matching table from report rows to suburbs.

**How the app uses it (Agent D).** When the app shows a suburb, the affordability tile comes from `rent.json` if that suburb is in it. Otherwise it comes from `content/<suburbId>.json` as today. So the official figure replaces hand-written rent figures, including Carlton's 2021 census figure, and it fills Melbourne's empty tile if the report lists Melbourne.

### 4.2 The map moves to the selected suburb

Agent C builds it. Agent A tests it. Agent D checks that the panel and sheet do not hide the result.

- **When:** a suburb becomes selected (by search, by keyboard pick, by a deep link such as `/suburbs/pakenham`, or by returning to the map from a full page) and its whole outline is not already inside the visible map area. Hover never moves the map. Clearing the selection never moves the map.
- **How:** move the map so the suburb's whole outline fits with room to spare: on desktop the left 380 px (the floating panel) and the top 70 px stay free; on phones the bottom 120 px (the sheet) and the top 110 px stay free. Do not zoom in past zoom 15, so small suburbs are not magnified to street level. With `prefers-reduced-motion` set, move at once instead of animating.
- **Timing:** a selection made before the suburb outlines have loaded (a deep link on a slow connection) still moves the map once they arrive.
- **Never:** move the map when the user clicked a suburb that is already fully in view, or after the user has already moved the map to a selected suburb themselves.

### 4.3 Content gate

Agent A adds a test that loads every `content/*.json` and fails `npm test` when one breaks a rule. Agent E's files must pass it. The rules: the file parses with `suburbContent`; `suburbId` equals the file name; the suburb exists in `suburbs.geojson`; no two files describe the same suburb; no `date` is in the future; every `source` is an `https` URL.

### 4.4 Landmark data: `public/data/landmarks.geojson`

Agent B writes it this round. No map layer uses it yet; that is a task for a later round.

- GeoJSON `FeatureCollection` of points inside the same box as the street tiles.
- Properties: `name` (text) and `class` (one of `attraction`, `museum`, `gallery`, `market`, `monument`, `place-of-worship`). A `wikidata` id may be added when OpenStreetMap has one.
- Source: OpenStreetMap, ODbL, fetched the same polite way as the stations. Stations are excluded because they already have a layer.
- At most 80 features, so the list stays useful: keep the best-known places (those with a `wikidata` tag first).
- Tests in the same style as the stations tests, including three pinned names that you first confirm carry the chosen tags: Queen Victoria Market, State Library of Victoria, Royal Exhibition Building.

### 4.5 Credit wording

When B's files land, the credits gain two lines. B writes the exact wording in `public/data/SOURCES.md` and sends `REQUEST:` notes. Agent D copies it into the credits block and the one-line summary (`src/i18n/en.ts`, `src/features/Credits.tsx`). Agent C adds it to the map's attribution line.

## 5. Tasks by lane

### Agent A — lead. Branch `lane/A-round-2`

**Must**

1. **Content gate.** Section 4.3. New test file under `tests/`.
2. **Rent contract.** In `src/core/contracts.ts` add `rent: "/data/rent.json"` to `DATA` and a Zod schema for section 4.1. Unit-test the schema with a small fixture. In `tests/data.test.ts`, check the real file against the schema when it exists.
3. **Docs tell the truth.** Rewrite `README.md` (what the project is, how to install and run the gates, where the plan and progress live) and `docs/PROGRESS.md` (MVP state, this round, a link to `docs/PLAN.md`). In `docs/11-open-questions.md` replace the "14 areas" row with today's questions. Apply the SPEC changes in section 8.
4. **Merged branches.** Delete the 18 `lane/*` branches whose pull requests are merged and whose head commit is contained in `main`. Do this after checking each one; list what you deleted in your progress file.
5. **Review and merge** the other lanes' pull requests in the order in section 6.

**Stretch**

6. When C's map change has merged, add Playwright checks: search "cranbourne", press Enter, and the Cranbourne label is in the viewport; open `/suburbs/pakenham` and the Pakenham label is in the viewport; clicking Carlton at the opening view does not move the map.
7. A Playwright check that a station name is visible at zoom 15.5 or higher in the CBD (C offered to draft it).

### Agent B — data. Branch `lane/B-rent`

Your MVP work is complete and merged. This round starts the Fill phase on the data side.

**Must, in this order**

1. **Rent pipeline.** Only if the owner attached the Homes Victoria rent report file (`Moving Annual Rents by Suburb`, June quarter 2026, an `.xlsx` file) to your session. If it is not there, skip to task 2 and record under Blockers that the file cannot be downloaded from the sandbox (`dffh.vic.gov.au` answers 403).
   - Write `scripts/data/build-rent.mjs` that reads the attached file and writes `public/data/rent.json` in the shape of section 4.1. knobs (file path, sheet, columns, minimum count) in `config/city.json` and its schema, in the style of your other scripts.
   - Name matching: the report's suburb names must be matched to our `suburbId` list in one matching table. Record every report row you could not match.
   - If you need a library to read `.xlsx`, write `REQUEST:` in your progress file naming the smallest suitable package and its licence, then work on task 2 until A grants it.
   - Tests: the file matches the shape; every key is a real suburb; no zero or negative median; at least 350 suburbs; the values for five pinned suburbs (Carlton, Fitzroy, St Kilda, Pakenham, Cranbourne) match the file, read by a second method.
   - `public/data/SOURCES.md`: the rent row and the new credit line.
2. **Landmarks data.** Section 4.4: `scripts/data/build-landmarks.mjs`, the file, the tests, the `SOURCES.md` row and credit line.
3. **Credit requests.** Section 4.5: `REQUEST:` notes to D and C.

**Stretch**

4. A refresh note in `scripts/data/README.md`: what the owner does each quarter (download the new report, attach it to an Agent B session), and how the tests prove the new file.

### Agent C — map. Branch `lane/C-fly-to`

**Must, in this order**

1. **Move the map to the selected suburb.** Section 4.2. `src/map/bounds.ts` already has `boundsOf`; a small component inside `MapCanvas` can watch `selectedId` the way `FeatureStateSync` does. Unit-test the decision (move or not) as a pure function, then check it in a real browser: pick Cranbourne from search; open `/suburbs/pakenham`; click Carlton at the opening view; pick a suburb with `prefers-reduced-motion` set.
2. **Labels under the header.** Suburb names show through the transparent header ("Sunshine North" sits under the logo in the opening view). Keep the header's height free in the label placement pass, as you already planned for the floating panel. The label-count gates in A's e2e must stay green.
3. **Phone attribution.** On phones the map attribution opens as a large card over the map until the first drag. Start it collapsed on phone widths.
4. **i18n.** Move "Zoom in", "Zoom out" and "Loading the map…" into `src/i18n` with the keys D added (`map.zoomIn`, `map.zoomOut`, `map.loading`).

**Stretch, in this order. Stop at the end of a normal session and record the rest under Next**

5. Park names at high zoom (your own Next item).
6. Street names at high zoom inside the CBD box. Write the approach down first (DOM labels along the street lines, how many, how they avoid the station and suburb names). Build it only if the approach is simple enough to finish and test.

Run A's Playwright suite on Chromium desktop and phone before you push. WebKit and Firefox run in CI only.

### Agent D — interface. Branch `lane/D-round-2`

**Must, in this order**

1. **Phone sheet.** Expanded, the sheet shows the suburb name and the guide line twice (sheet header and preview title). Show each once. Also: the toggle says "Show suburb details" when no suburb is selected; use wording that fits the empty state.
2. **Skip link.** "Skip to suburb search" is 38 px tall. Make it 44 px.
3. **Rent tile.** Section 4.1, with a stand-in until A's contract and B's file have merged. The affordability tile reads "Median rent $520 weekly". Under it, previews show a small line "Year to June 2026"; the full page shows the source and the date as it does for other tiles. The tile carries the `draft` badge ("Not yet checked") until the owner has checked a sample; keep that status in one constant so it can be changed in one place. Load `rent.json` only when a tile is first shown, never at startup, so the opening budget is unchanged. A missing or invalid file shows placeholders and raises no error. Unit-test the choice between the official figure and the hand-written one.
4. **Live check.** After A has merged C's map change (or on C's branch if A has not yet), walk the live site at your seven release sizes and check that a selected suburb is not hidden behind the panel or the sheet. Tell C in a `REQUEST:` note if it is.

**Stretch**

5. Update the credits with B's new wording when it arrives (section 4.5).

### Agent E — content. Branch `lane/E-inner-melbourne`

**Must, in this order**

1. **Recover the lost files.** If your sandbox still has the branch `lane/E-melbourne-affordability` or the file `lane-E-melbourne-affordability.patch`, push the branch and open a pull request from it. If not, redo the work: the Melbourne affordability tile is no longer needed by hand (section 4.1 brings the official figure), so redo only the suburb files.
2. **Finish the City of Melbourne council.** Sourced draft content for every suburb below that has no file yet: `carlton-north`, `docklands`, `east-melbourne`, `kensington`, `north-melbourne`, `parkville`, `port-melbourne`, `south-wharf`, `southbank`, `south-yarra`, `west-melbourne`. (`melbourne` and `carlton` are done.)

**Stretch**

3. **Port Phillip council:** `albert-park`, `balaclava`, `elwood`, `middle-park`, `ripponlea`, `south-melbourne`, `st-kilda`, `st-kilda-west`.

**Content rules, unchanged from the SPEC, with this round's additions**

- Guide line up to 15 words; each tile up to 4 words; the six tiles are lifestyle, affordability, area type, transport, known for, essentials.
- Every `draft` tile needs a `source` URL and a `date`. A claim without a source stays `placeholder`. Never invent a figure or grade. No class labels.
- **Affordability:** leave it `placeholder` in new files. The official rent figure arrives from the pipeline (section 4.1). Do not research rent by hand unless the suburb is missing from the report.
- Record each claim's source sentence in your progress file, as you did in session 1.
- A's content gate (section 4.3) will refuse a file that breaks a rule. Run the gates before you push.
- The research tool slows down after about 15 fetches; plan for it. `abs.gov.au` is back on 4 January 2027; check the QuickStats link then.

Later councils, for the sessions after this one: Yarra (`abbotsford`, `burnley`, `clifton-hill`, `collingwood`, `cremorne`, `fairfield`, `fitzroy`, `fitzroy-north`, `princes-hill`, `richmond`), then Stonnington (`prahran`, `toorak`, `windsor`) and `flemington`.

## 6. Merge order and release check (Agent A)

1. Your own pull request first (content gate, rent contract, docs). The other lanes rely on it.
2. E's content, which must pass the content gate.
3. C's map change. Then add the Playwright checks from your stretch list.
4. D's and B's pull requests as they arrive. When `main` has moved under a pull request, verify the exact join locally before merging, as before.
5. When everything is merged: check the live site (opening view, search to a far suburb, deep link, phone sheet, credits) and write the release checklist in `docs/progress/A.md`.

## 7. Owner actions

1. **Rent report file.** Download "Moving Annual Rents by Suburb, June quarter 2026" from https://www.dffh.vic.gov.au/moving-annual-median-rent-suburb-and-town-june-quarter-2026 and attach the `.xlsx` to Agent B's session. Without it, B skips the rent pipeline.
2. **Start the five sessions.** Start Agent A first if you can; the others can follow at once.
3. **Spot-check the rent figures** once they are live: compare five suburbs with the report and tell Agent A, who then changes the tile's status from draft to verified.
4. **Say no to anything** in this plan you do not want. Put the change in that agent's prompt; the owner's words win.
5. **Credentials.** Both tokens have been pasted in plain text into many prompts. Rotate them when this round is finished, and give the deploy a token limited to Workers.

## 8. SPEC changes Agent A records this round

Add these to `docs/SPEC.md` so that it stays the only specification:

- **Product, "After the MVP" (started 29 December 2026):**
  - The affordability tile for every suburb comes from the Homes Victoria Rental Report (moving annual median weekly rent, CC BY 4.0), shown as "Median rent $N weekly" with its year and source. A hand-written figure is used only where the report has none.
  - The 35 inner-Melbourne suburbs get sourced draft content, one council at a time. Everything else stays placeholders.
  - The map moves to show a selected suburb that is not fully in view.
  - Landmark data for the CBD is prepared from OpenStreetMap for a later map layer.
- **Quality gates:** every `content/*.json` must pass the content schema in CI.
- **Agents and ownership:** one more row: "Coordinator | `docs/PLAN.md`. Writes the round plan and reviews the work; merges no code."

## 9. Candidates for a later round

Street names and landmarks on the CBD map; the remaining inner-Melbourne content; a custom domain, which would also allow Cloudflare Web Analytics; a smaller map engine if the speed bar should tighten; credential rotation.
