# Project Status & Review – heyheyheytaxi.de

**Last updated:** 2026-12-05
**Replaces:** `mvp-status.md`, `project-review.md`, `ideas-and-todos.md` and the finished
implementation plans (token system, posts infrastructure, RSS/sitemap, Supabase init research).

---

## 1. Where we stand

| Branch    | Deployed at                  | State                                            |
| --------- | ---------------------------- | ------------------------------------------------ |
| `main`    | https://heyheyheytaxi.de     | Placeholder landing page only (`9170467`)        |
| `develop` | https://dev.heyheyheytaxi.de | Full app, publicly reachable, real Supabase data |

`develop` is **72 commits** ahead of `main`. Going public = merging `develop` → `main`.
`robots.txt` is host-aware: indexing is only allowed on `heyheyheytaxi.de`.

**Health:** `svelte-check` 0 errors / 1 warning (`PostEditForm` `state_referenced_locally`),
eslint clean, prettier clean.

### What's built (on `develop`)

- Submit story (TipTap editor, title, required name/pseudonym, optional email, license + rules
  checkboxes enforced server-side, honeypot, in-memory rate limit per IP)
- `/lesen` list, `/lesen/[slug]` detail with "Nächste Geschichte", license badge + `rel="license"`
- Edit/delete via Geheimcode (bcrypt hash in DB, optional localStorage), confirmation view after saving
- Story link shown after submit (replaces the old status page)
- Pages: `/ueber` (with book covers), `/regeln`, `/so-gehts`, `/kontakt` (obfuscated email),
  `/impressum`, `/datenschutz`, `/rss`, custom error page
- SEO: central `Meta` component, generated OG images per page and story (incl. excerpt),
  Instagram portrait JPEG (`/ig/lesen/[slug].jpg`), RSS feed, sitemap, favicon set
- Resend inbound webhook: mail to `hallo@` triggers a notification email
- Nav/Footer grouped by intent, morphing taxi logo, animated intro on home
- Docker/Coolify setup (Node 22 LTS), SvelteKit 3 + Vite 8
- Moderation: admin section `/admin` (HTTP Basic Auth, `ADMIN_USERNAME` / `ADMIN_PASSWORD`, 404
  without them): stories by status in the real `PostCard`, approve / reject / reopen
  (plans/admin-plan.md)
- Social posting to Mastodon, Bluesky, Instagram via `/api/cron/social` (Coolify scheduled task),
  one shared text, 30 min delay, retries, alert emails; social preview and retry in the admin
  (plans/social-posting-implementation.md, progress in plans/social-posting-progress.md)
- Announcements written in the admin and posted through the same pipeline
- Vitest unit tests (`npm test`)

---

## 2. Remaining before launch

1. ✅ **Fix review items** (section 4): A1, A2, A3 done, A5 dropped. A4 optional (one-liner).
2. ✅ **Manual test on dev:** submit → story link → "In Browser speichern" → edit → save → delete;
   footer links; all static pages; email link with JS; RSS/sitemap/OG images
3. ✅ **Review texts** (Sebastian): `/ueber`, `/impressum`, `/datenschutz`
4. ✅ Make sure `hallo@heyheyheytaxi.de` exists and the webhook notification arrives
5. **Seed stories:** ≥ 3 approved stories, remove test data
6. **Coolify prod:** env vars for `main` (Supabase, `PUBLIC_SITE_*`, Resend, `ADMIN_*`,
   `SUPABASE_SERVICE_ROLE_KEY`); DB is shared with dev (decided 2026-12-12)
7. **Merge `develop` → `main`**
8. **Remove `ADMIN_*` from dev** after the launch: shared DB, so only prod gets an admin
9. **Social posting rollout** on prod: checklist in plans/social-posting-progress.md

---

## 3. Decisions (2026-11-14, extended 2026-12-05)

1. Status page dropped; story link shown after submit instead.
2. Contact: plain email `hallo@heyheyheytaxi.de`, obfuscated. No contact form.
3. Author email: optional, kept. Rejection-feedback promise on `/regeln` stays.
4. Report button: post-launch.
5. Moderation: Supabase dashboard only for v1.
6. Copy ("ausgedacht" on `/einreichen`) stays as is; `/ueber` explains the context.
7. Test data: Sebastian, ≥ 3 stories at launch.
8. Supabase lockdown: deferred (section 6).
9. **Resend not named in Datenschutz** (2026-12-05): Resend is only the mail backend for
   `hallo@`, comparable to any other email provider, so it isn't listed separately.

**Impressum data:** Sebastian Lammers, c/o nussknagger GmbH, Warthestr. 1, 12051 Berlin,
hallo@heyheyheytaxi.de

---

## 4. Consistency review (2026-12-01) – fix plan

Nothing implemented yet. Suggested order: **A → B → C → D**, one PR each.

### A. Bugs & privacy (small, high value)

| #   | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Where                                                                  | Fix                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------- |
| A1  | ✅ _Fixed (`7a9f30b`, `fd4a42e`): `validateEditToken` is now a `command()` (POST body); the call in the edit page's `$effect` is wrapped in `untrack()` to avoid an effect loop. Verified in browser. C6 still open._ **Edit token still lands in URLs.** `validateEditToken` is a `query()`; SvelteKit sends queries as `GET /_app/remote/…?payload=<devalue-encoded args>` (verified in kit source) → token in proxy/access logs, undoing the "token out of URL" fix.                                                 | `routes/lesen/data.remote.ts`, edit page                               | Make it a `command()` (POST). Do together with C6.                  |
| A2  | ✅ _Fixed (`290a355`): reproduced by Sebastian, success handling now per submission via `.enhance()`, server errors shown in the dialog. Verified in browser._ **Delete dialog may auto-redirect.** `$effect` on `deletePost.result` – remote form results are module-level singletons and survive navigation (see comment in `PostEditForm`). After one delete, opening another edit page could immediately redirect to `/lesen`. Not yet reproduced. The `!result.success` error block is unreachable (errors throw). | `DeleteStoryDialog.svelte`                                             | Use `.enhance()` like `PostEditForm`.                               |
| A3  | ✅ _Fixed: shared `#lib/utils/excerpt.ts`; OG/IG images additionally needed a fix in the render pipeline (satori-html doesn't decode entities, so `OgImage` inserts text raw and `og.ts` passes pre-rendered HTML; image URL hash got a version)._ **HTML entities shown as text.** `getPreview` strips tags but doesn't decode entities → "Tom &amp; Jerry" in cards and OG/IG images. A correct `excerpt()` already exists in `feed-utils.ts`.                                                                        | `utils/preview.ts`, `server/feed-utils.ts`, `server/og.ts`, `PostCard` | One shared `excerpt()` (non-server util) used by cards, OG and RSS. |
| A4  | `<time datetime={date.toString()}>` – invalid datetime format.                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `PostCard.svelte`                                                      | `toISOString()`                                                     |
| A5  | ❌ _Dropped (decision 9): Resend is just the mail backend, like any email provider._ ~~Datenschutz doesn't mention Resend.~~                                                                                                                                                                                                                                                                                                                                                                                            | `datenschutz/+page.svelte`                                             | –                                                                   |

### B. Data layer consolidation (no behaviour change)

- **B1 – `src/lib/server/posts.ts`:** three separate "approved posts" queries with their own column
  lists/mapping (`getApprovedPosts`, `getPublishedPosts`, `findApprovedStory`). Also the
  token-check block (fetch hash → 404/403 → bcrypt) is copy-pasted 3× (validate/update/delete)
  → `verifyPostToken(slug, token)`. Covers the old "split `data.remote.ts`" backlog item.
- **B2 – Like-button leftovers:** `like_count` in `PUBLIC_COLUMNS`, `SupabasePost`,
  `transformPost`, schema; stale "Edra" comment in `schema.ts`. _Open: also drop the DB column?_
- **B3 – Imports:**
  - `PublicPost` lives in `server/db/schema.ts` but is imported by client components → `src/lib/types.ts`.
  - Components import `../../routes/lesen/data.remote` → move to `src/lib/remote/posts.remote.ts`
    so everything uses `#lib/…`. _Open: move, or keep next to routes?_
  - `src/lib/index.ts` is unused and re-exports the server schema → delete.
- **B4 – Absolute URLs:** `Meta` and `StoryLinkBox` use `page.url.origin`, feeds use `site.url`.
  Use `site.url` everywhere; optionally add `<link rel="canonical">` in `Meta`.

### C. UI consistency (follows the `nk-button` refactor `7e3ffe3`)

- **C1 – `.nk-input`:** identical input class string repeated 5×.
- **C2 – `.nk-link`:** `text-taxi-blue hover:underline font-medium` ~17×; the
  "← Zurück zur Geschichte" nav block 3× in the edit page.
- **C3 – `FieldIssues.svelte`:** field-issue `{#each}` repeated 8×. Optionally a shared
  `StoryFields` (title + editor + hidden textarea) for `PostForm` / `PostEditForm`.
- **C4 – Copy-to-clipboard:** duplicated in `EditTokenBox` + `StoryLinkBox`, no failure
  handling → shared helper/component. Replace `alert()` in `EditTokenBox` with inline feedback.
- **C5 – Dead/redundant code:**
  - `PostForm`: redundant textarea-sync `$effect`, `editToken` state + effect (derive from result),
    `showAnotherForm` never set, `window.location.reload()` for "another story".
  - `SimpleEditor`: unused `getHTML` / `isEmpty` exports.
  - `PostEditForm`: last svelte-check warning.
- **C6 – Edit page state:** `$effect` + async IIFE + 4 flags + `goto({ refreshAll })`.
  `PersistedState` is already reactive, so the reload is unnecessary. Additional findings:
  - The "Geheimcode passt nicht" view is unreachable for stored tokens: an invalid token is
    removed from localStorage, `token` becomes `null`, the effect resets the result, and the
    entry form shows instead. Either drop the view or show the reason above the form.
  - Calling a `command()` inside `$effect` needs `untrack()` (its `pending` counter is reactive).
    A refactor should move the check out of the effect, e.g. into an explicit async function.
- **C7 – Small items:**
  - Error page `h-screen` vs. home `min-h-svh`.
  - Story `failed` snippet says "nicht gefunden" for every error, incl. 500.
  - Stale comment in `+error.svelte` mentions "Bearbeitungstoken" (now "Geheimcode") – only change with OK.

### D. Tooling & config

- **D1 – Dependencies:** dev tooling still in `dependencies` (eslint*, prettier*,
  typescript-eslint, `@types/*`, tailwind, `vite-plugin-devtools-json`, globals); `@types/node`
  listed twice. Dockerfile `deps` stage installs all of it into the runtime image → move to
  devDependencies, `npm ci --omit=dev`. Verify with a Docker build: adapter-node does not bundle
  packages listed in `dependencies`.
- **D2 – `tailwindcss-animate`** is a Tailwind v3 plugin; v4 replacement is `tw-animate-css`.
  Needs a visual check of the nav popover.
- **D3 – Drift:**
  - `compose.yaml` lacks `PUBLIC_SITE_*`.
  - Dockerfile comment still says "Vite 7".
  - README has no env/setup docs.
- **D4 – Rate limiting:**
  - "3 per minute" logic is really a cooldown.
  - `getClientIP` could fall back to `getClientAddress()`.
  - No limit on validate/update/delete (bcrypt CPU cost).
- **D5 – Known backlog:**
  - ✅ Duplicate `--font-sans` in `layout.css` removed (2026-12-05).
  - Drizzle used only for types (decide keep vs. drop).
  - Hand-written `drizzle/migrations/add_edit_token_fields.sql` next to generated migrations.

---

## 5. Post-launch backlog

- Report/Melde button (`ae1c8d23`) – contact email covers reports until then
- Accessibility audit (`b9a7ab79`) – skip link, focus management, aria-live for async loading
- Notification on new submission (admin UI exists since 2026-12-12)
- Rate limiter is in-memory, per instance (fine for one container)
- Supabase lockdown (section 6)

---

## 6. Deferred: Supabase lockdown

> **2026-12-30:** replaced by the full move to plain Postgres, see `plans/supabase-to-postgres_v1.md`.

**Findings**

- The anon key can read **all** rows via the Supabase REST API (incl. rejected posts and
  `edit_token_hash`). The app updates/deletes with the anon key, so RLS is off or permissive.
- The anon key is **not** shipped to the browser (`$app/env/public` only imported server-side).
  Risk is moderate, not critical.
- Still worth fixing: Supabase treats the anon key as public by design, the `PUBLIC_` prefix
  invites client-side use, and Kong is internet-facing.
- Open: will prod (`main`) share the dev DB?

**Target model:** only the SvelteKit server talks to the DB (all authorization already lives
server-side). Server uses the **service-role key** (private env, bypasses RLS); anon gets RLS
enabled with **no policies**.

**Steps**

1. Code: `src/lib/server/supabase.ts` reads `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` from
   private env, falls back to the old `PUBLIC_*` vars until set. Update `src/env.ts`, `.env.example`.
2. Env: add both vars in Coolify (runtime-only, locked) and local `.env`.
3. Deploy, verify dev unchanged.
4. SQL – inspect first:
   ```sql
   select relname, relrowsecurity from pg_class where relname = 'posts';
   select policyname, roles, cmd, qual, with_check from pg_policies where tablename = 'posts';
   ```
   then:
   ```sql
   alter table public.posts enable row level security;
   drop policy if exists "<each existing policy>" on public.posts;
   revoke all on public.posts from anon, authenticated; -- optional
   ```
5. Verify: anon read returns `[]`/error, anon insert refused; app list/submit/edit/delete work.

**Rollback:** `alter table public.posts disable row level security;`

**Alternative:** direct Postgres via `DATABASE_URL` + Drizzle (bypasses RLS, makes Drizzle
actually used) – larger refactor.

---

## 7. Open questions

1. B2: drop the `like_count` column in the DB too?
2. B3: move `data.remote.ts` into `src/lib/remote/` or keep it next to the routes?
3. Prod DB: shared with dev or separate?
