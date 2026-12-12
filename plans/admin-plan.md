# Admin Section – Plan

**Status:** plan, nothing implemented
**Decided 2026-12-12:** HTTP Basic Auth checked in the app (option C), admin on prod under `/admin`,
stages: moderation → social preview → announcements.

---

## 1. Goals

1. Review submitted stories **in the real site layout** (`PostCard` inside the normal Nav/Footer)
   and approve or reject them, instead of editing `status` in the Supabase dashboard.
2. See per story what social posting will do: the exact texts, the images, the delivery status per
   platform, and retry failed deliveries.
3. Write announcements and post them through the social pipeline in the story format.

Non-goals: multiple users, roles, signup, password reset, audit log.

---

## 2. Authentication

**HTTP Basic Auth, checked in `src/hooks.server.ts`** (new file) for every path under `/admin`.

- Env: `ADMIN_USERNAME`, `ADMIN_PASSWORD` (private, optional in `src/env.ts`).
- Neither set → `/admin/*` returns **404**. A deployment without the vars has no admin at all.
- Request without or with wrong credentials → `401` + `WWW-Authenticate: Basic realm="heyheyheytaxi admin", charset="UTF-8"`.
- Compare via SHA-256 digests + `timingSafeEqual` (same pattern as the cron endpoint).
- Failed attempts go through the existing in-memory rate limiter (`#lib/server/utils/rateLimit.ts`,
  key `admin:{ip}`); when limited → `429` before checking credentials. Needs a small
  "check without counting" helper, so only failures count.
- Success → `event.locals.admin = true` (typed in `app.d.ts`), used by `load`/actions as a second check.
- All admin responses: `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`.
- `robots.txt` on prod: add `Disallow: /admin`.

**Only form actions and `load`, no remote functions in the admin.** Remote functions are served from
`/_app/remote/…`, outside `/admin`. The path guard wouldn't cover them, and browsers only resend Basic
Auth credentials for paths under the protected one. Form actions post to `/admin/…` itself, so the
guard and SvelteKit's CSRF origin check both apply.

No logout: Basic Auth lasts until the browser is closed. Acceptable for one person on their own device.

**Where it runs:** prod only (`heyheyheytaxi.de/admin`). Dev and prod share the database, so an
admin on dev would change real data; dev gets the admin vars only while testing, before the launch.

---

## 3. Stage 1 – Moderation

Routes:

```
src/routes/admin/+layout.server.ts      # locals.admin check (defense in depth), no-store
src/routes/admin/+layout.svelte         # small admin bar: Moderation · Social · Ankündigungen
src/routes/admin/+page.server.ts        # redirect to /admin/geschichten
src/routes/admin/geschichten/+page.server.ts   # load by status, actions: approve, reject
src/routes/admin/geschichten/+page.svelte      # tabs Offen / Freigegeben / Abgelehnt
src/lib/server/admin/posts.ts           # queries via the service-role client
```

- Tabs by status, default "Offen" (`pending`), oldest first. Badge "bearbeitet" if `updated_at` is set
  (an edited story waiting for re-moderation).
- Each story rendered with the real `PostCard` (`showFullContent`), so it looks exactly like on
  `/lesen/[slug]`. Below it: author email (if given) as `mailto:` link for rejection feedback,
  submission date, slug.
- Actions: "Freigeben" (→ `approved`), "Ablehnen" (→ `rejected`), "Zurück auf offen" for approved and
  rejected ones. Each action only changes `status`; nothing else in the row.
- Uses `serviceClient()` from `#lib/server/social/client.ts` (moved to `#lib/server/db/service.ts`
  when a second module needs it).
- Social posting needs no change: it picks up approved stories on its next run, 30 min delay included.

---

## 4. Stage 2 – Social preview

- `/admin/geschichten/[id]`: one story with
  - the three post texts (`adapter.text()`), with length and limit
  - the OG PNG and the Instagram JPEG
  - delivery rows per platform: status, attempts, `last_error`, link to the post
  - action "Erneut versuchen" (`failed` → `pending`, `next_attempt_at = now`)
- Pending stories have no public images (the image routes only serve approved stories). Admin image
  routes `/admin/bild/[id].png` and `/admin/bild/[id].jpg` render them behind the guard, reusing
  `renderOgImage()` / `renderInstagramImage()`.
- Optional: `/admin/social`: all deliveries with status `failed` or `sending`, newest first.

---

## 5. Stage 3 – Announcements

Depends on the open decisions (§7). Sketch:

- Table `announcements` (RLS on, no policies), `social_deliveries.source` column (`story` / `announcement`).
- `/admin/ankuendigungen`: list, create/edit form with live preview of all three texts and the image,
  "Freigeben" sets it ready. Posting through the existing dispatcher, same delay, seeding and retries.

---

## 6. Testing

- Unit (Vitest): Basic Auth header parsing and comparison, 404 when not configured.
- Manual on dev (before launch, admin vars set temporarily):
  1. `/admin` without vars → 404. With vars: no credentials → 401 prompt; wrong → 401; 11 wrong → 429.
  2. `/_app/remote/…` and other routes unaffected.
  3. Approve a test story in the admin → appears on `/lesen`; social posting picks it up (`SOCIAL_MODE=dry` shows it as queued).
  4. Reject, reset to open, edited badge.
  5. `curl -I` shows `no-store` and `noindex`; `robots.txt` on prod disallows `/admin`.
- After testing: remove the admin vars from dev.

## 7. Open decisions for announcements (from the earlier discussion)

1. ~~Where to write~~ → admin section (decided).
2. Second line instead of the author ("Neues von Hey, hey, hey, Taxi!", other, none)?
3. Image: generated yellow card, or own image per announcement?
4. Length: hard limit so nothing is shortened, or shorten like stories?
5. Scheduling (`publish_at`)?
6. Hashtags: same four as stories?
7. Show announcements on the site (news page, RSS)?
