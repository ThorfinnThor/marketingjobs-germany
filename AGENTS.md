# MarketingJob Atlas

Read HANDOFF.md. Private standalone static application; do not modify the reference repository.

- Node 24 ESM; browser code is plain JS/CSS. No production server/database.
- Publish only `dist/`. Never publish backlog, source-state, review or secrets.
- Before deployment: `npm test`, `npm run validate:data`, `npm run build`, `npm run check:budget`.
- PR tests are offline. Only approved registry sources may be imported.
- Observe robots, host allowlists, rate limits and budgets. Failures retain snapshots.
- Publish metadata plus original short summaries unless full-text rights are documented.
- Uncertain roles go to review; unknown attributes remain null.
- Keep the independent Worker name; never change existing DNS or other Workers.
- Use `rg` and `apply_patch`. Never commit tokens, raw HTML or local work files.
- Verify the actual deployed URL before claiming publication.
