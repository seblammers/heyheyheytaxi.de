# Social Auto-Posting – Progress

Tracks the implementation of `plans/social-posting-implementation.md`. Newest entries at the top of the log.

**Branch:** `feat/social-posting` (from `develop`)

## Status

| #   | Step (plan §10)                                        | Status | Notes                                                    |
| --- | ------------------------------------------------------ | ------ | -------------------------------------------------------- |
| 1   | Tooling: Vitest, `@atproto/api`                        | done   | `npm test` = `vitest run`                                |
| 2   | Schema: SQL file + Drizzle types                       | done   | **SQL not run yet** (Sebastian, Supabase SQL editor)     |
| 3   | Shared preview: `storyPreview()`, `og.ts` + RSS        | done   | RSS description 280 → 200 chars                          |
| 4   | Core modules                                           | done   | 22 unit tests (text, rules)                              |
| 5   | Endpoint `/api/cron/social` with dry mode + preflight  | done   | 401 / off / 500 paths checked against a local build      |
| 6   | Adapters: Mastodon, Bluesky, Instagram                 | done   | untested against the real APIs (needs credentials + SQL) |
| 7   | Env docs: `src/env.ts`, `compose.yaml`, `.env.example` | done   | values validated at startup (mode, platforms, numbers)   |
| 8   | Datenschutz paragraph                                  | done   | needs Sebastian's review (legal text)                    |
| 9   | check / lint / test                                    | done   | 0 errors (1 old warning in `PostEditForm`), build OK     |
| –   | Testing (plan §11)                                     | open   | next: local dry run                                      |
| –   | Rollout (plan §12)                                     | open   | after site launch                                        |

## Blockers / waiting for

- Run `drizzle/migrations/add_social_deliveries.sql` in the Supabase SQL editor, then check the anon
  key can't read the table (curl at the bottom of the file).
- Credentials in local `.env`: all social values, `SUPABASE_SERVICE_ROLE_KEY`, `SOCIAL_CRON_SECRET`,
  version in `INSTAGRAM_GRAPH_URL`.

## Next: local dry run (plan §11 steps 1–3)

```sh
npm run dev
curl -s -H "Authorization: Bearer $SOCIAL_CRON_SECRET" "localhost:5173/api/cron/social?dry=1" | jq
# Instagram end to end without publishing (needs a public PUBLIC_SITE_URL, e.g. dev):
curl -s -H "Authorization: Bearer $SOCIAL_CRON_SECRET" "localhost:5173/api/cron/social?dry=1&igContainer=1" | jq
```

Dry runs work with `SOCIAL_MODE=off` too (`?dry=1` forces dry mode). They write nothing.

## Deviations from the plan

- `backoff.ts` became `rules.ts` (backoff + failure outcome + HTTP error mapping + scrubbing).
- No separate pure `decide()`: the re-check (deleted / unapproved / approved) lives in
  `dispatcher.ts`, because it needs a fresh DB read anyway.
- `?dry=1` also works with `SOCIAL_MODE=off`, so a dry run never needs a config change.
- Mastodon `Idempotency-Key` is `{site}:{post_id}`, so a dev test post can't swallow the prod one.
- Instagram uses the token in the `Authorization` header, not the URL (keeps it out of logs).
- If the story lookup fails after a claim, the claim is released (back to `pending`) instead of
  waiting 15 min for the stale-claim alert.

## Known limits

- Instagram: if `media_publish` succeeds but the response is lost, the retry posts a second time.
  Rare; Instagram has no idempotency key.
- Datenschutz now says: deleting a story doesn't delete the social posts automatically; authors write
  to us. Matches the decision to defer retraction.

## Log

### 2026-12-12

- Implementation steps 1–9 done on `feat/social-posting`. Not yet run against the DB or the platforms.
- Decisions: Bluesky fallback (a), og:description unchanged, RSS uses the shared preview,
  Sebastian runs the SQL, Vitest + `@atproto/api` OK, branch `feat/social-posting`.
- Plan adapted: one shared post text for all platforms, preview = same excerpt as OG/IG images
  (`storyPreview()`), same hashtags everywhere, no licence line. Bluesky length conflict documented.
- Plan written, generic plan merged in, env var names added to `.env` / `.env.example` (`2db4279`).
