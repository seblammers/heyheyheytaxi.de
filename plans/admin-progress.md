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

- Visual review of `/admin/geschichten/[id]` and `/admin/social` by Sebastian.

## Log

### 2026-12-12

- Stage 2 implemented (not pushed):
  - `/admin/geschichten/[id]`: social status box (mode, site, platforms, delay), deliveries per
    platform (status, attempts, error, post link, next attempt), the exact three texts with
    count / limit, OG and Instagram image for any status (`/admin/bild/[id].png|.jpg`).
  - `/admin/social`: all `pending`, `sending`, `failed` rows of this site, linked to the story.
  - Action `retry`: `failed` → "Erneut versuchen", `skipped` → "Doch posten" (backlog); only from
    those two states, so nothing sent or sending can be re-sent.
  - Shared: `adapters/index.ts`, `socialStoryFrom()`, `platformLimits`, `DeliveryTable`, `SocialStatus`.
  - Link "Social-Vorschau →" on every story in the list.
- Tested against a local build: detail page 200 with counts (Mastodon 360/500, Bluesky 295/300,
  Instagram 374/2200), images 200 (PNG 55 KB, JPEG 165 KB, `private, no-store`), images without
  credentials 401, bad ids 404, overview 200, retry on a non-failed row 409, invalid input 400.
- Stage 1 reviewed by Sebastian on localhost: works. Starting stage 2.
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
