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

- Nothing. Prod steps: plans/project-status.md §2.

## Log

### 2026-12-12

- Pushed (`1c3913d`), dev redeployed with `SOCIAL_MODE=off` (verified: `{"mode":"off"}`; before the
  redeploy it was still `live` — env changes need a redeploy). Line-break fix verified on dev with a
  temporary released announcement (public IG image: "erste zweite dritte Zeile"), then deleted.
- Dev cleanup: all `dev.heyheyheytaxi.de` delivery rows, the test announcement and the two rejected
  test stories deleted. DB now: 3 approved stories, no announcements, no delivery rows.
- Live test on dev by Sebastian (Mastodon `direct` + Bluesky, delay 0): announcement "Test einer
  Nachricht" released in the admin → one private toot and one Bluesky post, both `sent`
  (checked in the table; Bluesky post deleted, confirmed via public API; toot not public → 404).
  Test story approved in the admin, then rejected before any run → no delivery row, nothing posted.
  Not exercised live: admin approval → posting; same path as approving in Supabase (tested earlier).
- Fix: line breaks in announcements vanished on the images ("Zeile\nZeile" → "ZeileZeile", satori-html
  drops them). `ogImageHtml()` now collapses all whitespace to single spaces for title and text;
  covers admin previews, the public Instagram image and the Bluesky thumbnail. Checked visually with
  a 3-line test announcement. Post texts keep their line breaks.
- Browser review on localhost by Sebastian: all good. `feat/admin` fast-forwarded into `develop`,
  pushed, dev deployed (`0832883`). On dev: `/admin` without credentials → 401, robots still
  disallow all, dry run OK (Mastodon + Bluesky, 3 stories would be seeded, nothing queued).
- `add_announcements.sql` run by Sebastian. Verified: anon read/insert on `announcements` → `42501`;
  DB rejects title + body = 237 (`23514`); `social_deliveries.source` exists.
- Local build, full flow: list / new form 200; body 201 chars → 400 "höchstens 200"; `ftp://` link →
  400; create → redirect to the draft; preview shows "Mehr dazu: Link in der Bio"; admin images 200
  (PNG 23 KB, JPEG 70 KB); public IG image 404 as draft, 200 after release; save, release (DB:
  `ready` + `ready_at`); save / delete after release → 409; dry run: `queued: 1` on all three
  platforms with the expected texts (no second line, link line per platform); withdraw → `draft`,
  `ready_at` null, public image 404 again; delete → redirect to list, row gone.
- Test artefacts: SvelteKit answers form actions as JSON unless `Accept: text/html` (redirect shows as
  `"type":"redirect"`), and curl without a body gets 415. Browsers are unaffected.
- Stage 3 built (not pushed, not yet run):
  - SQL `add_announcements.sql`: table `announcements` (RLS, length checks incl. title + body ≤ 236,
    `ready_at` set iff `ready`), column `social_deliveries.source`.
  - Pipeline: `SocialStory` → `SocialItem` (kind, byline, url, Instagram image, CTA);
    `getPostableItems()` / `getItemForPosting()`; text builder moved to `#lib/utils/social-text.ts`
    (browser + server). Announcement Instagram line: "Mehr dazu: Link in der Bio".
  - **Deviation from plan §5:** no seeding for announcements. Seeding detects a platform's first run by
    "no rows yet", so with zero announcements every run would count as first and the first real
    announcement would be skipped. Instead, only announcements released in the last 24 h are queued,
    which also keeps old ones off newly enabled platforms. A manually withdrawn announcement that is
    still queued becomes `skipped`.
  - Admin: `/admin/ankuendigungen` (list with per-platform state), `/neu` (create draft),
    `/[id]` (edit draft with live counter and live text preview from the same functions that post,
    "Speichern & freigeben" with confirm, delete draft, withdraw while nothing is sent — removes unsent
    rows so a re-release gets a fresh delay, images, deliveries with retry).
  - Images: public `/ig/ankuendigung/[id].jpg` (released only, for Instagram), admin previews
    `/admin/bild/ankuendigung/[id].png|jpg` (drafts too). No author, no CTA.
  - Known limit (stories, unchanged): if a platform's first live run sees zero approved stories,
    seeding happens on the first run that sees one, which then gets skipped. Not relevant on prod.
- Stage 2 reviewed by Sebastian (Instagram image size fixed in `4d8f926`).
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
