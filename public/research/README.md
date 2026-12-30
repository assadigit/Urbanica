# Melbourne Top 100 attractions — research dataset

`melbourne-top-100-attractions.xlsx` — the Top 100 tourist/recreational places in Melbourne, ranked into **Top 10 / Top 20 / Top 50 / Top 100** tiers, compiled 30 December 2026.

Live download from this deployment: [`/research/melbourne-top-100-attractions.xlsx`](/research/melbourne-top-100-attractions.xlsx)

## The Top 10

1. National Gallery of Victoria — 2.46M visitors 2025-26 (record 3.06M in 2024-25, Australia's most-visited art museum in 2025)
2. Queen Victoria Market — 7.9M day visitors 2024-25, Australia's largest retail marketplace
3. Royal Botanic Gardens Victoria — record 2.68M visitors 2025-26
4. Great Ocean Road & Twelve Apostles — 2M+ annually; $23 entry fee planned from Apr 2027
5. Federation Square — 8.6M festival & event attendance 2024-25; 100M+ visitors in its first 20 years
6. Melbourne Cricket Ground — ≈3.8M across events 2025-26 (AFL 3.2M); world-record Test crowd 94,199
7. State Library Victoria — record 3,020,721 onsite visits 2025-26, among the world's most visited libraries
8. Melbourne Museum — 1.14M visitors 2024-25 (Museums Victoria: most-visited museum organisation in AU & NZ)
9. Melbourne Park (Australian Open) — record 1,368,043 fans across AO 2026
10. Shrine of Remembrance — 655,000+ visitors incl. 75,311 at 189 commemorative services 2024-25

Top 11-20: Hosier Lane · ACMI · Arts Centre Melbourne · Luna Park · Royal Exhibition Building & Carlton Gardens · Flinders Street Station · Regent Theatre · Yarra Valley · Eureka Skydeck · Melbourne Chinatown.

## What's inside the workbook

| Sheet | Contents |
|---|---|
| Top 10 / Top 20 / Top 50 | The tiered rankings |
| Top 100 (Master) | All 100 places with scoring inputs |
| By Category | The 13 aspect categories and their shares |
| Methodology & Sources | How the ranking was built, every source URL, verified-attendance appendix, limitations |
| Review | Live cross-check formulas (row counts, uniqueness — all PASS) |

Each row carries: classification (category + sub-category), what it's known for, verified consensus-list appearances, latest verified annual visitors where published (year + source URL), the full Australian-standard address, suburb, straight-line distance from the CBD (anchored on the Melbourne GPO), 16-point compass direction and part-of-city, plus the per-row address source tag.

## Ranking model

`score = list points (2 × verified consensus-list appearance, max 8) + visitor points (0-6 scale on latest verified annual attendance) + icon points (0-10, curated consensus weight) + badge points (0-4 verifiable superlatives: UNESCO listing, World's 50 Best, world-record crowds)`

Consensus lists verified this session: Time Out Melbourne ("71 Best Things To Do…"), Lonely Planet ("14 best things…" + "19 free things…"), TripAdvisor Melbourne 2026 (ranks 31-34), U.S. News ("11 Best Things…"). Attendance figures were verified against the institutions' own annual reports (MCG Trust, QVM Pty Ltd, RBG Victoria, NGV, State Library Victoria, ACMI, Museums Victoria, Zoos Victoria, Shrine of Remembrance, Puffing Billy Railway, VRC, Arts Centre Melbourne) and event records (AO 2026, F1 2026, Cup Carnival 2026) — all URLs in the workbook's Methodology sheet.

Geocoding: OpenStreetMap Nominatim (© OpenStreetMap contributors, ODbL) — addresses, coordinates, distances (great-circle from the GPO) and compass bearings derived 30 December 2026.

## Known limitations

Full texts of several consensus lists (Visit Melbourne's own, TripAdvisor's top 30, PlanetWare) were not retrievable this session, so list appearances are only claimed where verified. Per-zoo attendance is not published (Zoos Victoria reports 2.7M across four zoos — stated in the zoo rows, not scored). No published figure exists for SEA LIFE, Eureka Skydeck, Brighton bathing boxes or the St Kilda penguin viewing; Old Melbourne Gaol's figure is 2017-18; Luna Park's is an undated management figure. Visitor years vary (2024-25 vs 2025-26 vs event-year 2026). The icon-points column is openly curated judgment (documented in the workbook). Street numbers tagged "published listing (verify)" were not independently confirmed this session. Great-circle distances understate driving distances at day-trip scale (Twelve Apostles ≈ 190 km direct, ~3 h drive).
