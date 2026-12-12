# Admin Section – Progress

Tracks `plans/admin-plan.md`. Newest log entries at the top.

## Status

| Stage | Content                                    | Status |
| ----- | ------------------------------------------ | ------ |
| 0     | Auth: Basic Auth hook, env vars, robots    | open   |
| 1     | Moderation: list, PostCard, approve/reject | open   |
| 2     | Social preview: texts, images, retry       | open   |
| 3     | Announcements                              | open   |

## Waiting for

- Visual review of `/admin/geschichten` by Sebastian (needs `ADMIN_USERNAME` / `ADMIN_PASSWORD` in `.env`).
- Real approve/reject test with a test story (changes the shared DB).

## Log

### 2026-12-12

- Stage 0 + 1 implemented on `feat/admin` (not pushed):
  - `src/hooks.server.ts`: Basic Auth for `/admin*`, 404 without env vars, `no-store` + `noindex`
    headers, failed attempts rate-limited (new `isRateLimited()` peek, only failures count).
  - `serviceClient()` moved to `#lib/server/db/service.ts` (social + admin use it).
  - `/admin/geschichten`: tabs Offen / Freigegeben / Abgelehnt with counts, real `PostCard`,
    info row (submitted, edited badge, author email as `mailto:`, link to the live page),
    one form action `status` (approve / reject / reopen), validated with zod.
  - `robots.txt` on prod: `Disallow: /admin`. 6 new unit tests (auth parsing / compare).
- Tested against a local build: not configured → 404; no / wrong credentials → 401 with
  `WWW-Authenticate`; 4th wrong attempt within a minute → 429 (also for the right password until the
  minute is over); right credentials → page with correct counts, `private, no-store`,
  `noindex, nofollow`; `/administration` 404, `/lesen` unaffected; action with unknown id → 404
  message, invalid input → 400, without credentials → 401, cross-site POST → 403.
- Note: adapter-node assumes `https` when `ORIGIN` is not set, so local curl tests need
  `Origin: https://…` for form actions. In Coolify (HTTPS) this matches.
- Announcement decisions recorded (plan §5, §7): no second line, generated image without author/CTA,
  hard limit, now + 30 min, same hashtags, social media only.
- Decided: Basic Auth in the app (option C), admin on prod under `/admin`, stages moderation →
  social preview → announcements. Plan written.
