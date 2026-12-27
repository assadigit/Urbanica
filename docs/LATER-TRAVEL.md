# Later phase: home, work and travel

**Not part of the MVP. Do not build.** Kept so the platform is prepared for it.

Planned: one home and two workplaces, straight-line distance and rings, driving between suburb centres with a Google Maps link, public transport options, travel-time heatmap. Coverage will need to widen to metropolitan Melbourne.

Planned engine: minotor 13.x in a Web Worker behind `TravelTimeProvider`; OSRM matrix for driving; r5py accuracy test. Recheck versions and licences when this starts.

### Public transport and heatmap
- Runs in a Web Worker with timetables loaded on first use.
- Any map point is an origin: query from nearby stops (up to 8 within the walking limit: 15 minutes by default, adjustable to 20), add walking time (4.8 km/h, straight line x 1.3), keep the best. Values are configurable.
- Periods: weekday morning, departing 8:00 (default), weekday midday, weekday evening, Saturday, Sunday. For each, sample several departures in the hour and use the median.
- Heatmap direction is "where can I go from here". Reverse (arrive by a time) is later.
- Heatmap: H3 hexagons, colour-blind-safe scale, legend, tap a second point for time and legs. No stop dots at city zoom.
- Home to work: up to 3 distinct options (fastest, fewest changes, train and tram only) with total time, changes, walking time and line names.
- Label "estimated from the timetable, not live". Show "no reasonable route" rather than a guess.


## Earlier data notes (metropolitan scope)
### Data

Verify each source, licence and format at build time. If one has changed, stop and report.

| Data | Source | Notes |
|---|---|---|
| Suburb boundaries | Vicmap Admin localities, Data Vic, CC BY 4.0 | official |
| Regions | Plan Melbourne's six metropolitan regions, by council | verify list below |
| Water | page background is water colour, land is drawn from all Victorian localities | if the bay or lakes render wrongly, use OpenStreetMap water polygons |
| Timetables | Transport Victoria "GTFS Schedule", CC BY 4.0, no key | see below |
| Roads for driving | OpenStreetMap extract (Geofabrik), clipped to Melbourne | ODbL |
| Landmarks and facts | Wikipedia, Wikidata, OpenStreetMap | attribute |
| Photos | Wikimedia Commons | free licences only |
| Address search (live, optional) | photon.komoot.io | no availability guarantee |

No third-party map tiles. Data for later layers: see docs/13-data-sources.md (not part of the MVP).

**Scope: everything called Melbourne**, meaning metropolitan Melbourne (the 31 metropolitan councils, plus the part of Mitchell Shire inside the urban growth boundary, as Plan Melbourne does). Not only the City of Melbourne council. Separate cities such as Geelong are excluded. Coverage is every locality in these councils:
- **Inner:** Melbourne, Port Phillip, Yarra
- **Inner South East:** Bayside, Boroondara, Glen Eira, Stonnington
- **Eastern:** Knox, Manningham, Maroondah, Monash, Whitehorse, Yarra Ranges
- **Southern:** Cardinia, Casey, Frankston, Greater Dandenong, Kingston, Mornington Peninsula
- **Western:** Brimbank, Hobsons Bay, Maribyrnong, Melton, Moonee Valley, Wyndham
- **Northern:** Banyule, Darebin, Hume, Merri-bek, Mitchell (metropolitan part), Nillumbik, Whittlesea

### Timetable rules
- The download is large and is **a zip of zips, one per transport mode**. Use metro train, tram, metro bus and regional train. Merge them, keeping ids unique across modes.
- The feed covers only a limited period ahead. Build one timetable each for a weekday, a Saturday and a Sunday inside that period. **Skip public holidays and, where the feed allows, school holidays**; record the dates used and show them to users.
- A weekly GitHub Actions job rebuilds, tests and deploys. It **commits `data-status.json` on every successful run**, because GitHub disables schedules in public repositories after 60 days without activity.
- If a rebuild fails, keep the last good version and open a GitHub issue. If the timetable has expired, show a visible warning in the app.

### Driving
Compute a suburb-centre to suburb-centre matrix (distance and time) with OSRM inside GitHub Actions. Show it as "typical drive between suburb centres, without traffic", with an "Open in Google Maps" link for the exact addresses. Publish data derived from OpenStreetMap under ODbL.

