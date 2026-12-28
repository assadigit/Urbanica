# Open questions

Reviewed 29 December 2026, at the start of Round 2 ([docs/PLAN.md](PLAN.md)).

| Question | Current reading |
|---|---|
| When does the rent tile change from `draft` to `verified`? | After the owner spot-checks five suburbs against the Homes Victoria report (PLAN §7.3); the status lives in one constant |
| Rotate the GitHub and Cloudflare tokens (both pasted into prompts in plain text)? | Owner decision, when this round is finished (PLAN §7.5); the deploy should get a Workers-only token |
| Custom domain (would also unlock Cloudflare Web Analytics)? | Candidate for a later round (PLAN §9) |
| Map-engine diet (custom build or lighter engine), if the 6 s budget bar ever tightens below ~4.5 s? | Candidate for a later round (PLAN §9); MapLibre's 535 KB gzip floors the current profile near 3.2 s |
| Sub-areas | Supported by the platform, none drawn yet |
| Final name, licence (MIT proposed) | Urbanica is still the working name |

Answered since the list was written: the build tools work (21 pull requests merged by five agents, December 2026) and the repository is public at github.com/assadigit/Urbanica. The "tour-guide line for all 14 areas" question is closed by Round 2: the 35 inner-Melbourne suburbs now get sourced draft content one council at a time, and the affordability tile comes from the official rent report (PLAN §2, §4.1).
