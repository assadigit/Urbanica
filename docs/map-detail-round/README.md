# Map-detail round research (29 December 2026)

Research, measurements and the multi-agent plan for Round 3: streets, landmarks, public transport, taxi ranks, parks and affordable shopping across all 31 metropolitan councils, shown from zoom 14 as interactive overlays with a tick-untick layer control.

| File | What it is |
|---|---|
| `01-feasibility-study.md` | The study: measured tile counts and sizes, free-plan limits, options rejected, risks, sources |
| `02-map-detail-project-design.md` | The project design: architecture, contracts, four lanes, seven sessions, gates |
| `03-affordable-shopping-melbourne.md` | The researched list of the best affordable shopping, with prices and sources |
| `map-detail-pack/` | The ready-to-use pack (v1.3): round spec, contracts, ownership manifest, four agent briefs, starter prompts |
| `spike/` | The proof-of-concept scripts and the affordable-shopping index (1,886 places) |
| `img/` | Before/after screenshots: the live site today and the proof-of-concept renders |
| `NEXT-SESSION-PROMPT.md` | The kickoff prompt for the implementation |

Key measured facts: metropolitan Melbourne at zooms 14–15 is 12,446 tiles / 42.7 MB (roads, landmarks, all train/tram/bus stops, taxi ranks, shops, water, small parks); the transit lines de-duplicate to about 1 MB from the official GTFS; MapLibre 6.23.1 renders all labels with the browser's fonts (no glyph server); one zoomed desktop screen costs 76–270 KB. Everything fits the Cloudflare Workers free plan (20,000 files per version, static-asset requests free and unlimited).
