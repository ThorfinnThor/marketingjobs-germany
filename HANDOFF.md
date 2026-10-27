# Current handoff

Published: https://marketingjob-atlas-de.shuu9599.workers.dev/
Cloudflare version: 4db57790-51ec-4c66-bb6b-b7401df63615
Code commit: 5c6b7b7; snapshot commit: 26dd170.
Refresh workflow: https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/40512194571

Verified: 578 unique active jobs / 253 hiring employers.
311 Performance/Growth and related specialist roles; 267 broader marketing.
User priority: Ulm, Stuttgart and surroundings. Dedicated preset: 40 unique
local jobs (21 specialist), up from 28.
Cities: {"Ulm":8,"Neu-Ulm":3,"Stuttgart":24,"Nersingen":3,"Kirchentellinsfurt":1,"München":109,"Biberach":1}. Nersingen and Neu-Ulm keep their own names;
unknown coordinates stay null. Biberach is the feed label, not a verified address.

The target of 1000 genuine jobs remains unmet. No licensed API access supplied.
Never pad with duplicate titles, courses, test ads, foreign jobs or estimates.
Eight new employer sources add 13 openings; asellerate's two overlapping CRM
titles now conservatively count once. Same actual position preserves alternate
searchable titles. 198 candidates, 130 enabled / 131 configured sources; WENKO disabled.
See docs/source-expansion-1000.md and docs/measurements.json for evidence.

Seven explicit regional-native templates plus existing Personio XML. No arbitrary
crawler. Native sections only allowed for unitex's actual DOM accordion IDs; other
URL fragments still collapse. Exact municipality matching precedes city substrings
(Neu-Ulm != Ulm). Administrative GKSt/St/Kreisstadt suffixes are normalized.
Erbach/Vöhringen need the correct regional evidence in the local preset.
PN21 compressed responses have bounded decoding (8 MiB expanded), never TLS bypass.

Daily workflow 03:17 UTC (04:17 MEZ / 05:17 MESZ). Latest CI import: 230 requests,
118884 ms; 105/105 successful, 0 failed.
Open lists daily; empty boards staggered weekly. Changed/new details immediately,
unchanged details staggered weekly. Jobicy discovery window is not a closure signal:
batch active/closed/unknown checks include old/unknown jobs. Unknown hides and can
recover; confirmed closed removes. At most one automated Jobicy traversal/hour.

Source/position/URL/title-location dedup; deadlines, repeated complete absence,
ten-day stale exclusion and last-good snapshots on failure remain. Known Mawave
trainee 746630 withheld. Respect robots, exact hosts and 300 requests/eight minutes.
Cold parser/classifier changes require bounded targeted warm-up; never raise caps.
No descriptions in private detail caches; no raw HTML committed.

122 offline tests and 27 live checks passed. Skill selection uses AND
and DE/EN aliases. Regional results sort first, specialists before broader within
each regional group. JSON/static HTML/browser JS; no DB/KV/D1/R2 or paid service.
Publish only dist. Backlog/review/source-state/secrets private. Independent Worker
and DNS unchanged. No automated Indeed/LinkedIn/SERP imports.

Operator details still missing; user explicitly authorized early public deployment.
Do not invent identity or ask again as an unsolicited deployment gate.
