# The Gobble Book

Family Thanksgiving bet board. Cloudflare Worker + static assets + D1.

- `public/` the site (faces, page, song)
- `src/worker.js` the API (`/api/state`, `/api/pick`, `/api/admin`)
- `schema.sql` database tables

Deploys with `npx wrangler deploy`.
