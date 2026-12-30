# Supabase → plain Postgres – Plan (v1)

**Status:** plan, nothing implemented. Decided 2026-12-30: D1 two DBs, Sebastian runs all server
commands (D10), no S3 yet (D11), admin parity P4–P10 complete, only Sebastian uses Studio.
Other decisions in §2 are proposals; open points in §14.
**Phase 1 done 2026-12-30** on `feat/postgres` (not pushed, not deployed): see §15.
**Phase 0 done 2026-12-30:** results in §1.3. They add P15 (new-submission email) and two
security items (S1, S2).
**Date:** 2026-12-30
**Replaces:** the deferred "Supabase lockdown" (plans/project-status.md §6). Its "Alternative" is this plan.

---

## 0. Goal and scope

Remove Supabase completely. The SvelteKit server talks to a plain Postgres 17 (Coolify resource
in project **Hey Hey Hey Taxi**) through Drizzle. Everything an admin did in Supabase Studio
can be done in `/admin`, or with a documented runbook (§12).

**Not in scope:** new features beyond admin parity, the B/C/D items of project-status.md §4
(only where the rewrite touches them anyway, e.g. B1 one data layer).

**Rules for this work**

- No change to production until the cutover (§10, step 4): no prod env change, no prod deploy,
  no write to the Supabase DB. Read-only inspection of Supabase (§6.1) is allowed.
- All code on `feat/postgres` (from `develop`). Merge to `develop`, test on dev. `main` only at cutover.
- `main` = `develop` today. While `develop` is ahead, prod hotfixes go to `main` directly and are
  merged back into `develop`.

---

## 1. Current state (scan of the repo and Coolify, 2026-12-30)

| Topic                  | Finding                                                                                                                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Supabase               | Self-hosted service `supabase-hey-hey-hey-taxi` (`towcc084swkwok4kcowogocg`), Postgres `supabase/postgres:15.8.1.048`, plus Kong, PostgREST, Auth, Storage + MinIO, Realtime, Edge Functions, Studio, Analytics |
| Apps                   | Prod `hey hey hey taxi (LIVE)` (`d8koo8k8s84840ssk0s0o8gw`, branch `main`), dev `develop hey hey hey taxi` (`s4g0kg8w48wo0g804gowoc80`, branch `develop`)                                                       |
| **DB sharing**         | **Dev and prod use the same Supabase DB** (decided 2026-12-12). `social_deliveries.site` keeps their social state apart                                                                                         |
| Access                 | Only `supabase-js` over HTTP (Kong). Two clients: anon key (`#lib/server/supabase.ts`: public pages, submit/edit/delete) and service-role key (`#lib/server/db/service.ts`: admin, social)                      |
| Drizzle                | Only types (`schema.ts`). Not used for queries. `drizzle.config.ts` + `db:*` scripts exist                                                                                                                      |
| `DATABASE_URL`         | In local `.env` only, points to Kong host port 5432, which is closed from outside. Not used by the app                                                                                                          |
| Supabase features used | Tables + PostgREST only. No Auth, Storage, Realtime, RPC, Edge Functions in the code. To confirm in the DB (§6.1)                                                                                               |
| Security today         | Anon key can read all `posts` rows incl. `edit_token_hash` and `author_email` via public Kong (project-status §6). Goes away with Supabase                                                                      |

### 1.1 Every migration in the repo

| File                                           | Kind                  | Content                                                                         | Applied how                                |
| ---------------------------------------------- | --------------------- | ------------------------------------------------------------------------------- | ------------------------------------------ |
| `drizzle/0000_romantic_franklin_richards.sql`  | drizzle-kit generated | enum `post_status`, table `posts` (no `author_email`)                           | unknown (probably `db:push` or SQL editor) |
| `drizzle/0001_rare_solo.sql`                   | drizzle-kit generated | `posts.edit_token_hash`, `posts.updated_at`                                     | duplicate of the next line                 |
| `drizzle/migrations/add_edit_token_fields.sql` | hand-written          | same 2 columns + comments                                                       | Supabase SQL editor                        |
| `drizzle/migrations/add_social_deliveries.sql` | hand-written          | table `social_deliveries`, index, RLS, revoke, comments                         | Supabase SQL editor                        |
| `drizzle/migrations/add_announcements.sql`     | hand-written          | table `announcements` with 4 CHECK constraints, `social_deliveries.source`, RLS | Supabase SQL editor                        |

**Drift found** (confirmed in Phase 0, §1.3):

- `posts.author_email` is in `schema.ts` and used by the code, but **no migration adds it**. It was added
  in Studio. It exists in the live DB (`text`, nullable).
- `posts.created_at` / `updated_at` are `timestamp` **without** time zone, in Drizzle and in the live DB.
  Server time zone is UTC, and the app writes UTC ISO strings, so all values are UTC.
- CHECK constraints (`announcements_*`, `status in (…)`, `platform in (…)`) exist only in hand-written SQL,
  not in `schema.ts`.
- `drizzle/meta/_journal.json` knows only 0000 and 0001. `db:migrate` against Supabase today would fail
  or do nothing useful.

→ The live DB is the source of truth. §6.1 reads it; §6.2 builds one new baseline from it.

### 1.3 Phase 0 results (live DB, 2026-12-30)

Source: `scripts/db/inspect-supabase.sh`, output in `hhht-supabase-2026-12-30_1331/` (git-ignored: the
dumps hold personal data and an API key).

| Topic                | Result                                                                                                                                                                                                                                                                                                                                                                                                           | Consequence                                                                       |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **Hidden logic**     | Trigger `on_post_insert` on `posts` → function `notify_on_first_pending_post()`. After each insert it counts pending stories. If the count is 1 (queue was empty), it sends an email to the Resend API through `pg_net`. Sender `info@heyheyheytaxi.de`, recipient hard-coded in the function, subject "New pending post submitted", body = post id. Edits that reset a story to `pending` (UPDATE) send nothing | Not in the repo. Without a replacement, moderation emails stop silently → **P15** |
| **Secret in the DB** | Table `public._secrets` (1 row: `RESEND_API_KEY`, read by the trigger). RLS on, policy "allow internal read" `SELECT USING (true)` for all roles, `anon` has ALL grants                                                                                                                                                                                                                                          | **S1** below. Never copy this table                                               |
| Tables               | `posts` 12 (11 approved, 1 rejected, 4 with email, all with token hash), `announcements` 9 (all `ready`), `social_deliveries` 60 (all `site = heyheyheytaxi.de`, only `sent` and `skipped`, 0 `sending`)                                                                                                                                                                                                         | Small: the copy takes seconds. No dev rows                                        |
| Schema               | Matches `schema.ts` + hand-written SQL: all CHECK constraints, PK, `social_deliveries_due` index, enum `post_status`, 4 comments                                                                                                                                                                                                                                                                                 | Baseline = live schema without `_secrets`, trigger, function, RLS, grants         |
| Grants               | `anon`/`authenticated`: ALL on `posts` (RLS off) and `_secrets`. `announcements`, `social_deliveries`: only `service_role`                                                                                                                                                                                                                                                                                       | **S2** below                                                                      |
| Supabase features    | `auth.users` 0, `storage.buckets` 0, `storage.objects` 0, database webhooks 0, `vault.secrets` 0, no `pg_cron`. Edge Functions: only the default `hello` and `main`. Realtime: only Supabase-internal tables                                                                                                                                                                                                     | Nothing else to migrate                                                           |
| Extensions           | Supabase defaults (`pg_net`, `pgcrypto`, `uuid-ossp`, `pg_graphql`, …). App needs only `gen_random_uuid()`, built into Postgres 13+                                                                                                                                                                                                                                                                              | No extension in the new DB                                                        |
| Server               | Postgres 15.8, time zone UTC, DB 13 MB                                                                                                                                                                                                                                                                                                                                                                           | D5 conversion with `PGTZ=UTC` is correct                                          |

**Security findings**

| #   | Finding                                                                                                                                                                                                   | Severity | Fix                                                                                                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | The Resend API key in `_secrets` can be read by anyone who has the anon key, through the public Kong REST API (`/rest/v1/_secrets`). The anon key is only in server env, but Supabase treats it as public | High     | Decided 2026-12-30: rotate the Resend key at cutover only (§10 step 10). No prod DB change before. Accepted risk until then: low as long as the anon key stays in server env only |
| S2  | `anon` can read, change and delete all `posts` rows (incl. emails and token hashes), RLS off. Known (project-status §6)                                                                                   | Medium   | Removed by the migration (no PostgREST any more)                                                                                                                                  |

### 1.2 Code that talks to Supabase (all must change)

| File                                                        | Client  | Calls                                                                    |
| ----------------------------------------------------------- | ------- | ------------------------------------------------------------------------ |
| `src/routes/lesen/data.remote.ts`                           | anon    | list, get by slug, next slug, validate token, insert, update, delete (8) |
| `src/lib/server/feed-utils.ts`                              | anon    | `getPublishedPosts` (RSS, sitemap)                                       |
| `src/lib/server/og.ts`                                      | anon    | `findApprovedStory` (OG/IG images)                                       |
| `src/lib/server/admin/posts.ts`                             | service | list, count ×3, set status, get (4 functions)                            |
| `src/lib/server/admin/announcements.ts`                     | service | 8 functions                                                              |
| `src/lib/server/social/store.ts`                            | service | 11 functions incl. atomic claim and upsert-ignore                        |
| `src/lib/server/social/source.ts`                           | service | 4 queries                                                                |
| `src/routes/api/cron/social/+server.ts`, `social/config.ts` | –       | 503 if `SUPABASE_SERVICE_ROLE_KEY` missing                               |
| `src/lib/server/social/alert.ts`, `dispatcher.ts`           | –       | alert texts: "Supabase-Dashboard", "Zeile auf status = pending setzen"   |
| `src/env.ts`, `.env.example`, `compose.yaml`                | –       | `PUBLIC_SUPABASE_*`, `SUPABASE_SERVICE_ROLE_KEY`                         |
| `package.json`                                              | –       | `@supabase/supabase-js`                                                  |

---

## 2. Decisions (proposed, need OK)

| #      | Decision            | Proposal                                                                                                                                                                            | Why                                                                                                                                                                  |
| ------ | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1 ✅  | Dev and prod DB     | **Two Coolify Postgres resources** in the same project: `heyheyheytaxi-postgres` (prod), `heyheyheytaxi-dev-postgres` (dev). Dev = copy of prod data                                | A shared DB makes every migration on `develop` a prod change, and admin tests on dev change real data. Separate DBs remove this risk. `site` column stays (harmless) |
| D2     | Driver              | `postgres` (postgres.js) + `drizzle-orm/postgres-js`                                                                                                                                | Standard SvelteKit + Drizzle setup, one small dependency                                                                                                             |
| D3     | Migrations          | drizzle-kit `generate` in the repo; apply at app start in the SvelteKit `init` hook (`hooks.server.ts`) with `drizzle-orm/postgres-js/migrator`                                     | No manual SQL editor step any more, same flow local/dev/prod. Migrations must stay backward compatible (old container runs during deploy)                            |
| D4     | Old migration files | Move to `drizzle/legacy/` (never run again), new baseline `drizzle/0000_baseline.sql`                                                                                               | One history that matches the real DB                                                                                                                                 |
| D5     | Timestamps          | All `timestamptz`. `posts.created_at` / `updated_at` change type in the baseline; data loads with `PGTZ=UTC`                                                                        | `timestamp` without tz is read as local time by Node → 1 h shift on a Berlin laptop                                                                                  |
| D6     | RLS / roles         | No RLS, no Supabase roles. App connects as the DB owner user that Coolify creates. DB has no public port                                                                            | Only the server talks to the DB; authorization already lives in the app                                                                                              |
| D7     | Column names        | Use Drizzle camelCase types (`SocialDelivery`, `Post`, `Announcement`) everywhere; delete the hand-written snake_case `Row` types                                                   | Less code; one source of types. Touches `DeliveryTable.svelte` and the dispatcher                                                                                    |
| D8     | Local dev           | Local Postgres 17 in Docker (`compose.dev.yaml`), filled from a dev DB dump                                                                                                         | Port 5432 of the server stays closed                                                                                                                                 |
| D9     | `like_count`        | Keep the column (1:1 migration). Dropping it stays project-status B2                                                                                                                | Keep this change small                                                                                                                                               |
| D10 ✅ | Server commands     | Agent writes the scripts in `scripts/db/` (committed, no secrets), Sebastian runs them over SSH and sends back the output                                                           | No agent access to the server                                                                                                                                        |
| D11 ✅ | Backups             | No S3 in Coolify yet, Supabase has no backup. Phase 0 starts with a full Supabase dump copied **off the server**. An S3 destination is a hard requirement before the cutover (§7.2) | Today one disk failure loses all data                                                                                                                                |

---

## 3. Target architecture

```
SvelteKit (adapter-node, Coolify app)
  └─ #lib/server/db/index.ts   db(): lazy postgres.js pool + drizzle(schema)
       └─ Postgres 17 (Coolify resource, internal network only, daily S3 backup)
hooks.server.ts  init: migrate({ migrationsFolder: 'drizzle' })
```

- `db()` is lazy, because the Docker build runs without env vars (same reason as `serviceClient()` today).
- `DATABASE_URL` in `src/env.ts` (private, optional; `db()` throws a clear error if missing).
- Pool `max: 5`, close it on `sveltekit:shutdown` (adapter-node event).
- Public queries use one shared column set without `authorEmail` and `editTokenHash`
  (`publicPostColumns`, built from `getTableColumns(posts)`). Same rule as today's `PUBLIC_COLUMNS`.

---

## 4. Admin parity: Supabase Studio actions → replacement

Collected from the code, alert emails and the plans (table editor, SQL editor, dashboard mentions).

| #   | Action in Supabase Studio today                                                                   | Where it came from                               | Replacement                                                                                                                                                                                                                                           | Status                                               |
| --- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| P1  | Approve / reject / reopen story                                                                   | project-status decision 5                        | `/admin/geschichten`                                                                                                                                                                                                                                  | exists                                               |
| P2  | Retry failed delivery (`failed` → `pending`)                                                      | alert email text                                 | Button "Erneut versuchen"                                                                                                                                                                                                                             | exists                                               |
| P3  | Post a skipped/backlog story (`skipped` → `pending`)                                              | social plan §12 step 8                           | Button "Doch posten"                                                                                                                                                                                                                                  | exists                                               |
| P4  | **Mark as posted** after "Senden unterbrochen": post did appear (`failed` → `sent`, optional URL) | alert "Bitte prüfen, ob der Post erschienen ist" | New action `markSent` + URL field                                                                                                                                                                                                                     | **new**                                              |
| P5  | **Do not post** a queued or failed delivery (`pending`/`failed` → `skipped`)                      | table editor                                     | New action `skip` "Nicht posten"                                                                                                                                                                                                                      | **new**                                              |
| P6  | See failed / stuck rows                                                                           | social plan §12 "Monitoring"                     | `/admin/social` (pending, sending, failed)                                                                                                                                                                                                            | exists; add tab "Verlauf" (sent + skipped, last 100) |
| P7  | **Edit a story** (typo, remove personal data from the text, change author name)                   | table editor                                     | `/admin/geschichten/[id]`: form for title, content (SimpleEditor), author name. Same sanitizing and limits as `updatePost`. Status stays                                                                                                              | **new**                                              |
| P8  | **Delete a story** (spam, takedown, GDPR erasure)                                                 | table editor                                     | Action `delete` with confirm. Shows links of already sent social posts (must be deleted by hand). Delivery rows stay (no FK, dispatcher skips "Deleted")                                                                                              | **new**                                              |
| P9  | **Remove author email** (GDPR erasure, keep the story)                                            | table editor                                     | Button "E-Mail entfernen" on the story                                                                                                                                                                                                                | **new**                                              |
| P10 | **Find stories of one person** (GDPR access/erasure request)                                      | SQL editor                                       | Search field `?q=` on `/admin/geschichten` over title, slug, author name, email (`ilike`, all statuses)                                                                                                                                               | **new**                                              |
| P11 | Create / edit / release / withdraw / delete announcements                                         | –                                                | `/admin/ankuendigungen`                                                                                                                                                                                                                               | exists                                               |
| P12 | Clean up test data (dev)                                                                          | admin-progress 2026-12-12                        | Separate dev DB (D1) + P8; rest via runbook §12                                                                                                                                                                                                       | covered                                              |
| P13 | Ad-hoc SQL, schema changes, inspect data                                                          | SQL editor                                       | Schema: Drizzle migrations in the repo. Ad-hoc: runbook §12 (`psql` in Coolify terminal, `drizzle-kit studio` over SSH tunnel)                                                                                                                        | covered                                              |
| P15 | **Email when a story waits for moderation** (was DB trigger `on_post_insert`, §1.3)               | DB trigger, not in the repo                      | After a story enters `pending` (new submission, or an edit of an approved/rejected story): count pending; if 1 → email to `NOTIFY_TO_EMAIL` with a link to `{site}/admin/geschichten`. Through `#lib/server/mail.ts`, never throws (like `sendAlert`) | **new**                                              |
| P14 | Backups / restore                                                                                 | Supabase (unclear if configured)                 | Coolify scheduled backup to S3 + one test restore (§7)                                                                                                                                                                                                | **new**                                              |

**Delivery state changes as one allowed-transition table** (pure function, unit-tested):

```
retry:    failed | skipped → pending   (next_attempt_at = now, claimed_at = null)
skip:     pending | failed → skipped   (last_error = 'Skipped by admin')
markSent: failed           → sent      (sent_at = now, external_url = optional input, last_error = null)
```

The SQL `WHERE status IN (…)` enforces the same rule, so a row that changed in between returns 409.
`sending` has no manual action: after 15 min the dispatcher sets it to `failed` with an alert.

**Alert email texts** (`alert.ts`, `dispatcher.ts`): replace "Supabase-Dashboard" and "Zeile auf
status = pending setzen" with a link to `{site}/admin/social` and the button names above.

---

## 5. Code changes (`feat/postgres`)

1. **Deps:** add `postgres` to `dependencies`. `drizzle-orm` stays in `devDependencies` (Vite bundles
   it, the `init` hook runs inside the bundle). Remove `@supabase/supabase-js`.
2. **DB module:** new `src/lib/server/db/index.ts` (`db()`, shutdown). Delete `src/lib/server/supabase.ts`
   and `src/lib/server/db/service.ts`.
3. **Schema:** `schema.ts` matches the live DB from §6.1: add CHECK constraints (`check()`), `timestamptz`
   for `posts`, keep table/column comments as SQL comments in the migration.
4. **Rewrite queries** (same behaviour, same order, same limits):
   - `data.remote.ts`: one helper `findPostWithHash(slug)` for validate/update/delete (also project-status B1).
     "Not found" via empty result instead of `PGRST116`.
   - `feed-utils.ts`, `og.ts`, `admin/posts.ts` (`countPosts` → one `GROUP BY status` query),
     `admin/announcements.ts`.
   - `social/store.ts`: `claimDelivery` = `UPDATE … WHERE status = 'pending' RETURNING`;
     `insertDeliveries` = `onConflictDoNothing` on the primary key; `requeueDelivery` + new
     `skipDelivery`, `markDeliverySent` from the transition table.
   - `social/source.ts`, `dispatcher.ts`, `DeliveryTable.svelte`: camelCase types (D7), `Date` instead of strings.
5. **Admin parity:** P4, P5, P6 tab, P7–P10 (§4). Only form actions and `load` (admin-plan §2).
   **P15** (decided 2026-12-30): `notifyModeration()` in `#lib/server/admin/notify.ts`. Called by
   `submitPost` after a successful insert, and by `updatePost` only if the story was `approved` or
   `rejected` before the edit (`updatePost` also selects `status`). Rule: send if the pending count is 1
   after the change, so a full queue sends no more mail. Recipient `NOTIFY_TO_EMAIL`, sender
   `NOTIFY_FROM_EMAIL`; no new env var. Not configured → log and skip. A failed mail is logged and never
   fails the submission or the edit.
6. **Config:** `src/env.ts` (+ `DATABASE_URL`, − 3 Supabase vars), `social/config.ts` + cron endpoint
   (503 if `DATABASE_URL` is missing), `.env.example`, `compose.yaml` comments, README (local setup).
7. **Docker:** `COPY drizzle ./drizzle` into the final stage (migrations folder at runtime).
8. **Local dev:** `compose.dev.yaml` with `postgres:17-alpine`, npm script `db:up`.
9. **Docs:** update comments that point to `drizzle/migrations/*.sql` (paths change, D4; needs your OK,
   global rule "do not modify comments"); project-status §6 → "done by supabase-to-postgres_v1";
   social plan monitoring section.

**Tests** (only logic that can break silently): transition table (P4/P5/retry), `publicPostColumns`
never contains `authorEmail` / `editTokenHash`. Existing `npm test` stays green.

**Security checks in this change:** admin actions validate ids with zod and stay behind Basic Auth +
`locals.admin`; search uses Drizzle parameters (no string SQL); `markSent` URL must be `https:`;
no public DB port; no DB URL in logs or error messages.

---

## 6. Schema and data

### 6.1 Inspect the live Supabase DB (read-only, before any code) — done, see §1.3

Sebastian runs `scripts/db/inspect-supabase.sh` on the Coolify server and sends back its output and
the schema file. The script is read-only and contains these steps
(container `supabase-db-towcc084swkwok4kcowogocg`):

```sh
S=supabase-db-towcc084swkwok4kcowogocg
# 0. Safety copy first (no backup exists, D11): full dump, then scp it to the laptop
docker exec $S pg_dump -U postgres -d postgres -Fc > supabase-full_$(date +%F).dump
docker exec $S pg_dump -U postgres -d postgres --schema-only -n public > supabase-public-schema_v1.sql
docker exec $S psql -U postgres -d postgres -c "\dt public.*"            # only 3 tables expected
docker exec $S psql -U postgres -d postgres -c "\d+ public.posts"        # author_email, timestamp types
docker exec $S psql -U postgres -d postgres -c "select tablename, policyname, cmd from pg_policies where schemaname='public'"
docker exec $S psql -U postgres -d postgres -c "select event_object_table, trigger_name from information_schema.triggers where trigger_schema='public'"
docker exec $S psql -U postgres -d postgres -c "select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where nspname='public'"
docker exec $S psql -U postgres -d postgres -c "select count(*) from storage.objects"   # expect 0
docker exec $S psql -U postgres -d postgres -c "select count(*) from auth.users"        # expect 0
docker exec $S psql -U postgres -d postgres -c "show timezone"
```

Also check in Studio: Edge Functions (expect none), Database Webhooks (expect none), cron jobs
(`pg_cron`, expect none). Anything unexpected → stop and re-plan.

### 6.2 New baseline

1. Update `schema.ts` to match the dump (plus D5).
2. Move old files to `drizzle/legacy/`, delete `drizzle/meta/`, run `npm run db:generate` → `0000_baseline.sql`.
3. Compare: apply the baseline to the local Docker Postgres, `pg_dump --schema-only`, diff against
   `supabase-public-schema_v1.sql`. Only expected differences: no RLS/grants/Supabase roles, `timestamptz`.

### 6.3 Data copy (script, used 3×: dev fill, prod rehearsal, cutover)

Copies only `posts`, `social_deliveries`, `announcements`. Never `_secrets` (S1).

Script `scripts/db/copy-supabase-data.sh <target-container>`; Sebastian runs it. Verify queries in
`scripts/db/verify.sql`, run on both sides by the script, output side by side.

```sh
SRC=supabase-db-towcc084swkwok4kcowogocg   # read-only on the source
DST=<new postgres container uuid>
# 1. empty the target (only the 3 tables; schema comes from the app's migrations)
docker exec $DST psql -U heyheyheytaxi -d heyheyheytaxi -v ON_ERROR_STOP=1 \
  -c "truncate posts, social_deliveries, announcements"
# 2. copy data only, in one transaction, UTC for the timestamp → timestamptz change
docker exec $SRC pg_dump -U postgres -d postgres --data-only --no-owner --no-privileges -Fc \
  -t public.posts -t public.social_deliveries -t public.announcements \
| docker exec -i -e PGTZ=UTC $DST pg_restore -U heyheyheytaxi -d heyheyheytaxi \
  --data-only --no-owner --single-transaction --exit-on-error
```

**Verify** (run on both, results must match): row count per table, count per `status`,
`max(created_at)`, and `md5(string_agg(id::text || status || slug, ',' order by id))` for `posts`
(same idea for the other two tables with their keys). Plus: 3 sample stories open on the site with
the same date/time.

The target DB must have the migrations applied first, through Drizzle (it records them in
`drizzle.__drizzle_migrations`; a plain `psql < 0000_baseline.sql` would make `init` run it again and
fail). Dev DB: the dev app does it on start. Prod DB: `npm run db:migrate` over an SSH tunnel (§12).

---

## 7. Infrastructure (Coolify, project "Hey Hey Hey Taxi", env `production`)

1. Create `heyheyheytaxi-postgres` and `heyheyheytaxi-dev-postgres`: image `postgres:17-alpine`,
   user + DB `heyheyheytaxi`, generated password, **not public**, same server/destination as the apps
   (internal hostname = resource UUID).
2. **Prerequisite:** add an S3 destination in Coolify (Settings → S3 Storages; provider see §14).
   Until then, Coolify local backups (same server, only protects against user error).
   Scheduled backups for both: daily `0 3 * * *`, S3 target, keep 14. Trigger one, **restore it once**
   into a scratch DB to prove it works.
3. Dev app: set `DATABASE_URL` (internal URL of the dev DB) **before** `feat/postgres` is merged to
   `develop`: the new code stops at start without it, and Coolify deploys on push.
   Keep the old Supabase vars until the cutover is done (harmless, unused).
4. Prod app: **nothing until the cutover.**
5. Enable a healthcheck on both apps (HTTP `/`), so a failed migration in `init` leaves the old
   container running instead of a dead site.
   **Host must be `127.0.0.1`, not `localhost`:** in `node:22-alpine`, `wget localhost` goes to IPv6
   `::1`, but the app listens on IPv4 only, so the check fails and the deploy is rolled back.

---

## 8. Phases

| Phase | Where                            | Steps                                                                    | Done when                                                                |
| ----- | -------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| 0     | server, read-only                | §6.1: full Supabase dump off the server, then inspection                 | dump on the laptop; schema file + answers to §6.1 saved in `plans/`      |
| 1     | `feat/postgres`, local           | §5 code, §6.2 baseline, local Docker DB filled from a dump               | `npm run check`, `npm test`, `npm run lint` green; local smoke test (§9) |
| 2     | Coolify                          | §7 steps 1, 2, 5; §6.3 into **dev** DB                                   | verify queries match                                                     |
| 3     | `develop` / dev.heyheyheytaxi.de | set dev `DATABASE_URL`, then merge `feat/postgres` → `develop` (deploys) | §9 test list passed on dev                                               |
| 4     | prod DB rehearsal                | §6.3 into **prod** DB (no app uses it yet), verify, note the duration    | numbers match; duration known                                            |
| 5     | prod cutover                     | §10                                                                      | prod runs on new DB                                                      |
| 6     | cleanup                          | §11                                                                      | Supabase gone                                                            |

During phases 3–4 prod keeps writing to Supabase. The dev DB is a snapshot; test data on dev
does not reach prod. The cutover copies the **current** Supabase state again.

---

## 9. Test plan on dev (phase 3)

Dev keeps `SOCIAL_MODE=off` except for the marked steps (then `MASTODON_VISIBILITY=direct`, delay 0).

1. Public: `/`, `/lesen` (order, "Nächste Geschichte"), story page, RSS, sitemap, OG + IG images;
   dates/times equal to prod for the same story.
2. Submit → story link → edit with Geheimcode → save (status back to `pending`) → delete.
   Wrong code → 403 text. Old story without hash → "kann nicht bearbeitet werden".
   P15: submit with no pending story → exactly one email with the admin link; a second submit →
   no email. Edit an approved story with an empty queue → one email. Edit a story that is already
   pending → no email. Resend down (wrong key on dev) → submission still succeeds, error in the log.
3. Admin: approve / reject / reopen, counts, search (P10), edit (P7), remove email (P9), delete (P8).
4. Announcements: create, edit, release, withdraw, delete; DB rejects title + body > 236.
5. Social, dry: `curl -H "Authorization: Bearer …" https://dev.heyheyheytaxi.de/api/cron/social?dry=1`
   → same structure as before, preflights OK.
6. Social, live (direct toot + Bluesky, deleted afterwards): approve a test story → `sent`.
   Break the Mastodon token → `failed` + alert email with admin link → P5 skip, P2 retry, P4 mark sent.
   Two parallel cron calls → only one post (atomic claim).
7. Restart the dev app twice → migrations run once, no error in the log.
8. Data check: §6.3 verify queries on the dev DB vs. Supabase (only dev test rows differ).

---

## 10. Prod cutover runbook (phase 5)

Quiet time of day. Plan 30 min. Nobody moderates during the window.

1. Right after a cron run has finished: disable the prod **Scheduled Task** (social cron).
2. Check on Supabase: `select count(*) from social_deliveries where status = 'sending'` = 0.
   If not 0, a run crashed: copy anyway. On the new DB the first run marks the row `failed`
   after 15 min and sends an alert → resolve with P4 or P2.
3. Prod app env: add `DATABASE_URL` (internal prod DB URL). The old code ignores it.
4. Note the time T. Run §6.3 into the prod DB. Run the verify queries.
5. Merge `develop` → `main`, push → prod deploys (migrations in `init` are already applied: no-op).
6. Smoke test prod: `/lesen`, one story, RSS, `/admin` list, `/api/cron/social?dry=1`.
7. Delta check on Supabase: rows with `created_at > T` or `updated_at > T` in `posts`, and new rows in
   the other tables. If any: copy by hand (`psql` insert). Do not re-run §6.3 now: it truncates the
   new DB, which may already have new data.
8. Enable the Scheduled Task again. Watch the next run in the task log (expect: nothing new or the
   normal next post, **no** seeding, because the delivery rows were copied).
9. Remove `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` from both apps.
   No redeploy needed (unused); they go with the next deploy.
10. S1: create a new Resend API key, set it as `RESEND_API_KEY` in both apps, redeploy, send a test
    (submit on dev), then delete the old key in Resend. After this, the Supabase trigger can no longer
    send mail (wanted: no inserts reach Supabase any more).

**Rollback** (until step 8 plus 1 day): redeploy the previous `main` commit, which still reads
Supabase (env vars still there until step 8). Data written to the new DB in between must be copied
back by hand → keep the window short and decide within one day.

---

## 11. Decommission Supabase (phase 6, ≥ 14 days after cutover)

1. Final full dump of the Supabase DB (all schemas) to S3 / archive, keep 90 days.
2. Stop the service `supabase-hey-hey-hey-taxi`, 7 days later delete it incl. volumes.
3. Remove the Kong domain (`supabasekong-…s2.nussknagger.com`) DNS/proxy entry if it exists separately.
4. Remove `DATABASE_URL` pointing to Supabase from every local `.env`. Supabase keys die with the
   service; the Resend key was rotated at cutover (§10.10).
5. Delete the Phase 0 dumps (laptop, server) once the final dump of step 1 is archived.

---

## 12. Runbook: DB access without Studio

- **Quick SQL:** Coolify → resource `heyheyheytaxi-postgres` → Terminal → `psql -U heyheyheytaxi heyheyheytaxi`.
- **GUI:** SSH tunnel `ssh -L 5433:<container-ip>:5432 <server>` (or `docker` port on localhost only),
  then `DATABASE_URL=postgres://…@localhost:5433/heyheyheytaxi npm run db:studio`.
- **Schema change:** edit `schema.ts` → `npm run db:generate` → commit → deploy (runs in `init`).
  Never change the prod schema by hand.
- **Restore:** Coolify backup → restore into a new DB first, check, then switch `DATABASE_URL`.

---

## 13. Risks

| #   | Risk                                                                     | Impact                                                          | Mitigation                                                                                 |
| --- | ------------------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| R1  | Delivery rows missing or old after cutover                               | duplicates on social media, or backlog marked `skipped`         | Cron off during copy (§10.2), `sending` = 0, verify counts per status, check the first run |
| R2  | Unknown Supabase objects (trigger, policy logic, function, stored files) | behaviour lost                                                  | §6.1 before coding; stop if anything unexpected                                            |
| R3  | Timestamp shift (`timestamp` → `timestamptz`)                            | wrong dates, wrong "next story", wrong 24 h announcement window | `PGTZ=UTC` on restore, compare sample dates on dev                                         |
| R4  | Migration fails at start                                                 | site down                                                       | Coolify healthcheck keeps the old container; migrations backward compatible                |
| R5  | Prod writes during the window                                            | lost submission or moderation                                   | short window, nobody moderates, delta check §10.6                                          |
| R6  | No working backup                                                        | data loss                                                       | test restore in §7.2 before cutover                                                        |
| R7  | Behaviour drift in the rewrite (order, 404 vs 500, hidden columns)       | bugs, data leak of `author_email` / `edit_token_hash`           | `publicPostColumns` + test; §9 list                                                        |
| R8  | Hidden DB logic is lost (trigger email)                                  | new stories wait unnoticed                                      | P15 + §9 test; Phase 0 found no other triggers, functions, webhooks or jobs                |
| R9  | Dumps hold emails, token hashes, Resend key                              | data leak                                                       | git-ignored, owner-only files, rotate Resend key (S1), delete after decommission           |

---

## 14. Open questions

Answered 2026-12-30: two DBs (D1), Sebastian runs server commands (D10), no S3 yet (D11),
P4–P10 all in scope, only Sebastian uses Studio. P15: recipient `NOTIFY_TO_EMAIL`, also on edits
that send a story back to moderation. S1: rotate the Resend key at cutover only.

1. S3 provider for backups: **on hold** (Sebastian, 2026-12-30), handled later. Still required before
   the cutover (§7.2). A provider other than Hetzner needs a Datenschutz check.
2. Check before cutover: is `NOTIFY_TO_EMAIL` on prod the address that should get moderation mail?
   Today the trigger sends to a different, hard-coded address.

---

## 15. Progress log

### 2026-12-30 – Phase 1 (code) done on `feat/postgres`

**Built** (all of §5):

- `postgres` 4.4 + Drizzle; `#lib/server/db/index.ts` (`db()`, pool max 5, closes on
  `sveltekit:shutdown`); `init` hook in `hooks.server.ts` runs `drizzle/` migrations on start.
- `schema.ts` = live DB (CHECKs, PK name, `timestamptz`); `publicPostColumns` allowlist, checked by
  TypeScript (`satisfies`: a missing or extra column does not compile).
- `drizzle/0000_baseline.sql` (only migration); old files in `drizzle/legacy/` (README there).
- All queries rewritten; Supabase clients and `@supabase/supabase-js` removed.
- Admin: P4 "Als gepostet markieren" (optional https link), P5 "Nicht posten", P6 tab "Verlauf",
  P7 edit (title, text, name), P8 delete (lists sent posts to remove by hand), P9 "E-Mail entfernen",
  P10 search `?suche=` (all statuses, `%`/`_` escaped). One action `delivery` with the allowed
  transitions in `social/rules.ts` (unit-tested).
- P15 `notifyModeration()` (submit, and edit of an approved/rejected story).
- Alert emails link to `/admin/social`; cron endpoint needs `DATABASE_URL` instead of the service key.
- `compose.dev.yaml` (`npm run db:up`, port 5433), README, `.env.example`, `compose.yaml`, Dockerfile
  (`COPY drizzle`).
- `scripts/db/copy-supabase-data.sh` + `verify.sql` (§6.3).

**Deviations from the plan**

- Copy script: `pg_dump` (plain) piped into `psql -1` with the TRUNCATE in the same transaction,
  instead of `pg_restore`. A failed load leaves the target unchanged. Asks for the target name
  (`CONFIRM=<name>` skips the prompt).
- The 4 SQL `COMMENT ON` texts are not in the baseline; the same notes are in `schema.ts`.
- Admin edits (P7) keep `updated_at`: it stays the marker for edits by the author.
- `postgres` v4 instead of v3: same API; its only behaviour change concerns `timestamp` columns,
  which no longer exist (D5).

**Tested locally** (Docker: Postgres 15 with the real `supabase-public.dump` as source, Postgres 17 as
target):

- Copy: counts and fingerprints equal; a 1 h timestamp shift changes the fingerprint; rerun on a
  filled target OK; wrong confirmation → nothing changed.
- `vite dev` and `node build`: migrations on start; all public pages, RSS, sitemap, OG/IG images;
  remote functions (submit, edit, delete, validate token) incl. 403 texts; results contain no
  `authorEmail` / `editTokenHash`; `<script>`/`onerror` stripped.
- P15: 5 cases (submit to empty queue → mail; 2nd submit, edit of pending, edit with queue ≥ 1 → no
  mail; edit of approved with empty queue → mail). Failed mail does not fail the submission.
- Admin: all pages, 401 without login, cross-site POST 403, search, edit (400 on invalid input),
  remove email, delete (deliveries stay), 9 delivery-action cases (409/400 as specified, `http:` and
  `javascript:` links refused), announcement create/save/release/withdraw/delete, DB CHECK active.
- Social, live against a local fake Mastodon: seeding, sent, retryable error → backoff, permanent
  error → failed + alert, stale `sending` → failed + alert, admin retry → sent, parallel runs → busy,
  token never in logs or DB.
- Docker image: builds without env; on an empty DB the container applies the migration and serves
  all pages; SIGTERM stops it in 3 s.
- `npm run check` 0 errors (1 old warning), `npm test` 37 passed, eslint clean. `prettier --check .`
  fails only on `TaxiHeyIntro.svelte`, as on `develop` (not touched here).

**Next: Phase 2 + 3 (Sebastian, Coolify)** – §7 steps 1 and 5 (S3 on hold), in this order
(changed 2026-12-30: the dev app applies the migrations itself, so no SSH tunnel is needed for dev):

1. Create `heyheyheytaxi-dev-postgres`: `postgres:17-alpine`, user and DB `heyheyheytaxi`, not public.
2. Dev app: add `DATABASE_URL` (internal URL of that DB), enable the healthcheck (`/`, port 3000).
3. Merge `feat/postgres` → `develop`, push → dev deploys and migrates the empty DB.
4. On the server: `bash copy-supabase-data.sh <dev-db-container>` (copy `scripts/db/` there first).
5. §9 test list on dev.

### 2026-12-30 – Phase 3: dev runs on the new DB

- Sebastian: `heyheyheytaxi-dev-postgres` (`kavke2nt8gj0xb64g3riynaf`, nutcracker2, not public, user/DB
  `heyheyheytaxi`), `DATABASE_URL` + healthcheck on the dev app.
- `feat/postgres` fast-forwarded into `develop` (`00cb43c`). First deploy **failed** on the healthcheck:
  host `localhost` → IPv6 `::1`, app on IPv4 only (reproduced with the image: `wget localhost` refused,
  `wget 127.0.0.1` OK). The app and the migration were fine. Set `health_check_host = 127.0.0.1` through
  the Coolify API, redeployed: finished. §7.5 updated; prod needs the same setting.
- Dev check from outside: pages, RSS (11 items), sitemap, remote query with data, `/admin` 401,
  cron 401 (not 503: `DATABASE_URL` and secret set).
- Coolify shows `running:unknown` for both apps; prod (no healthcheck) shows the same, so this is not
  a sign of a problem.
- Healthcheck was turned off once in the UI; that save also set the host back to `localhost`. Turned on
  again through the API (`127.0.0.1`, `/`, port 3000), deploy `8ryc1wb…` finished with the check passing.
  In the UI, always check the switch and the host together.
- Sebastian on dev: copy script ended with OK; stories show; test story submitted → P15 sent the
  email (Resend: "sent" to the correct address, no `[moderation]` error in the log). Waiting for
  "delivered" in Resend; if it bounces or stays "sent", it is a delivery issue, not the app.
- Next: §9 test list on dev. Supabase vars are still set on dev (unused); remove at cutover (§10.9).
