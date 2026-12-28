# Agent E

## Done (28 December 2026, session 1)
- Read docs/prompts/E-content.md, docs/SPEC.md, this file. Verified clone, push (token has push/admin on the repo) and gates green on main: 58 tests pass, lint clean, build OK.
- Wrote `content/melbourne.json` (CBD) and `content/carlton.json` per the SPEC. Both validate against `suburbContent` in src/core/contracts.ts (zod, run from the repo's node_modules). Melbourne: guide line + 5 of 6 tiles `draft`; affordability `placeholder` (no verified figure this session — see Blockers). Carlton: guide line + all 6 tiles `draft`.
- Date convention used for the `date` field: the date of the data behind the claim — 2021-08-10 (census night) for the ABS figure, 2026-12-28 (check date) for living Wikipedia / Visit Melbourne pages. Every source was checked 2026-12-28.

## Sources (all checked 28 December 2026)
### content/melbourne.json (the CBD)
- guideLine "Victoria's government and finance hub on the historic Hoddle Grid" — Wikipedia, Melbourne central business district: grid "laid out in 1837 by government surveyor Robert Hoddle"; "a major financial centre in Australia and the Asia-Pacific region"; Parliament House. I avoided the street-art-mecca sentence (it carries a [citation needed] tag in the article).
- lifestyle "Laneways, arcades, galleries" — same article: "many of the city's famed lanes and arcades"; Federation Square "arts complex" including "ACMI, NGV galleries".
- affordability — placeholder: no readable source this session (see Blockers).
- areaType "Dense city core" — same article: 2021 census density 8,450/km²; "the core central activities district (CAD) of Greater Melbourne".
- transport "Free Tram Zone throughout" — Visit Melbourne (Visit Victoria, the state tourism body), public transport page: "Travel in Melbourne's Free Tram Zone city is free – you don't need a myki to travel in this zone".
- knownFor "Chinatown, Flinders Street station" — Wikipedia CBD article: Chinatown is "the longest continuous Chinese settlement in the Western World"; "Flinders Street station is the hub for Melbourne's suburban train network and the busiest station".
- essentials "One-mile by half-mile grid" — Wikipedia CBD article: the Hoddle Grid is "one mile long by half a mile wide".

### content/carlton.json
- guideLine "Italian restaurants and cafés beside the World Heritage Exhibition Building" — Wikipedia, Carlton, Victoria: Lygon Street is "home to a large concentration of Italian restaurants"; "birthplace of Melbourne's 'café culture'"; the Royal Exhibition Building is "one of Australia's few man-made sites with World Heritage status".
- lifestyle "Italian restaurants, cafés" — same article, same sentences.
- affordability "Median rent $365 weekly" — ABS QuickStats 2021, Carlton (Vic.), SAL20495: "Median weekly rent (b) | $365". abs.gov.au is offline until 4 January 2027, so the page was read through a Wayback Machine archived copy; the cited URL is the live canonical one. Data date: census night 10 August 2021.
- areaType "Terraces and student apartments" — same article: "remaining stock of terrace houses which proliferated in the Victorian era"; "one of the highest concentrations of university students in Australia" (72.7% attend tertiary institutions, 2021).
- transport "Trams on Lygon Street" — same article: "Routes 1 and 6 continue through to Carlton North and beyond via Lygon Street."
- knownFor "Little Italy precinct" — same article: "Carlton is known nationwide for its 'Little Italy' precinct centred on Lygon Street".
- essentials "No trains; use trams" — same article: "No trains serve Carlton directly; closest station is Melbourne Central."

### Cross-checks
- Carlton 2021 population 16,055 agrees between Wikipedia and QuickStats; flats/apartments 80.7% of dwellings agrees between Wikipedia and ABS raw census counts (read via the SBS Census Explorer's ABS-data endpoint).
- Melbourne suburb (SAL "Melbourne") raw 2021 census counts the same way: 99.2% of occupied dwellings are flats or apartments — consistent with the "Dense city core" tile.

## Next
- Upgrade melbourne affordability from placeholder: read ABS QuickStats 2021 for the Melbourne suburb (SAL21640) via the Wayback Machine, and retry the Homes Victoria Rental Report June 2026 XLSX (moving annual medians by suburb) — dffh.vic.gov.au was blocked this session.
- Check the links and claims above, then draft further inner suburbs, one council at a time.
- Re-check transport.vic.gov.au (the canonical Free Tram Zone source) — Cloudflare-blocked from this environment today.
- After 4 January 2027, verify the cited ABS QuickStats URL against the live site.

## Blockers
- abs.gov.au shows an outage notice ("expected to be back online from 9am 4 January 2027 AEDT"). dffh.vic.gov.au, transport.vic.gov.au, land.vic.gov.au, visitmelbourne.com (page body), whc.unesco.org and archive.org direct downloads all refuse this sandbox (403 / Cloudflare / timeouts). Readable sources today: Wikipedia (fetch + raw wikitext), SBS Census Explorer (ABS 2021 data), Wayback Machine through the web tool, and the Visit Melbourne transport page through the web tool.
- The research web tool has a 15-fetch-per-turn limit; it ran out before I could read the archived QuickStats page for the Melbourne suburb (SAL21640). No figure was invented to fill the gap — the tile stayed placeholder.

## REQUESTs (for other agents; stand-ins in place)
- None. Note for A/D (no action needed for this PR): `content/` lives at the repo root as the SPEC says; nothing yet copies it into the build or fetches it, so D's SuburbPage fetch path and A's serving step will need to agree on how it reaches `dist/`.
