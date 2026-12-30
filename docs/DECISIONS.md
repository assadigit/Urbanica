# Decision log

## Product
1. Started as a Melbourne map with layers: boundaries, essential places, affordable shopping.
2. Owner wanted neighbourhood identity: streets, landmarks and density. Density moved to later.
3. Version 1 audience: newcomers who need to place home and work.
4. Added: public transport, driving, descriptions, landmarks, photos, pronunciation, station and tram information, share link.
5. Priorities clarified: personal use and portfolio first; search engines not a priority. This replaced an earlier SEO requirement.
6. MVP scope held; planning layers later.
7. Added the travel-time heatmap and name switches, inspired by melbtransit.

8. Final answers: all of metropolitan Melbourne, one home and two workplaces, phone first. Driving between suburb centres accepted.

9. Competitor and data source research recorded (docs/12, docs/13). No change to the MVP.

10. Handoff reconciled into SPEC v3: City of Melbourne only; travel postponed; placeholders first; two test pages.

11. Scope set to all metropolitan Melbourne as faint outlines, opening on the inner area; street detail only for the CBD and Southbank; test pages CBD and Carlton.

12. Real sourced content approved for the CBD and Carlton. Parallel build plan added (docs/parallel).

## Map detail everywhere (29 December 2026)
1. From zoom 14 the whole metropolis shows roads of every kind, rail, stops, taxi ranks, rivers, small parks and landmarks as self-hosted OpenStreetMap tiles; the CBD-only street tiles are retired.
2. Affordable shopping is shown with names: markets, fruit and vegetable shops, the configured discount chains (Costco, Panda Mart, Kmart and `config/city.json` → `shopping.chains`), op shops and chemists. Coles and Woolworths (all supermarkets) appear as plain dots.
3. Footscray Market and Prahran Market are pinned: OpenStreetMap does not carry them as markets. Costco is pinned for the same reason. Coordinates and their sources are in `config/city.json`.
4. Bus routes sit behind a legend switch: on for desktop, off for phones.
5. V/Line train lines are drawn dashed; SkyBus is omitted.
6. Labels use the system font stack; there is no glyph server.
7. The maximum zoom stays 16.
8. Tiles are served as plain files (the free plan's static assets do not answer byte-range requests, so PMTiles archives cannot be served); a protocol handler turns the SPA fallback's HTML for a missing tile into an empty tile.

## Technology
1. Alpine.js considered, then React for AI-friendliness.
2. Astro considered for SEO, then dropped with that priority.
3. Own routing engine, server and third-party tiles replaced after the audit (see STACK-AUDIT.md).
4. Free Cloudflare plan: no R2, no database.

## Not adopted
"Report a mistake" button, safety ratings, a "How I built it" page in the MVP.

## Map detail everywhere (Round 3, 29 December 2026)

Owner decisions for the map-detail round (pack v1.3, `docs/map-detail-round/`); recorded by the orchestrator in Session 0.

1. The detail layers are **interactive overlays**: every group is a tick-untick legend row with an icon — Streets & roads, Public transport (with a bus sub-toggle), Affordable shopping, Landmarks, Parks, Taxi ranks — above the unchanged base map. The choice persists per device (localStorage key `urbanica.overlays.v1`).
2. Supermarkets and chains draw with their **own brand logos** (self-hosted MapLibre sprite built from `assets/shopping-logos/`), never labelled "affordable", and only while the shopping overlay is on; independents use class dots.
3. Bus routes are a sub-toggle of the public-transport overlay: on by default on desktop, off on phones.
4. Train lines are shown from zoom 11 in the locality band; V/Line lines are drawn dashed inside the metropolis; SkyBus is omitted.
5. The 102 CBD-only street tiles are removed once the new metropolitan set is live; labels use the system font stack (no glyph server); the maximum zoom stays 16; tiles exist for zooms 14 and 15 only (zoom 16 overzooms them).
6. Pinned places (missing from OpenStreetMap, coordinates checked against each place's own site): Footscray Market, Prahran Market, Costco branches, Panda Mart branches.

## Naming
Melbourne-based suggestions were set aside; the repository uses Urbanica as a working name.
