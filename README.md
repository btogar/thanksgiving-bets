# The Gobble Book

Family Thanksgiving bet board. Cloudflare Worker + static assets + D1.

- `public/` the site (faces, page, song)
- `src/worker.js` the API (`/api/state`, `/api/pick`, `/api/admin`)
- `schema.sql` database tables

Deploys with `npx wrangler deploy`.

## Hosting

Live at https://thanksgiving-bets.pages.dev (Cloudflare Pages). Pages build command: `cp src/worker.js public/_worker.js`, output directory `public`, with the D1 database bound as `DB` in the Pages project settings.
