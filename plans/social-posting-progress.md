# Social Auto-Posting – Progress

Tracks the implementation of `plans/social-posting-implementation.md`. Newest entries at the top of the log.

**Branch:** `feat/social-posting` (from `develop`)

## Status

| #   | Step (plan §10)                                        | Status | Notes                                                    |
| --- | ------------------------------------------------------ | ------ | -------------------------------------------------------- |
| 1   | Tooling: Vitest, `@atproto/api`                        | done   | `npm test` = `vitest run`                                |
| 2   | Schema: SQL file + Drizzle types                       | done   | SQL run, anon access denied (verified)                   |
| 3   | Shared preview: `storyPreview()`, `og.ts` + RSS        | done   | RSS description 280 → 200 chars                          |
| 4   | Core modules                                           | done   | 22 unit tests (text, rules)                              |
| 5   | Endpoint `/api/cron/social` with dry mode + preflight  | done   | 401 / off / 500 paths checked against a local build      |
| 6   | Adapters: Mastodon, Bluesky, Instagram                 | done   | untested against the real APIs (needs credentials + SQL) |
| 7   | Env docs: `src/env.ts`, `compose.yaml`, `.env.example` | done   | values validated at startup (mode, platforms, numbers)   |
| 8   | Datenschutz paragraph                                  | done   | needs Sebastian's review (legal text)                    |
| 9   | check / lint / test                                    | done   | 0 errors (1 old warning in `PostEditForm`), build OK     |
| –   | Testing (plan §11)                                     | open   | next: local dry run                                      |
| –   | Rollout (plan §12)                                     | open   | after site launch                                        |

## Before the prod rollout (plan §12)

- [ ] Site launch: `develop` → `main`, prod env (project-status §2 steps 5–7)
- [ ] Instagram token: Access Token Debugger shows _Expires: Never_
- [ ] Mastodon: bot flag on (cultur.social → Preferences → Profile)
- [ ] Instagram: site link in the bio ("Link in der Bio")
- [ ] Datenschutz paragraph reviewed by Sebastian
- [ ] Prod env vars (`SOCIAL_MODE=dry`, `MASTODON_VISIBILITY=public`, delay 30, own cron secret)
- [ ] Prod scheduled task (`*/15`), then go live one platform per day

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

- Dev cleaned up: `SOCIAL_MODE=off` (verified: endpoint returns `{"mode":"off"}`), test stories and
  all `social_deliveries` rows deleted (verified: table empty), Bluesky test post deleted.
- Bluesky test: story `test-bsky-mxkqt8sl` → private toot + public Bluesky post
  (`https://bsky.app/profile/heyheyheytaxi.de/post/3n4ijo2bw652o`). Checked via public API: shared
  text, `langs: de`, 4 hashtag facets, link card with dev URL, title, full preview and thumb.
  Login reuse not verified: Coolify CLI token lacks `read:sensitive` for app logs.
- Bluesky enabled on dev (`mastodon,bluesky`): first run seeded all 5 approved stories (3 real + 2
  Mastodon test stories) as `skipped`; Mastodon unaffected, nothing posted.
- Recovery: real token back, failed row reset to `pending` → one private toot
  (`https://cultur.social/@heyheyheytaxi/117774713039148540`), row `sent`, `last_error` cleared.
- Failure test: `MASTODON_TOKEN=invalid`, test story `masto-fehler-test-mxkqj4lu` → `failed` on the
  first run (1 attempt, `PermanentError: mastodon HTTP 401 … access token is invalid`, no retry).
  Alert email arrived (confirmed by Sebastian).
- Pushing only on request from now on (every push to `develop` deploys dev).
- Edit test: test story edited via Geheimcode (`updated_at` 18:09) and re-approved → 3 runs, no second
  toot, row unchanged (`sent`, same id).
- Dev Mastodon test: approved test story `mastodon-test-mxkq6hcm` → one private toot
  (`https://cultur.social/@heyheyheytaxi/117774663874939291`), row `sent` with id and URL.
  3 sequential runs + 2 parallel runs afterwards: no duplicate; one parallel run got `409 busy` (lock works).
- Dev live, Mastodon only (`direct`, delay 0): first run seeded 3 stories as `skipped`, nothing posted
  (checked in the table). `.env.dev` holds the dev cron secret, so runs can be triggered from here.
- Merged into `develop`, deployed to dev (`ffb9af2`). Coolify Scheduled Task (`wget … $SOCIAL_CRON_SECRET`)
  run once by hand in dry mode: secret expanded inside the container (no 401), same result as locally
  with `site = dev.heyheyheytaxi.de`, all three preflights OK. Coolify masks env values in task logs
  (`<REDACTED>`). A direct call from outside with the local secret got `401`, as intended (dev has its own secret).
- Instagram container test (`?dry=1&igContainer=1`, local build with
  `PUBLIC_SITE_URL=https://dev.heyheyheytaxi.de`): Meta fetched
  `https://dev.heyheyheytaxi.de/ig/lesen/zahnpastataxi-mwy1qip3.jpg` and accepted the caption,
  container `17856974124697334` reached `FINISHED`, not published (quota still 1/100). Proves token,
  image URL and caption end to end. Links used the dev domain as expected.
- Local dry run (`?dry=1`, site `localhost:5173`): all three platforms OK, nothing written.
  - Mastodon: `verify_credentials` OK as `heyheyheytaxi`, limit 500, bot flag still **off**.
  - Bluesky: login OK as `heyheyheytaxi.de` (bsky.social). Sample text shortened to 292 graphemes
    by the fallback (preview cut, title and hashtags intact).
  - Instagram: account `heyheyheytaxi.de`, publishing quota 1/100 (the earlier curl test).
    Image check hit `localhost`, so not yet proof that Meta can fetch it.
  - Seeding would mark all 3 approved stories `skipped` per platform.
- SQL migration run by Sebastian. Verified: anon key read/insert → `42501 permission denied`;
  service-role key read → `200 []`; key's role claim is `service_role`.
- Implementation steps 1–9 done on `feat/social-posting`. Not yet run against the DB or the platforms.
- Decisions: Bluesky fallback (a), og:description unchanged, RSS uses the shared preview,
  Sebastian runs the SQL, Vitest + `@atproto/api` OK, branch `feat/social-posting`.
- Plan adapted: one shared post text for all platforms, preview = same excerpt as OG/IG images
  (`storyPreview()`), same hashtags everywhere, no licence line. Bluesky length conflict documented.
- Plan written, generic plan merged in, env var names added to `.env` / `.env.example` (`2db4279`).
