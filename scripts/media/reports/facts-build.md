# facts.json build report

Generated 2026-12-29T02:08:23.777Z by `node scripts/media/build-facts.mjs --tier all` in 0.4 s.

## Suburbs

- 546 suburbs in public/data/suburbs.geojson; this run processed 546 and matched 544.
- public/media/facts.json holds 544 entries: tier 1 35/35, tier 2 40/40, tier 3 469/471.
- 0 Wikipedia requests this run, 549 tried titles served from the /tmp cache; the articles were read 2026-12-29 01:37:50–01:48:34 UTC.

## Facts in the output (all tiers)

| Fact | Entries |
|---|---|
| lga | 544 |
| postcodes | 544 |
| population | 541 |
| areaKm2 | 363 |
| established | 131 |
| direction | 543 |

## LGA display forms (this run)

Every part of the lga fact is matched case-insensitively against the names and official names of the 48 LGAs of public/data/lgas.geojson and public/data/regional-context-lgas.geojson; a unique match is written as "<Type> of <Name>" and anything else stays as the article shows it. 619 of 619 parts matched (7 rewritten); kept as shown: none.

## Population (this run)

489 populations are written literally in the wikitext; 52 are taken from the rendered "• Total" cell the template draws from Wikidata; 52 years come from that cell.

Method: value: the wikitext pop field when it is one integer, else the figure the rendered '• Total' cell shows (drawn by the template from Wikidata); year: pop_year, else the year in that cell; no year → no population.

- 1 × est field is not a year or decade: "19th century"
- 1 × est field is not a year or decade: "21st century"
- 2 × pop is not one integer
- 1 × est field is not a year or decade: "1846 (land sales: 1854)"
- 1 × est field is not a year or decade: "1892 (previously South Mooroolbark)"
- 1 × est field is not a year or decade: "1860s, (later 1970s)"
- 1 × est field is not a year or decade: "1850 , ...COUNTY OF MORNINGTON. / No."
- 1 × no pop field

Articles stating a population of 0, kept as stated: cambarville, toorongo, fernshaw, cocoroc, quandong, calder-park, tottenham, essendon-fields.

## Title resolution (this run)

- titles.json entries: melbourne, bend-of-islands, hmas-cerberus, melbourne-airport.
- resolved through titles.json: melbourne, melbourne-airport, hmas-cerberus, bend-of-islands.
- resolved through the Mc/Mac case variant: mcmahons-creek, mccrae, mckinnon.
- resolved as "<Name>, Victoria": 537.

## Suburbs with no or partial facts (this run)

No entry — no place article with the infobox:

- **no article for "Longwarry North, Victoria"** (1): Longwarry North [longwarry-north]
- **article has no Infobox Australian place (Moorabbin Airport)** (1): Moorabbin Airport [moorabbin-airport]

An entry whose facts come from a page that is not the suburb's own "<Name>, Victoria" article (a titles.json page), with the article facts it carries and lacks:

- **Melbourne** [melbourne] ← Melbourne central business district: has lga, postcodes, population, areaKm2, established; missing nothing.
- **Melbourne Airport** [melbourne-airport] ← Melbourne Airport (suburb): has lga, postcodes, population; missing areaKm2, established.
- **Hmas Cerberus** [hmas-cerberus] ← HMAS Cerberus (naval base): has lga, postcodes, population; missing areaKm2, established.
- **Bend Of Islands** [bend-of-islands] ← Bend of Islands: has lga, postcodes, population, established; missing areaKm2.

Every tried title and its outcome is in facts-build.json.

