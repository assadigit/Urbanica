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

## Technology
1. Alpine.js considered, then React for AI-friendliness.
2. Astro considered for SEO, then dropped with that priority.
3. Own routing engine, server and third-party tiles replaced after the audit (see STACK-AUDIT.md).
4. Free Cloudflare plan: no R2, no database.

## Not adopted
"Report a mistake" button, safety ratings, a "How I built it" page in the MVP.

## Naming
Melbourne-based suggestions were set aside; the repository uses Urbanica as a working name.
