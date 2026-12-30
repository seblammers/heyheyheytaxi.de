# Hey, hey, hey, Taxi!

Eine Internetseite für all eure Taxi-Geschichten.

## Entwicklung

```sh
npm install
cp .env.example .env   # once, then fill in the values you need
open -a Docker         # Docker must run first (macOS: Docker Desktop)
npm run db:up          # local Postgres 17 in Docker (compose.dev.yaml, port 5433)
npm run dev            # applies the migrations in drizzle/ on start
```

## Database

- Schema: `src/lib/server/db/schema.ts`. Change it, then `npm run db:generate` and commit the new
  file in `drizzle/`. The app applies pending migrations on every start (local, dev, prod).
- Never change the dev or prod schema by hand, and don't use `db:push` against them.
- Data for local work: `scripts/db/copy-supabase-data.sh` (until the Supabase cutover), or
  `pg_restore` of a backup.
- Background and runbooks: `plans/supabase-to-postgres_v1.md`.
