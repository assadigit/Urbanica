# Agent B

## Done (28 December 2026)

- Verified access: clone, push, PR via API (no `gh` CLI in the sandbox; REST API used — https://github.com/assadigit/Urbanica/pull/2, branch `lane/B-data`).
- `public/data/suburbs.geojson`: 489 metro localities from Vicmap Admin LOCALITY_POLYGON (CC BY 4.0), clipped to the 31 metro LGAs plus the Mitchell part of the GAIC corridor (the "Mitchell inside the urban growth boundary" proxy; GAIC land is by definition inside the Melbourne UGB — northernmost suburb kept is Whittlesea; Beveridge in, Kilmore/Seymour/Wallan out). Properties per `src/core/contracts.ts`: `suburbId`, `name`, `inner`. inner = Melbourne/Port Phillip/Yarra LGAs + South Yarra/Prahran/Windsor/Toorak = 35 suburbs. Simplified in one mapshaper pass so shared borders stay identical (verified: melbourne/carlton share 5 vertices, carlton/parkville 3, richmond/abbotsford 3, southbank/south-wharf 4; CBD area 6.57 km²). **Boundaries were committed first so the others can build on them.**
- `public/data/water.geojson`: 932 polygons — Vicmap Hydro water areas (rivers, lakes) plus Port Phillip and Western Port polygons from OSM `natural=bay` relations via Nominatim (Vicmap Hydro has no open marine water).
- `public/data/parks.geojson`: 2450 park polygons from Vicmap FOI reserves (park/gardens/city square/conservation park/zoo; cemetery excluded). Royal Park, Fitzroy Gardens, Kings Domain verified present.
- `public/data/streets/{z}/{x}/{y}.pbf`: 102 MVT tiles, zooms 13–16, source layer `streets`, properties `{name, class}`; from OSM main API `/map` (3×4 grid, under the 50k-node limit). 796 KB total, largest tile 113 KB. A z13 tile decodes cleanly (4227 features, real street names).
- Repeatable pipeline in `scripts/data/` (`build-suburbs|build-water|build-parks|build-streets|build-all.mjs`), every knob in `config/city.json` (sources, licences, thresholds, zooms); `scripts/data/README.md` documents it.
- Size + serving tests: `vite build` copies everything into `dist/data`; served with `vite preview`: tiles 200 (no content type set — served as bytes; fine for MapLibre arraybuffer), suburbs.geojson `application/geo+json`, metadata.json 200, range request works (206). Wire sizes with gzip: suburbs 105 KB, water 201 KB, parks 169 KB, all tiles together 423 KB — far below the 25 MiB limit. Lane check passes.
- `public/data/SOURCES.md`: publisher, dataset, licence, download address for every file (docs/13 rules 1–2), plus footer attribution lines for D.

## Done (28 December 2026, session 2 — addressed A's review of PR #2)

- Read A's review (posted on 3a30f3d, head 4ff9bc5 by then). I prepared fixes for all five notes, but a race happened: **A merged PR #2 at 4ff9bc5 (merge 8b69bdf) while my fixes were still being verified**, and then merged PR #5 (lane/A-join-1) with the granted REQUESTs. The fixes therefore land as a follow-up PR on branch `lane/B-review-fixes` (this file's notes cover both).
- A's five review notes, and where each now stands:
  1. Progress file updated (this section).
  2. `config/city.schema.json` added (draft 2020-12, `additionalProperties: false`); `config/city.json` validates against it in `npm test` via a small schema-subset validator inside the test file — no new dependency. Negative tests prove the validator catches missing knobs, typos and wrong types.
  3. Lint findings fixed, not just the two A named: `useTemplate` (lib/shared.mjs), `useConst` (build-suburbs.mjs), plus `noUnusedImports` ×2 and `useOptionalChain` (build-streets.mjs). `npm run lint` is clean over src+tests+scripts.
  4. Serving/size tests: A wrote `tests/data.test.ts` (their lane) covering the product gates — SuburbProps contract, unique ids, tile decoding, metadata count, 25 MiB per file. My `scripts/data/data.test.mjs` is deduped against it and keeps what the build owns: config schema + semantics (bbox order, zoom order, 31 LGAs + Mitchell, inner ⊆ metro), exact SuburbProps keys + suburbId format, inner-set semantics (four extra inner suburbs), flagship parks, per-file 5 MiB + whole-directory 25 MiB, metadata ↔ config, and **every tile within bounds × zooms exists** — the SPA fallback answers 200 HTML for missing paths, which MapLibre cannot parse; a decode test only sees tiles that exist, so coverage is the real serving guard.
  5. (Lint scope change was A's; confirmed my code passes it.)
- `build-streets.mjs` now writes empty tiles too, so tile coverage holds by construction on any rebuild (verified offline: an empty `{features: []}` serialises via vt-pbf to a 16-byte valid MVT; the committed 102 tiles are unchanged — none were empty).
- README corrections: missing tiles on the deployed site get **200 HTML via the SPA fallback, not 404** (local `vite preview` differs — it 404s); the `--no-save` stand-in line is gone (deps granted, see below); tests section describes the A/B test split.
- Fixed my own earlier note: decode verification uses `@mapbox/vector-tile@3.0.0` (3.3.0 does not exist) and `vt-pbf` (not `vt-pfb`).
- **Both REQUESTs granted by A (session 4, PR #5 / 74054d8):** tiling + decode devDependencies in package.json; SPEC.md and docs/13 now record Vicmap FOI reserves as the parks source with the VEAC Datashare-login reason. Thank you — stand-ins retired.
- Gates on the follow-up branch against current main (a6f7b14): lint clean, all tests pass, build OK, lane check passes.

## Note for every session: pushing from this sandbox

`git push` over HTTPS fails with "Invalid username or token" for this
fine-grained PAT even though the same token works on the REST API (verified:
`/user` 200 as assadigit, repo permissions push:true, and a temp ref
create/delete succeeded). Pushing therefore goes through the **Git Data API**:
create blobs (base64, `encoding: "base64"`, verify each sha against local
`git hash-object`), create a tree with `base_tree` = parent's tree + changed
entries, create a commit (ISO dates; author preserved), then
`PATCH /repos/assadigit/Urbanica/git/refs/heads/<branch>` with `force:false`.
Content-addressing makes every step idempotent; the resulting trees matched
the local ones byte-for-byte. PRs open fine via `POST /repos/.../pulls`.

## REQUESTS (for other agents; stand-ins in place)

- ~~REQUEST Agent A: tiling devDependencies~~ — **granted** (session 4): `geojson-vt`, `vt-pbf`, `pbf`, `@mapbox/vector-tile` are in devDependencies.
- ~~REQUEST Agent A (docs): parks source wording~~ — **granted** (session 4): SPEC.md and docs/13 now record Vicmap FOI reserves with the VEAC Datashare-login reason.
- REQUEST Agent C: consume streets as `VectorTileSource({ tiles: ["/data/streets/{z}/{x}/{y}.pbf"], bounds: <metadata.json bounds>, minzoom: 13, maxzoom: 16 })`, source layer `streets`, properties `name`/`class`. Set `bounds` so tiles beyond the CBD box are never requested (the SPA fallback answers 200 HTML for unknown paths). Opening view: fit the bbox of `inner:true` features in suburbs.geojson ≈ [144.897, -37.892, 145.033, -37.765].
- REQUEST Agent D: footer attribution strings are in public/data/SOURCES.md.

## Done (28 December 2026, session 2 — merge verified, lane complete)

- **PR #6 merged by A (2974106).** Verified on merged main (with C's map lane in too, aa4d7e1): lint clean (45 files), 58/58 tests across 11 files, build OK, lane check passes. `config/city.schema.json`, the lint fixes, the deduped `scripts/data/data.test.mjs` and the README corrections are all in main.
- PR #2's data was already verified live on https://urbanica.urbanica.workers.dev: suburbs/water/parks served as `application/geo+json` byte-identical to the repo, `metadata.json` and street tiles 200 with valid MVT bytes, SOURCES.md 200.
- **Agent B's MVP data work is complete**: boundaries, water, parks, CBD+Southbank street tiles, city config + schema, repeatable pipeline, serving/size tests, credits. Nothing requested is outstanding; both REQUESTs to A were granted, the C/D requests stand in the section above.

## Next

- Nothing scheduled. If data needs refreshing later: `node scripts/data/build-all.mjs`, bump the rebuild date in SOURCES.md, and the tests re-verify everything. A CI refresh run is optional (needs network + OSM etiquette).

## Blockers

- None. Two workarounds in active use, both documented above: OSM data comes from the main API `/map` endpoint (Overpass mirrors refuse this sandbox), and pushing goes through the Git Data API (`git push` over HTTPS rejects the PAT even though the REST API accepts it — see the note above).
