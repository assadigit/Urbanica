# Sources and credits for the files in this directory

Generated 2026-12-29 by `scripts/media/build-photos.mjs` (Agent F, media lane). Licence summaries; the licence text governs. Each photo carries its own credit in `photos.json` (artist, licence, licence URL and the Commons file page), shown beside the photo on the site.

| File | Publisher | Dataset | Licence | Download |
|---|---|---|---|---|
| photos.json, ../photos/*.webp (371 photos; tier 1: 35, tier 2: 40, tier 3: 296) | Wikimedia Foundation (Wikimedia Commons); each file under its own licence by its uploader | One photo per Melbourne suburb: the Wikipedia article's page image, checked file by file on Commons (graphics and licences outside the allowed set are skipped), or the coordinator's manual choice (see Manual choices). Two thumbnails per photo: the "480" variant is the 500 px file; the large variant ("1280" in the contract) is 1280 px for tiers 1–2 and Wikimedia's 960 px thumbnail for tier 3 (decided 2026-12-29: 40 MB cannot hold ~460 more photos at 1280 px with usable quality); an original narrower than the requested width is served at its own width — the actual widths are in each entry's `variantWidths`. Fetched through the Commons API (`imageinfo`) from thumb.wikimedia.org (upload.wikimedia.org for an original), converted to WebP | Per file as Commons states it: 249 CC BY-SA, 61 CC BY, 9 CC0, 52 public domain — artist, licence, licence URL and file page are recorded per photo in photos.json | https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url&#124;size&#124;mime&#124;extmetadata&iiurlwidth=1280, https://en.wikipedia.org/w/api.php?action=query&prop=pageimages&piprop=name |
| facts.json | Wikimedia Foundation (Wikipedia); built by `scripts/media/build-facts.mjs` | Suburb facts from each article's infobox | CC BY-SA 4.0 (article text); the article URL is in each entry's `source` | https://en.wikipedia.org/w/api.php?action=parse |

## Sizes

- Tiers 1–2: 500 px variant ≤ 45 KB, large (1280 px) variant ≤ 240 KB and never below WebP q 30 (75 photos, 13761.0 KB).
- Tier 3: budgeted from what tiers 1–2 leave of the 38.5 MB line (26737.2 KB for 349 candidate photos, 76.6 KB per photo): 500 px variant ≤ 20.0 KB first, the 960 px variant the rest, never below WebP q 30 / q 20 unless the floor breaks a hard cap (then it is dropped for that file) (296 photos, 25129.0 KB). Tier 3 stopped before humevale; 296 of 349 candidate photos are in place (the directory passed 38.5 MB when the run stopped; unknown recorded, projected total unknown); the remaining tier-3 suburbs have no photo. 19 tier-3 photo(s) were then dropped from the end of the population order (back to tuerong, rank 395 of 471) for the 40 MB cap (296 remain).
- Hard caps for every tier (checked by the product test): 500 px ≤ 60.0 KB, large variant ≤ 240.0 KB, the directory under 40,000,000 bytes (40 MB read strictly; the sum is kept under 38912.0 KB) — tier-3 photos beyond it are dropped from the end of the population order ("dropped for the 40 MB cap").

## Manual choices (`scripts/media/photo-overrides.json`)

- 21 photos replaced after the coordinator's visual review (2026-12-29), each under the same licence check: brighton → Brighton bathing boxes.jpg; toorak → Edzett Mansion Toorak.jpeg; caulfield → Caulfieldracecourse2021 b.jpg; clifton-hill → Empty Heidelberg Road during COVID-19, Clifton Hill (50387032658).jpg; collingwood → Foy & Gibson building, Oxford Street, Collingwood.jpg; north-melbourne → North Melbourne Grigons & Orr store.jpg; flemington → Government Pavilion, Flemington-Carpark view.jpg; burnley → Pedestrian bridge at Burnley Harbour, Melbourne.jpg; frankston → Bridge at Frankston Waterfront (November 2005).jpg; heidelberg → Heidelberg Historical Society Museum.jpg; eltham → ElthamTrestleBridge.jpg; mordialloc → Mordialloc Beach and Pier.jpg; thornbury → Looking along Darebin Creek, Thornbury.jpg; yarraville → 13 Ballarat St Yarraville 2026.jpg; cheltenham → Bernard street Cheltenham 2021.jpg; abbotsford → Abbotsford Convent Looking North.jpg; fitzroy → Brunswick Street, Fitzroy, Victoria, Australia.jpg; ivanhoe → Darebin Creek Trail from Heidelberg Road bridge, Ivanhoe.jpg; moonee-ponds → Moonee Ponds Clocktower Centre.jpg; port-melbourne → Bay Street, Port Melbourne.jpg; west-melbourne → West Melbourne Central School, West Melbourne Australia (4534866118).jpg.
- Suburbs with no photo by choice (`none`): none.

## API endpoints used (all through `scripts/media/lib/wiki.mjs`)

- Page images: `https://en.wikipedia.org/w/api.php?action=query&prop=pageimages&piprop=name&pilimit=50&redirects=1&format=json&formatversion=2&maxlag=5` with `titles` = the suburbs' article titles ("<Name>, Victoria" or the title in `scripts/media/titles.json`), 50 per request.
- File information and licence: `https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1280` (and `iiurlwidth=480` when a constructed thumbnail URL is not served) with `titles` = "File:<name>" for ≤ 50 files per request. `extmetadata` gives LicenseShortName, License, UsageTerms, LicenseUrl, Copyrighted, Artist and ImageDescription.
- Thumbnails: `thumburl` values and the served widths (500, 960, 1280, 1920 px — Wikimedia renders no others) under thumb.wikimedia.org/wikipedia/commons/thumb/, or upload.wikimedia.org for an original narrower than the requested width. The "480" variant is the 500 px file; tier-3 photos use the 960 px one as their large variant.

## Fetch rules

- Every request carries the User-Agent "UrbanicaMediaBot/1.0 (https://github.com/assadigit/Urbanica; urbanica@atomicmail.io)" — a contact address, as Wikimedia's User-Agent policy asks.
- At most 4 requests per second over all media processes: one request at a time, each process keeps its own requests ≥ 250 ms apart and reads a shared timestamp log (`/tmp/urbanica-media-rate.log`) so concurrent pipelines stay under the limit.
- 429, 5xx and network errors retry with exponential back-off and honour Retry-After; `maxlag` is set to 5 and honoured; a 404 is a definitive answer.

## Credit lines for the site footer (REQUEST to Agent D and Agent A)

- "Photos: Wikimedia Commons (each under its own free licence; credited beside each photo)"
- "Suburb facts: Wikipedia (CC BY-SA 4.0)"

## Notes

- No Google Maps or other non-free images, ever; a suburb without a usable free photo gets no photo (the reasons are in `scripts/media/reports/photos-build.json`).
- Manual choices live in `scripts/media/photo-overrides.json` (`replace`: a Commons file instead of the page image, under the same licence check; `none`: no photo).
