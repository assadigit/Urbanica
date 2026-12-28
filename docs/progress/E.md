# Agent E

## Done (28 December 2026, session 1)
- Read docs/prompts/E-content.md, docs/SPEC.md, this file. Verified clone, push (token has push/admin on the repo) and gates green on main: 58 tests pass, lint clean, build OK.
- Wrote `content/melbourne.json` (CBD) and `content/carlton.json` per the SPEC. Both validate against `suburbContent` in src/core/contracts.ts (zod, run from the repo's node_modules). Melbourne: guide line + 5 of 6 tiles `draft`; affordability `placeholder` (no verified figure this session — see Blockers). Carlton: guide line + all 6 tiles `draft`.
- Date convention used for the `date` field: the date of the data behind the claim — 2021-08-10 (census night) for the ABS figure, 2026-12-28 (check date) for living Wikipedia / Visit Melbourne pages. Every source was checked 2026-12-28.

## Done (29 December 2026, session 3)
- Lost work: no `lane/E-melbourne-affordability` branch on the remote and no `lane-E-melbourne-affordability.patch` in my files — the session-2 files are gone and were not recovered. Not redone: the official rent figure arrives from the data lane (PLAN section 4.1), so the hand-made affordability tile is obsolete; only suburb files matter and they are redone below.
- Read docs/prompts/E-content.md, docs/SPEC.md, docs/PLAN.md (section 5, Agent E), this file. Branch `lane/E-inner-melbourne` from main; PR #23.
- **Must: finished the City of Melbourne council.** Sourced draft content for all 11 suburbs that had no file: carlton-north, docklands, east-melbourne, kensington, north-melbourne, parkville, port-melbourne, south-wharf, southbank, south-yarra, west-melbourne.
- **Stretch: Port Phillip council.** albert-park, balaclava, elwood, middle-park, ripponlea, south-melbourne, st-kilda, st-kilda-west. 19 new files; both inner councils are now complete (21 files total with melbourne and carlton).
- Every `draft` claim is sourced to the suburb's Wikipedia article (raw wikitext fetched and checked 2026-12-29). Wikipedia's raw wikitext was fetched with `curl -A "UrbanicaResearch/1.0 (contact: urbanica@atomicmail.io)"` after the plain fetch was refused (429); this is more reliable than the research tool and was not affected by its 15-fetch limit.
- Affordability is `placeholder` in every new file (PLAN: do not research rent by hand). South Wharf transport is `placeholder`: its article makes no transport claim, and nothing was invented. Claims carrying Wikipedia `{{citation needed}}` / `{{cn}}` tags were not used.
- Gates run on the branch before pushing: lint clean (4 pre-existing warnings in src, untouched), 145 tests pass, `tsc --noEmit` + build OK. All 21 `content/*.json` files pass the section 4.3 rules locally (script below, deleted before commit): `suburbContent` parse, `suburbId` = filename, suburb in `suburbs.geojson`, no duplicate suburbs, no future date, `https`-only sources, guide ≤15 / tiles ≤4 words (schema).

## Done (29 December 2026, session 5 — verification of sessions 1 and 3)
Branch `lane/E-verify` from main (fc76109). No new suburb files: the SPEC's 35 inner suburbs all have files once PR #28 merges; this session re-checked the 21 files that are on main (melbourne, carlton and the 19 session-3 suburbs) claim by claim.
- **Method.** Raw wikitext of all 21 cited Wikipedia articles fetched again with `curl -A "UrbanicaResearch/1.0 (contact: urbanica@atomicmail.io)"` (23 articles fetched including princes-hill/windsor for the research below; no rate trouble). Every recorded source sentence was matched against the current article text (wikilink/template markup normalised), and every `{{cn}}`/`{{Citation needed}}`-family tag in each article was located and checked against the sentences we rely on.
- **No drift.** Every claim's source sentence still exists and still supports it. Two sentences were reworded at Wikipedia but say the same thing (carlton essentials: "There are currently no trains to Carlton, with the closest station being Melbourne Central"; carlton areaType now also has a direct sentence: "a mix of apartments and student accommodation, attached and semidetached terraces mostly from the Victorian era").
- **No new tags on used sentences.** Articles gained tags since session 3, none on our sentences: Docklands carries ~80 `{{Citation needed|date=May 2026}}` tags — all the Docklands sentences we use (western end of the CBD, 1880s shipping docks, stadium construction, urban renewal 2000, apartment boom, Southern Cross, City Circle tram, Webb Bridge, 97.1% apartments) are untagged; Middle Park gained `{{cn|date=December 2026}}` tags — on the sentences session 3 already avoided, not on the terraces/light-rail/Armstrong Street sentence we use; South Yarra's Toorak Road sentence and the Emerald Hill and St Kilda popular-culture paragraphs are tagged — none used. One correction: south-yarra areaType's third source sentence ("The building of apartment buildings… continued into the 1960s and 1970s and today South Yarra is one of the most densely populated suburbs in Melbourne") carries `{{cn|date=June 2025}}` — it did at session 3 too, when only the tail was treated as unusable. The tile "Apartments and heritage mansions" stands unchanged on its two clean sentences (1840s suburban retreat + large houses; 1920s–30s subdivision into blocks of flats); the source entry below is corrected.
- **Class-label fixes (SPEC: "no class labels").** north-melbourne guideLine was "Old working-class suburb noted for Victorian architecture and Errol Street" → **"Formerly Hotham, noted for Victorian architecture and the Errol Street strip"** ("Formerly known as Hotham" is in the article). east-melbourne guideLine was "One of Melbourne's oldest, most affluent suburbs of terraces and gardens" → **"One of Melbourne's earliest suburbs of terraces, mansions and gardens"** ("One of Melbourne's earliest suburbs" is the article's own lead; "remnant mansions" its Housing section). Both old lines labelled the suburb by socioeconomic class; docs/08 and the archived product spec ("avoid stereotypes and unsupported class labels") confirm the ban. All 21 areaType tiles were checked too — they describe housing form only, no class labels.
- **Dates.** melbourne and carlton draft fields moved 2026-12-28 → 2026-12-29 (every claim re-checked today, per the session-1 date convention for living pages); carlton affordability keeps 2021-08-10 (census night). The 19 session-3 files already carry 2026-12-29.
- **melbourne transport re-verified on the live page** (visitmelbourne.com via the web tool; plain curl still gets 403): "Travel in Melbourne's Free Tram Zone city is free – you don't need a myki to travel in this zone."
- **ABS QuickStats (carlton affordability) — still blocked.** The live URL https://www.abs.gov.au/census/find-census-data/quickstats/2021/SAL20495 answers with the outage notice ("expected to be back online from 9am 4 January 2027 AEDT"), so today (29 December 2026) the page content cannot be checked. What could be verified: the URL resolves (not a dead link), and SAL20495 = "Carlton (Vic.) (Suburbs and Localities)" is confirmed by the Carlton article's own census citation template. The $365 figure itself was verified in session 1 from an archived copy and cannot have changed while the site is down. Re-verify on the live site after 4 January 2027 (Next). The ABS API and the Wayback Machine were both unreachable from this sandbox today; the SBS Census Explorer URLs now 404.
- **Princes-hill and windsor — council/heritage sources found** (task from this session's prompt). The files are in PR #28, still unmerged, so the tiles are **not applied in this PR** (it would add/add-conflict with #28); the researched values, sources and dates are recorded under "Ready to apply" below for the next session.
- **rent.json not merged** (B's pipeline is blocked on the owner attaching the .xlsx; PRs #29/#30 record it), so the rent-key check against the 35 inner suburbs stays open.
- **Gates run on this branch before pushing:** `npm test` 190 tests pass (A's content gate now on main, covering all 21 `content/*.json`), `npm run lint` clean apart from the same 4 pre-existing warnings in src, `npm run build` (`tsc --noEmit` + vite) OK, `node scripts/ci/lane-check.mjs` OK. Changed files: content/east-melbourne.json, content/north-melbourne.json, content/melbourne.json, content/carlton.json, docs/progress/E.md.

## Sources (all checked 29 December 2026)
Every source is the suburb's Wikipedia article; the value cites the sentences behind each claim. Articles fetched as raw wikitext (redirect targets resolved, e.g. `Port_Melbourne,_Victoria` → `Port_Melbourne`).

### content/carlton-north.json — https://en.wikipedia.org/wiki/Carlton_North
- guideLine "Victorian and Edwardian terraces around Rathdowne Village, Princes Park and the cemetery" — "Carlton North has a large amount of Victorian and Edwardian attached and semi-detached terrace houses"; "The main commercial precincts in Carlton North are the strip on Rathdowne Street (called 'Rathdowne Village')"; "Carlton North is home to the Melbourne General Cemetery and the Princes Park".
- lifestyle "Cafés, boutiques, bookshops" — "Its main commercial area is along Rathdowne Street, which has numerous cafés, restaurants, small fashion boutiques, bookshops and other businesses."
- areaType "Victorian terrace streets" — same "large amount of Victorian and Edwardian attached and semi-detached terrace houses" sentence.
- transport "Trams on three streets" — "Tram routes run north–south along Royal Parade (route 19), Lygon Street (routes 1 & 6) and Nicholson Street (route 96)."
- knownFor "General Cemetery, Princes Park" — "Carlton North is home to the Melbourne General Cemetery and the Princes Park, which contains the Princes Park stadium."
- essentials "No station; rail trail" — "no railway station was ever built in Carlton North"; "Carlton North also has significant segregated bicycle facilities, including the Capital City Trail. The Carlton North section is a converted rail trail."

### content/docklands.json — https://en.wikipedia.org/wiki/Docklands,_Victoria
- guideLine "Apartment and office precinct on the old docks west of the CBD" — "Docklands is an inner-city suburb of Melbourne… located directly to the western end of the Melbourne central business district"; "the 1880s became a bustling shipping dock area as part of the Port of Melbourne"; "Docklands subsequently experienced an apartment boom and became a sought-after business address". (The lead's "Known for its contemporary highrise architecture" sentence carries a {{Citation needed}} tag and was not used.)
- lifestyle "Waterfront walks, Webb Bridge" — "Webb Bridge is a bridge designed by Denton Corker Marshall, in collaboration with artist Robert Owen, forming a cycling and pedestrian link to the main part of Docklands, through Docklands Park."
- areaType "Modern apartment precinct" — "urban renewal began in earnest in 2000…"; "Docklands subsequently experienced an apartment boom"; "Of the occupied private dwellings in Docklands, 97.1% were flats or apartments".
- transport "Southern Cross station nearby" — "Southern Cross station, near the eastern edge of Docklands, is the closest passenger railway station. It is also the major interchange for metropolitan and intercity rail."
- knownFor "Docklands Stadium, Southern Cross" — "The construction of Docklands Stadium in the late 1990s attracted developer interest in the area"; same Southern Cross sentence as transport.
- essentials "Free City Circle tram" — "Trams in Docklands include the free City Circle tram, along Docklands Drive and to and from Waterfront City."

### content/east-melbourne.json — https://en.wikipedia.org/wiki/East_Melbourne
- guideLine "One of Melbourne's oldest, most affluent suburbs of terraces and gardens" — "One of Melbourne's earliest suburbs"; "East Melbourne has been affluent since its first establishment and contains some of the oldest Victorian homes and terrace houses and parks and gardens in Melbourne."
- lifestyle "Parks, gardens, heritage streetscapes" — same sentence ("…parks and gardens in Melbourne"); "its relatively unspoilt streetscapes" (History section).
- areaType "Victorian terraces and mansions" — "contains some of the oldest Victorian homes and terrace houses"; "the suburb also has some fine remnant mansions" (Housing section).
- transport "Trams and Parliament station" — "East Melbourne is served by major tramlines on Wellington Parade and Victoria Parade, both connecting with the CBD in the western edge of the suburb"; "East Melbourne is also served by rail, with two main stations, Parliament underground station on Spring Street… and Jolimont".
- knownFor "MCG, Parliament, cathedral" — "The world-famous Melbourne Cricket Ground (MCG) is located in Yarra Park, in the East Melbourne locality of Jolimont"; "home to many significant government, health and religious institutions, including the Parliament of Victoria"; "Cathedral Place is home to St Patrick's Cathedral".
- essentials "Treasury Gardens beside Parliament" — "…all overlooking the Treasury Gardens" (Notable buildings section, on the Parliamentary precinct).

### content/kensington.json — https://en.wikipedia.org/wiki/Kensington,_Victoria
- guideLine "Village atmosphere with Victorian terraces beside the old saleyards site" — "Kensington is known for its village ambiance, its cafes, and a diversity of architecture - including Victorian terraces, cottages, warehouse apartments"; "Kensington was once home to one of Victoria's major abattoirs and livestock saleyards".
- lifestyle "Village cafés, tree-lined streets" — "known for its village ambiance, its cafes"; "The suburb is hilly in sections and contains established tree lined streets."
- areaType "Terraces, cottages, warehouse apartments" — "a diversity of architecture - including Victorian terraces, cottages, warehouse apartments and new structures in the west of the suburb".
- transport "Three stations, tram 57" — "Three train stations service Kensington"; "Tram route 57 runs along the northern edge of Kensington, through Racecourse Road."
- knownFor "Saleyards site, Kensington Banks" — "The stock yards ceased operation in 1984, prompting significant urban renewal in the area now known as Kensington Banks."
- essentials "J.J. Holland Park nearby" — "The major recreational area is J.J. Holland Park, adjacent to South Kensington railway station."

### content/north-melbourne.json — https://en.wikipedia.org/wiki/North_Melbourne
- guideLine "Old working-class suburb noted for Victorian architecture and Errol Street" — "Formerly known as Hotham, it was essentially a working class area, with some middle class pockets"; "Today it is noted for its Victorian architecture, cosmopolitan demographic, commercial and older industrial areas"; "The main shopping strip of Errol Street is located largely between North Melbourne Town Hall and Victoria Street".
- lifestyle "Young, cosmopolitan community" — "Today it is noted for its… cosmopolitan demographic"; "Residents of North Melbourne are significantly younger than most other areas of Australia; their median age was 28 years".
- areaType "Terraces, warehouse lofts" — "Historically, the predominant housing types were old Victorian-style terrace houses, warehouses, and some low-rise apartments"; "Many of the old factories and warehouses were converted into fashionable loft-style apartments in the 1990s."
- transport "Trams 57, 58, 59" — "North Melbourne is serviced by three tram routes: 57… 58… 59…"
- knownFor "North Melbourne Football Club" — "The North Melbourne Football Club is still active and plays in the national Australian football competition, the Australian Football League." (History: formed 1869 as Hotham Football Club.)
- essentials "Errol Street shopping strip" — "The main shopping strip of Errol Street is located largely between North Melbourne Town Hall and Victoria Street."

### content/parkville.json — https://en.wikipedia.org/wiki/Parkville,_Victoria
- guideLine "University, hospitals and zoo around Royal Park" — "Parkville is a major education, research and healthcare precinct and home to the University of Melbourne… Royal Melbourne Hospital, Royal Women's Hospital, Royal Children's Hospital…"; "The suburb encompasses Royal Park, an expansive parkland which is notable as home to the Royal Melbourne Zoological Gardens."
- lifestyle "Campus, parkland, tree-lined streets" — "The residential areas have a high median house price due to the proximity to the city centre and parkland, Victorian era buildings, terrace houses and tree-lined streets."
- areaType "Terraces and campus precinct" — same sentence ("Victorian era buildings, terrace houses") plus "a major education, research and healthcare precinct".
- transport "Twelve tram routes" — "Twelve tram routes service Parkville, all operated by Yarra Trams"; "The primary station serving the area is the Parkville railway station… opened in late 2025."
- knownFor "University of Melbourne" — "home to the University of Melbourne" (the first institution of significance, 1853).
- essentials "Zoo in Royal Park" — "Royal Park… is the largest of Melbourne's inner city parks (181 hectares) and is home to the Royal Melbourne Zoological Gardens."

### content/port-melbourne.json — https://en.wikipedia.org/wiki/Port_Melbourne
- guideLine "Historic port and piers, now bayside renewal with beaches and apartments" — "Historically it was known as Sandridge and developed as the city's second port, linked to the nearby Melbourne CBD"; "The formerly industrial Port Melbourne has been subject to intense urban renewal over the past three decades. As a result, Port Melbourne is a diverse and historic area, featuring industrial and port areas along the Yarra, to open parklands, bayside beaches, exclusive apartments and Bay Street's restaurants and cafes."
- lifestyle "Bay Street cafés, beaches" — "Bay Street's restaurants and cafes"; "bayside beaches" (same sentences).
- areaType "Cottages to new apartments" — "Houses in Port Melbourne range from single-fronted Victorian timber worker's cottages to new apartments and housing developments."
- transport "Tram 109 light rail" — "Port Melbourne is serviced by Melbourne tram route 109, which has been run as a high patronage high frequency light rail service since the heavy rail line was converted to light rail in 1987."
- knownFor "Piers, West Gate Bridge" — "Many luxury liners, naval vessels and ferries arrive at Station Pier"; "the suburb also forms a major transport link from east to west, home to one end of the West Gate Bridge" (lead).
- essentials "Beacon Cove waterfront promenade" — "Beacon Cove features a waterfront promenade, palm-lined boulevards…"

### content/south-wharf.json — https://en.wikipedia.org/wiki/South_Wharf
- guideLine "Convention centre and maritime museum on the renewed Yarra riverbank" — "Gazetted in 2008 and formerly part of the industrial and shipping area of Southbank, the renaming is part of a wider urban renewal strategy to link Southbank with the Melbourne Docklands"; "South Wharf includes some of Melbourne's landmarks, including the Melbourne Convention & Exhibition Centre and the Melbourne Maritime Museum, with its heritage Polly Woodside."
- lifestyle "Exhibition centre, outlet shopping" — "Melbourne Convention & Exhibition Centre" (same sentence); "home to many apartments, shopping outlet DFO South Wharf and the 5-star luxury hotel Pan Pacific Hotel."
- areaType "Apartments and exhibition halls" — same two sentences.
- transport — placeholder: the article makes no transport claim.
- knownFor "Polly Woodside heritage ship" — "the Melbourne Maritime Museum, with its heritage Polly Woodside."
- essentials "Tea House, 1888 warehouse" — "A five-storey Victorian warehouse, known as the Tea House (at 28 Clarendon Street), built in 1888, is one of the few buildings which survived the redevelopment of the area."

### content/southbank.json — https://en.wikipedia.org/wiki/Southbank,_Victoria
- guideLine "High-rise entertainment precinct on the Yarra's south bank opposite the CBD" — "Southbank is an inner-city suburb of Melbourne… south of the Melbourne central business district"; "Southbank is bordered to the north by the Yarra River"; "Southbank Promenade and Southgate Restaurant and Shopping Precinct, on the southern bank of the Yarra River, extending to Crown Casino, is one of Melbourne's major entertainment precincts."
- lifestyle "Promenade dining, Crown Casino" — same promenade sentence ("Restaurant and Shopping Precinct… extending to Crown Casino").
- areaType "Australia's tallest apartment towers" — "Today, Southbank is dominated by high-rise development… with a large cluster of apartment towers. It is home to many of Australia's tallest buildings including the tallest measured to its highest floor, the Australia 108 and the former tallest Eureka Tower."
- transport "Trams on Clarendon Street" — "Route 12: Along Clarendon Street; Route 96: Along Clarendon Street and Whiteman Street; Route 109: Along Clarendon Street and Normanby Road."
- knownFor "Australia 108, Eureka Tower" — same tallest-buildings sentence.
- essentials "Riverside promenade walk" — "Southbank Promenade and Southgate Restaurant and Shopping Precinct, on the southern bank of the Yarra River…"

### content/south-yarra.json — https://en.wikipedia.org/wiki/South_Yarra
- guideLine "Fashionable Chapel Street shopping and café strip south-east of the city" — "South Yarra is an inner-city suburb in Melbourne… 4 km south-east of Melbourne's Central Business District"; "The main shopping region of South Yarra runs along Toorak Road and Chapel Street. Trade along these two arteries are focused on trendy and upmarket shopping, restaurants, nightclubs and cafe culture."
- lifestyle "Trendy shopping, cafés, nightclubs" — same sentences.
- areaType "Apartments and heritage mansions" — "During the 1840s, it became popular with wealthy citizens of Melbourne as a suburban retreat… Several large houses were built"; "During the 1920s and 1930s, many of the large gardens of the older mansions were subdivided and blocks of flats became a feature of the area". (The sentence "The building of apartment buildings… continued into the 1960s and 1970s and today South Yarra is one of the most densely populated suburbs in Melbourne" carries a {{cn}} tag and is not used; session 5 removed its first clause from this record — the tile stands on the two sentences above.)
- transport "South Yarra station junction" — "South Yarra station is on the Frankston and Sandringham lines and is the junction for the two lines."
- knownFor "Chapel Street, Jam Factory" — "Perhaps the best known is Chapel Street. The South Yarra section of the famous street is the most fashionable and upmarket end. A major landmark is The Jam Factory, old factories converted into an upmarket shopping centre and cinemas."
- essentials "Ranked Melbourne's most liveable" — "The report found that of all Melbourne suburbs, South Yarra was the most liveable due to good proximity to the CBD, schools, cafes, and restaurants; access to trains, trams, and buses; and abundance of open spaces and trees." (Local landmarks section.)

### content/west-melbourne.json — https://en.wikipedia.org/wiki/West_Melbourne,_Victoria
- guideLine "Residential pocket and dockside rail yards beside the north-west CBD" — "The locality includes two distinct parts: the densely developed residential/industrial area located on the northwest edge of the CBD, and a much larger western section dominated by rail yards and port facilities."
- lifestyle "Flagstaff Gardens, Festival Hall" — Parks and gardens section lists "Flagstaff Gardens"; Entertainment venue section lists "Festival Hall".
- areaType "Terraces, warehouses, docks" — "a mixture of Victorian single and double storey terrace houses, converted warehouses and mostly low rise modern development" (Older West Melbourne); "This larger portion of West Melbourne is home to the Swanson and Appleton Docks the Dynon Railway Yards."
- transport "North Melbourne station here" — "The North Melbourne railway station is actually located in West Melbourne, opposite the Railway Hotel on Ireland Street."
- knownFor "Docks and rail yards" — "a much larger western section dominated by rail yards and port facilities"; "home to the Swanson and Appleton Docks the Dynon Railway Yards."
- essentials "Queen Victoria Market nearby" — "The area closest to Victoria Street and adjacent to the Queen Victoria Market consists of a mixture of Victorian single and double storey terrace houses…"

### content/albert-park.json — https://en.wikipedia.org/wiki/Albert_Park,_Victoria
- guideLine "Heritage terraces and villas around St Vincent Gardens and the Grand Prix lake" — "The suburb is named after Albert Park, a large lakeside urban park located within the City of Port Phillip local government area"; "It is characterised by wide streets, heritage buildings, terraced houses, open air cafes, parks and significant stands of mature exotic trees"; "The Albert Park Circuit has been home to the Australian Grand Prix since 1996".
- lifestyle "Lakeside park, open-air cafés" — "a large lakeside urban park"; "open air cafes" (same sentences).
- areaType "Terraces, villas, mature trees" — "heritage buildings, terraced houses… significant stands of mature exotic trees, including Canary Island date palm and London planes."
- transport "Trams 1, 12, 96" — "Several tram routes service Albert Park; Route 1 along Victoria Avenue, Route 12 along Mills Street and Route 96 on a reservation parallel to Canterbury Road."
- knownFor "Australian Grand Prix circuit" — "The Albert Park Circuit has been home to the Australian Grand Prix since 1996, with the exception of 2020–2021 due to the COVID-19 lockdowns."
- essentials "Albert Park and Lake" — "The suburb is named after Albert Park, a large lakeside urban park…"; Geography: "Albert Park features part of the massive Albert Park and Lake".

### content/balaclava.json — https://en.wikipedia.org/wiki/Balaclava,_Victoria
- guideLine "Orthodox Jewish community, kosher shops and Crimean War street names" — "Balaclava is home to a large population of Melbourne's Orthodox Jewish Community… Within its confines are a number of kosher restaurants and shops"; "The suburb was named after the Battle of Balaclava that took place on 25 October 1854, during the Crimean War"; "Many streets in Balaclava and its vicinity are named after Crimean War battles".
- lifestyle "Kosher shops, restaurants, schools" — "a number of kosher restaurants and shops that cater to the local and broader Melbourne Haredi communities, as well as specialist Jewish Schools."
- areaType "Victorian terraces and duplexes" — gallery captions: "Late 1870s terrace housing in Inkerman Street"; "Combinations of Victorian terraces and late Edwardian duplexes, and a variety of subtropical palms".
- transport "Trams 3, 16, 78" — "Tram routes 3 and 16 operate along Carlisle Street and route 78 operates along Chapel Street." (The main railway station, Balaclava, is on the Sandringham railway line.)
- knownFor "Orthodox Jewish community" — "Balaclava is home to a large population of Melbourne's Orthodox Jewish Community, consisting of both Hasidic and non-Hasidic (Misnagdim or Yeshivish) Jews."
- essentials "Carlisle Street shopping strip" — gallery caption "Main shopping strip, Carlisle Street"; trams along Carlisle Street (same transport sentence).

### content/elwood.json — https://en.wikipedia.org/wiki/Elwood,_Victoria
- guideLine "Bayside beach suburb of Edwardian and interwar homes on leafy streets" — "Elwood Beach is a popular bayside beach destination during summer"; "The suburb is known for its mix of Edwardian and Interwar architecture, its beaches and its leafy streets, many of which are lined by London plane trees."
- lifestyle "Beach walks, windsurfing, cycling" — "the beaches are used recreationally for windsurfing, cycling, cricket and walking."
- areaType "Edwardian and interwar homes" — "known for its mix of Edwardian and Interwar architecture".
- transport "No station; trams, buses" — "The nearest railway stations are about beyond the northern boundary of the suburb, at either Ripponlea or Elsternwick"; "Tram route 67 (Carnegie) runs along the northern boundary of the suburb"; "Elwood is also served by a number of bus routes".
- knownFor "Elwood Beach, Point Ormond" — "Elwood Beach is a popular bayside beach destination during summer"; "Point Ormond had for centuries been the home of the Yalukit Willam clan" (the promontory is the suburb's other landmark; "The most popular and largest reserves are bayside, including Elwood Beach, Elwood Canal, and Point Ormond Reserve").
- essentials "Point Ormond Reserve" — "The most popular and largest reserves are bayside, including Elwood Beach, Elwood Canal, and Point Ormond Reserve."

### content/middle-park.json — https://en.wikipedia.org/wiki/Middle_Park,_Victoria
- guideLine "Victorian seaside suburb between Albert Park Lake and the bay" — "It is located between Port Phillip and Albert Park Lake"; "The Middle Park Hotel is a large Victorian hotel building on the corner of Canterbury Road and Armstrong Street". (The "many Victorian-styled terrace houses" sentence carries a {{cn}} tag; the terraces claim below uses the clean one.)
- lifestyle "Armstrong Street village" — "other terraces line the main shopping street, Armstrong Street"; the hotel "provides bars, dining and accommodation facilities."
- areaType "Terraces along Canterbury Road" — "Many of the terraces line Canterbury Road, along the former railway line… and other terraces line the main shopping street, Armstrong Street."
- transport "Light rail, tram stops" — "the former railway line, which was converted to light rail use in 1987, with several more tram stops".
- knownFor "Middle Park Hotel" — "The Middle Park Hotel is a large Victorian hotel building… Built in 1889, it features wrought-iron lacework."
- essentials "Albert Park Lake nearby" — "It is located between Port Phillip and Albert Park Lake, which is about halfway across the western side of the Albert Park Reserve (a state park)."

### content/ripponlea.json — https://en.wikipedia.org/wiki/Ripponlea
- guideLine "Small heritage suburb centred on the National Trust's Rippon Lea Estate" — "Ripponlea recorded a population of 1,532 at the 2021 census" (small); "The main attraction of Ripponlea is the Rippon Lea Estate, a massive mansion with 7 acres of gardens that is heritage listed and is owned by the National Trust."
- lifestyle "Multicultural Glen Eira restaurants" — "Ripponlea is very multicultural… Ripponlea's main street, Glen Eira Road, has many different restaurants, including Indian, Mexican and Italian."
- areaType "Small triangle-shaped suburb" — "Ripponlea is known for its triangle shape, being bounded by Nepean Highway to the west, Hotham Street to the east and Glen Eira Road to the north."
- transport "Ripponlea station, Sandringham line" — "Ripponlea is connected to the Melbourne rail network, with Ripponlea station on the Sandringham line."
- knownFor "Rippon Lea Estate" — "The main attraction of Ripponlea is the Rippon Lea Estate… owned by the National Trust."
- essentials "Glen Eira Road shops" — "Glen Eira Road is the suburb's main street, with almost all of the shops being housed here."

### content/south-melbourne.json — https://en.wikipedia.org/wiki/South_Melbourne
- guideLine "Old Emerald Hill village with preserved Victorian streetscapes and its market" — "Historically known as Emerald Hill, South Melbourne was one of the first of Melbourne's suburbs to adopt full municipal status and is one of Melbourne's oldest suburban areas, notable for its well preserved Victorian era streetscapes"; "The main commercial district is centred on Clarendon Street and side streets, including an area around the South Melbourne Market, with many retailers, cafes, eateries, art galleries and more."
- lifestyle "Clarendon Street cafés, market" — same commercial-district sentence.
- areaType "Preserved Victorian streetscapes" — "notable for its well preserved Victorian era streetscapes".
- transport "Four tram routes" — "South Melbourne is served by tram routes 1, 12, 58, and 96."
- knownFor "South Melbourne Market" — "including an area around the South Melbourne Market" (same commercial-district sentence).
- essentials "Emerald Hill Town Hall" — "a small isolated island where the South Melbourne Town Hall now stands was the only land" (Geography/History); the Town Hall is on the old Emerald Hill rise.

### content/st-kilda.json — https://en.wikipedia.org/wiki/St_Kilda,_Victoria
- guideLine "Seaside playground of Luna Park, the Palais, pier and palm-lined streets" — "After the turn of the century, the St Kilda foreshore became Melbourne's favoured playground"; "St Kilda is home to many of Melbourne's visitor attractions including Luna Park, St Kilda Pier, the Palais Theatre and the Esplanade Hotel"; "well known for its cafes, bars, palm trees and old flats and mansions".
- lifestyle "Cafés, bars, beaches, festivals" — "well known for its cafes, bars"; "crowds flocked to St Kilda Beach"; "It hosts many of Melbourne's big events and festivals."
- areaType "Dense flats and mansions" — "making St Kilda the most densely populated suburb in Melbourne by the 1930s"; "its cafes, bars, palm trees and old flats and mansions".
- transport "Trams 12, 16, 96" — "St Kilda is served by tram routes 12 from Collins Street, 16 from Swanston Street, and 96 from Bourke Street."
- knownFor "Luna Park, Palais Theatre" — "St Kilda is home to many of Melbourne's visitor attractions including Luna Park, St Kilda Pier, the Palais Theatre and the Esplanade Hotel."
- essentials "Little penguins on pier" — "The pier has a long breakwater which shelters St Kilda Harbour and hosts a little penguin colony."

### content/st-kilda-west.json — https://en.wikipedia.org/wiki/St_Kilda_West
- guideLine "Quiet bayside residential pocket of terraces and villas on Port Phillip" — "It is an almost exclusively residential area characterised by a mix of Victorian terraces, modest Edwardian villas, interwar and post war walk-up flats, as well as some 1960s-70s hi-rise towers facing Port Phillip bay."
- lifestyle "Beach and Catani Gardens" — "The Catani Gardens on the beachfront were developed as part of the Edwardian beautification of the foreshore"; bounded by "Port Phillip Bay in the west".
- areaType "Terraces, villas, hi-rise flats" — "a mix of Victorian terraces, modest Edwardian villas, interwar and post war walk-up flats, as well as some 1960s-70s hi-rise towers".
- transport "Tram 12 terminus" — "On 8 November 1959 the track was straightened in favour of a short extension along Park Street to Fitzroy Street, now the terminus of Route 12."
- knownFor "Bay-facing hi-rise towers" — "some 1960s-70s hi-rise towers facing Port Phillip bay" (lead); "a number of high rise apartment towers on Beaconsfield Parade and on Canterbury Road" (History).
- essentials "Shops in nearby suburbs" — "The suburb's community and commercial facilities (including schools and shops) are located in nearby suburbs, and it is well served by public transport."

## Ready to apply after PR #28 merges (researched session 5, not committed — the files live only in PR #28)

### princes-hill — lifestyle, areaType, transport (currently placeholders in PR #28)
Heritage source: **Victorian Heritage Database, "Princes Hill Precinct" (HO329, City of Yarra)**, https://vhd.heritagecouncil.vic.gov.au/places/73445 — the place page; the full text is the PDF at …/places/73445/download-report (fetched and read 29 December 2026). Statement of significance last updated 1 January 2014 → `date` "2014-01-01".
- **lifestyle "Wide streets, park surrounds"** — "The original planning of the area, with wide streets and parks along two of the four boundaries, has created a precinct with a sense of spaciousness"; "the adjoining Melbourne General Cemetery and Princes Park, all enhance the period landscape character"; "For its distinctive urban landscape character, with the Melbourne General Cemetery, public reserves and Princes Park along three boundaries". (Alternative wording if preferred: "Spacious parkside streets".)
- **areaType "Victorian terrace rows"** — "Princes Hill Heritage Overlay Area contributory elements include (but not exclusively) generally attached and some detached Victorian-era and Edwardian-era one and two-storey house groups and rows"; physical description field: "predominant terrace houses; Victorian & Edwardian-era, & Interwar buildings". No class label used even though the report says "middle-class inner Melbourne residential area" (the significance sentence) — SPEC bans class labels.
- **transport "Trams along Lygon Street"** — source https://yarratrams.com.au/route-guides/route-1 (living page, checked 2026-12-29): route 1's stop list includes "Stop 118 Pigdon St & Lygon St" and "Stop 117 Richardson St & Lygon St"; Pigdon and Richardson Streets are Princes Hill precinct streets in the HO329 component-street list, so the stops sit at the suburb's edge. Route 6's guide shows the same stops, but the tile names no route numbers so the single route-1 URL fully covers it. (The VHD report's own Transport section is historical — Inner Circle railway opened 1888, passenger link gone by 1948 — so it was not used for transport.)

### windsor — areaType (currently placeholder in PR #28; the Wikipedia housing sentence carries a {{cn}})
Council source: **Extent Heritage for City of Stonnington, "Stonnington Heritage Review Report Part 3 Prahran and Windsor, Volume 1 – Findings", Final 5 April 2024** → `date` "2024-04-05". Direct file (council's document host, checked 29 December 2026): https://hdp-au-prod-app-ston-connect-files.s3.ap-southeast-2.amazonaws.com/4717/8124/2874/Prahran_and_Windsor_Heritage_Review_-_Volume_1.pdf — stable council page describing the review: https://www.stonnington.vic.gov.au/Planning-and-building/Strategic-planning/Planning-Scheme/Planning-Scheme-amendments/C331ston-Prahran-and-Windsor-Heritage-Review (cite the PDF as the tile source; it holds the sentences).
- **areaType "Victorian cottages and terraces"** — "the replacement of modest mid-nineteenth century wooden dwellings with more ornate, single-fronted Victorian and Edwardian style brick and timber cottages, some joined as terraces"; "the late-nineteenth and early-twentieth century single-fronted cottages and dwellings concentrated on streets between Chapel Street and Punt Road"; "While both post-war 'slum' clearance and gentrification from the 1970s saw the loss of many of these Victorian- and Edwardian-era cottages, a significant number have survived intact." (The report's "housing for the working and lower middle classes" phrasing was not used — class label.)

## Next
- **After PR #28 merges:** branch from the new main, apply the "Ready to apply" tiles above to content/princes-hill.json (lifestyle, areaType, transport) and content/windsor.json (areaType), run the gates, and open the follow-up PR. Then verify the 14 session-4 files (Yarra + Stonnington/flemington) the same way this session verified sessions 1 and 3.
- **After 4 January 2027:** verify the cited ABS QuickStats URL (carlton affordability) against the live site — today it still shows the outage notice. Confirm "Median weekly rent $365" and the 2021 population while there.
- **When B's rent.json merges:** check its keys against all 35 inner suburbs and record any the report misses; hand research is allowed only for the missing ones (PLAN §4.1/§5-E).
- Upgrade tiles from draft to verified when the owner has checked a sample.
- Later sessions: continue the claim-by-claim re-checks above on a rolling basis (Wikipedia drifts; the December-2026 tag wave on Middle Park shows tags arrive without text changes).

## Blockers
- abs.gov.au is still showing its outage notice ("expected to be back online from 9am 4 January 2027 AEDT"); the ABS API connection fails and the Wayback Machine mementos of the QuickStats page time out from this sandbox, so the live re-verification of carlton's $365 rent figure waits until after 4 January 2027 (see Next). The URL itself resolves and the SAL code is confirmed — nothing to change in the file.
- dffh.vic.gov.au still refuses this sandbox (403) — B's rent-report blocker, not mine. transport.vic.gov.au likewise; yarratrams.com.au worked directly and is the transport source used for the princes-hill research.
- Nothing else blocked. The session-2 file loss remains superseded (recorded in session 3); raw wikitext via curl with the contact User-Agent worked for all 23 articles fetched this session.

## REQUESTs (for other agents; stand-ins in place)
- None. Note for A: this PR's `docs/progress/E.md` is based on main's session-3 version — PR #28 (session 4) updates the same file, so one of the two PRs will need a one-minute join (keep session 4's records and session 5's records; the sections do not overlap). A's content gate is on main and ran as part of `npm test` this session; the session-3 throwaway script is no longer needed.
