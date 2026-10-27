# Current handoff

Implemented: Node 24 static generator, local SVG Germany atlas, full HTML job/
company/city/role pages, combined browser filters, protected source importer,
source health, offline tests, two Actions workflows and static-only Wrangler config.

Registry: 161 documented employer candidates, 116 enabled sources (117 configured;
WENKO remains disabled). Added Arbeitnow public API, Vodafone public job search,
United Internet native list and Hirschen native feed. Existing ATS adapters remain.
The attributed Arbeitnow feed supplies employer identities; unknown sectors/websites
remain null. Never infer original publication dates from feed creation timestamps.

Latest verified published snapshot: 508 unique active jobs / 214 hiring employers.
272 Performance/Growth and related specialist roles; 236 broader marketing roles.
The search has a separate focus filter; specialist roles sort first. Skill filters
combine with AND and DE/EN aliases. All 50 catalog skills have evidence in this snapshot.
100 offline tests and 14 final live checks passed. The real GitHub refresh/publish
workflow succeeded: 197 requests / 88.314 seconds import, 91/91 attempted sources
successful, 25 empty sources deferred to their staggered weekly discovery day.
The daily schedule remains 03:17 UTC. Open-job listings are checked daily; unchanged
HTML/Vodafone/Hirschen details use private fingerprints and staggered weekly detail
checks. New/changed list entries fetch details immediately. Cache/config changes
can require bounded targeted warm-up imports; never raise the 300-request/8-minute cap.
Vodafone uses a stricter three-second host interval. Full-text descriptions are not
stored in the cache. Source failures retain the complete last good snapshot.

Greenhouse underlying position IDs merge language/location advertisements;
expired/review aliases cannot suppress active openings. Direct sources win against
partner duplicates. Deadlines, two complete missing confirmations and ten-day stale
exclusion remain in force. Known Mawave trainee 746630 is withheld in review.
Mindgruve's observed native Personio detail fallback is explicitly source-approved
and checks canonical origin/path, title, own apply URL and bounded content/location.
No universal crawler, guessed ATS boards or automated Indeed/LinkedIn import.

Published: https://marketingjob-atlas-de.shuu9599.workers.dev/
Cloudflare version: dbad37e3-57d0-4d71-a73a-046c9dafec49
Snapshot commit: 5267453; code commit: 9f44752.
Full run and measured budgets: docs/measurements.json.

No full-description reuse permission established: public pages use original
factual summaries, so JobPosting is deliberately absent until a record qualifies.

Operator information is missing. The user explicitly requested an early public
Cloudflare deployment despite that open launch requirement. Legal pages disclose
the gap. Do not invent identity/contact information.

Use README.md for setup, onboarding, manual refresh and recovery.
Actual measurements and external completion state: docs/measurements.json.
