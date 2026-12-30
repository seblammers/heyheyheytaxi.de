# Social Auto-Posting – Implementation Plan for heyheyheytaxi.de

**Status:** plan, nothing implemented
**Based on:** a generic social-posting plan (since removed), checked against the repo and Coolify on 2026-12-12
**Scope:** Mastodon, Bluesky and Instagram (all credentials exist), one rollout

This file is self-contained: it holds everything needed to implement, test and roll out the feature.

---

## 1. Decisions (2026-12-12)

| Topic             | Decision                                                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Mastodon          | `https://cultur.social/@heyheyheytaxi` (Mastodon 4.7.7, 500 chars, URLs count 23; account not flagged as bot yet)                |
| Bluesky           | `@heyheyheytaxi.de` (handle via DNS TXT, PDS on bsky.network → `BLUESKY_SERVICE=https://bsky.social`). Tests run on this account |
| Instagram         | `EAA…` token (Facebook Login), posting already verified via curl → host `graph.facebook.com`, no token refresh                   |
| Database          | Prod and dev share the Supabase DB → `site` column in the state table is required                                                |
| Hashtags          | All platforms: `#taxigeschichten #heyheyheytaxi #kindergeschichten #vorlesen`                                                    |
| Post text         | One shared text for all platforms; preview = the same 200-char excerpt as on the OG/IG images and story cards (§6)               |
| Bluesky length    | Shorten preview, then title, only when over 300 graphemes; the link card shows the full preview                                  |
| og:description    | Story pages keep the generic `storyDescription` (Mastodon card shows it)                                                         |
| RSS excerpt       | Switches to the same 200-char preview                                                                                            |
| SQL migration     | Sebastian runs it in the Supabase SQL editor                                                                                     |
| Packages / branch | `vitest`, `@atproto/api`; work on `feat/social-posting` from `develop`                                                           |
| Retraction        | Not now. Deleting social posts when a story is deleted is a possible future feature (§13)                                        |
| Delay             | 30 minutes between "first seen as approved" and posting                                                                          |
| Credentials       | Variable names added to `.env` and `.env.example` (empty); Sebastian fills in the values                                         |

---

## 2. Findings from the repo and Coolify

| Question        | Finding                                                                                                                                                                                                                            | Consequence                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Adapter         | `@sveltejs/adapter-node` (configured in `vite.config.ts`, SvelteKit 3.4)                                                                                                                                                           | Server endpoint + Coolify Scheduled Task works                                                                                               |
| Content source  | Supabase table `posts`, `status = 'approved'`; RSS is built from `getPublishedPosts()` in `src/lib/server/feed-utils.ts`                                                                                                           | **No RSS parsing.** Query `posts` directly                                                                                                   |
| Stable ID       | `posts.id` (uuid). `slug` is also stable (edits don't change it)                                                                                                                                                                   | Key deliveries by `post_id`                                                                                                                  |
| Database        | Self-hosted Supabase (Coolify service `supabase-hey-hey-hey-taxi`), accessed via `supabase-js` + **anon key**. Drizzle only for types; migrations run by hand in the Supabase SQL editor (`drizzle/migrations/`)                   | **Store state in Postgres, not SQLite.** No volume, no native module, Dockerfile unchanged                                                   |
| RLS             | Off/permissive on `posts` (project-status §6). Anon key can read/write everything via the public Kong URL                                                                                                                          | New table **must** have RLS on with no policies and be accessed with the service-role key (exists in Coolify: `SERVICE_SUPABASESERVICE_KEY`) |
| Approval time   | No `approved_at` column. `created_at` = submission time. Moderation = flipping `status` in the Supabase dashboard                                                                                                                  | Detect "new" as "approved and not yet in `social_deliveries`", not by date                                                                   |
| Edits / deletes | `updatePost` sets status back to `pending`; `deletePost` hard-deletes the row                                                                                                                                                      | Re-check approval right before sending; deleted story → `skipped`                                                                            |
| Images          | `/og/lesen/[slug].png` (1200×630, ~20 KB) and `/ig/lesen/[slug].jpg` (1080×1350 JPEG, ~110 KB, made for the IG API) already exist, approved stories only                                                                           | No image generation work. Bluesky card thumb fits the 1 MB blob limit easily                                                                 |
| Env             | SvelteKit 3 `src/env.ts` + `defineEnvVars`, imported from `$app/env/private`. Runtime by default; all vars declared optional because the Docker build runs without env                                                             | Add new vars there as `optional`, validate in `social/config.ts`                                                                             |
| Docker          | `node:22-alpine`, `USER node`, port 3000, `CMD node build`. Busybox `wget` available, no `curl`                                                                                                                                    | Scheduled task uses `wget`                                                                                                                   |
| Coolify apps    | `develop hey hey hey taxi` (`s4g0kg8w48wo0g804gowoc80`, dev.heyheyheytaxi.de, branch `develop`, full env). `frontend hey hey hey taxi` (`d8koo8k8s84840ssk0s0o8gw`, heyheyheytaxi.de, branch `main`, only `NODE_ENV`, placeholder) | Prod isn't launched yet. Social posting goes live **after** the launch (project-status §2 step 6/7)                                          |
| Mailer          | `sendEmail()` in `src/lib/server/mail.ts` (Resend), `NOTIFY_TO_EMAIL` already set                                                                                                                                                  | Alerts by email, no webhook service                                                                                                          |
| Admin / auth    | None. Moderation happens in the Supabase dashboard                                                                                                                                                                                 | No admin page. Status and manual retry happen in the Supabase table editor as well                                                           |
| Tests           | No test runner                                                                                                                                                                                                                     | Add Vitest (dev dependency) for the pure modules only                                                                                        |
| Conventions     | `#lib/…/*.ts` imports, `[tag]` prefixed `console.error`, plain `fetch` instead of SDKs (mail.ts), "why" comments, user-facing text in German                                                                                       | Follow them; only Bluesky gets an SDK (`@atproto/api`), because facets and blob upload are tedious by hand                                   |
| Consent         | Submit form already says "Ich räume der Plattform das Recht ein, die Geschichte auch auf Social Media zu teilen" and `/regeln` lists it                                                                                            | Legal basis exists. Datenschutz needs a paragraph (§9)                                                                                       |

### Deviations from the generic plan

- Postgres table in Supabase instead of SQLite on a volume.
- No `posts` copy table and no `credentials` table: the source table already holds the content, the
  Bluesky session lives in memory, and the Instagram page token doesn't expire. Only `social_deliveries`.
- Seeding per platform (first run for a platform marks all existing stories `skipped`), not "DB empty".
- Posting delay (`SOCIAL_DELAY_MINUTES`) so a wrong approval can be undone before anything goes out.
- `site` column in the state table, because dev and prod share one Supabase DB.
- One post per platform per run (`MAX_PER_RUN=1`): a launch batch trickles out at 4/h instead of bursting.
- No admin page, no webhook alerts, no OG generation (all exist or are covered otherwise).
- Instagram is built now, not deferred.

---

## 3. Architecture

```
Coolify Scheduled Task (*/15, prod container)
  → GET /api/cron/social  (Bearer SOCIAL_CRON_SECRET)
  → dispatcher.run()
      1. load approved stories (service-role client)
      2. per enabled platform: seed (first run) or insert `pending` rows for unseen stories
      3. claim due rows atomically (pending → sending), max 1 per platform
      4. re-check story is still approved → adapter.publish() → sent / retry / failed
  → JSON summary
```

### Files

```
src/lib/server/social/
  types.ts            # SocialStory, Adapter, PublishResult, SkipDelivery, PermanentError, RetryableError
  config.ts           # reads $app/env/private (parsed in src/env.ts), enabled platforms
  client.ts           # service-role supabase client (private env, only used here)
  store.ts            # all queries on social_deliveries
  source.ts           # getApprovedStories(): SocialStory[]
  dispatcher.ts       # runSocialPosting({ dry, igContainer })
  rules.ts            # backoff, failure outcome, HTTP error mapping, secret scrubbing; pure
  text.ts             # shared text, length fallback, per-platform limits; pure
  alert.ts            # sendEmail() wrapper, one mail per failed transition
  adapters/
    mastodon.ts       # adapter: shared text + URL line
    bluesky.ts        # adapter: shared text + link card
    instagram.ts      # adapter: shared text + "Link in Bio" line + IG image
src/routes/api/cron/social/+server.ts
drizzle/migrations/add_social_deliveries.sql
```

Plus one small refactor outside the module: `storyPreview(rawHtml)` = `excerpt(sanitizeStoryHtml(rawHtml))`
in `src/lib/server/story-preview.ts`, used by `og.ts` (`findApprovedStory`) **and** `social/source.ts`.
That makes "same preview as the images" a code guarantee instead of two calls that happen to match.

Pure modules (`text`, `rules`) must not import `$app/*`, so Vitest can run them without SvelteKit.

Reuse: `postUrl()` / `absoluteUrl()` from `feed-utils.ts`, `excerpt()` from `#lib/utils/excerpt.ts`,
`sanitizeStoryHtml()`, `renderOgImage()` + `storyImageCta` (in-process thumb for Bluesky, avoids a
self-fetch over the public URL), `sendEmail()`, `timingSafeEqual` pattern from `webhookSignature.ts`.

### Core contracts

```ts
export type PublishResult = { externalId: string; externalUrl?: string };

export class SkipDelivery extends Error {} // adapter throws → row becomes `skipped`
export class PermanentError extends Error {} // no retry: 4xx other than 429, validation, bad credentials

export interface Adapter {
	name: 'mastodon' | 'bluesky' | 'instagram';
	publish(story: SocialStory): Promise<PublishResult>;
	preflight(story?: SocialStory): Promise<Record<string, unknown>>; // read-only checks for dry mode
}
```

The post text is built once by the pure `socialText(story)` in `text.ts` (unit-testable). Adapters
only add their link mechanics (§6). No platform-specific `if`s outside `adapters/`: adding a platform = one adapter file + one config entry.

### Normalized story

```ts
export interface SocialStory {
	id: string; // posts.id
	slug: string;
	title: string;
	authorName: string | null; // CC BY-SA attribution
	preview: string; // storyPreview(content): identical to the text on the OG/IG images
	url: string; // postUrl(slug), absolute via PUBLIC_SITE_URL
	createdAt: Date;
}
```

---

## 4. Data model

`drizzle/migrations/add_social_deliveries.sql`, run **once** in the Supabase SQL editor (shared DB,
same procedure as `add_edit_token_fields.sql`). Also add the table to `src/lib/server/db/schema.ts` for types.

```sql
create table if not exists public.social_deliveries (
  site            text        not null,              -- PUBLIC_SITE_URL host, e.g. heyheyheytaxi.de
  post_id         uuid        not null,              -- no FK: keeps the record (and external_url) after a story is deleted
  platform        text        not null check (platform in ('mastodon','bluesky','instagram')),
  status          text        not null default 'pending'
                  check (status in ('pending','sending','sent','failed','skipped')),
  slug            text        not null,              -- snapshot for humans in the table editor
  external_id     text,                              -- Mastodon status id / at:// uri / IG media id
  external_url    text,
  attempts        integer     not null default 0,
  last_error      text,
  next_attempt_at timestamptz not null default now(),
  claimed_at      timestamptz,
  sent_at         timestamptz,
  created_at      timestamptz not null default now(), -- = first seen as approved, drives the delay
  primary key (site, post_id, platform)
);

create index if not exists social_deliveries_due
  on public.social_deliveries (site, status, next_attempt_at);

-- Only the server (service-role key) may touch this. The anon key is effectively public
-- (project-status §6), and this table controls what gets posted.
alter table public.social_deliveries enable row level security;
revoke all on public.social_deliveries from anon, authenticated;
```

Verify after running: `select` on `social_deliveries` via the anon key returns an error / `[]`.

Keeping `external_id` / `external_url` (and no FK) means a future retraction feature (§13) needs no
schema change.

Status semantics:

- `pending`: should be sent (once due and past the delay).
- `sending`: claimed by a run. Older than 15 min = run crashed mid-publish → `failed` with
  "interrupted, check platform manually" (never auto-retried: it may have been posted).
- `sent`: done, `external_id` / `external_url` stored.
- `failed`: permanent error or `SOCIAL_MAX_ATTEMPTS` reached. Needs manual attention (alert email);
  retry by setting it back to `pending` in the table editor.
- `skipped`: intentionally not sent (seeded backlog, story deleted before sending).

**Bluesky session:** kept in memory only (module-level `AtpAgent`). That means one `login()` per
container start plus refreshes; well below the createSession limits (30/5 min, 300/day).

---

## 5. Dispatcher rules

1. **Lock:** module-level `running` flag → `409 { skipped: 'busy' }`. The DB claim (rule 4) makes it
   safe even if two containers (dev + prod) ran against the shared DB.
2. **Ingest** (per enabled platform):
   - No rows for `(site, platform)` yet → insert all approved stories as `skipped` (seed). Log count.
   - Otherwise insert `pending` for approved stories without a row (`upsert … ignoreDuplicates`).
3. **Due:** `status = 'pending' and next_attempt_at <= now() and created_at <= now() - SOCIAL_DELAY_MINUTES`,
   oldest story first, limit `SOCIAL_MAX_PER_RUN` (default 1) per platform.
4. **Claim:** `update … set status='sending', claimed_at=now() where pk = … and status='pending'`
   with `.select()`; zero rows returned = someone else has it, skip.
5. **Re-check** the story right before publishing:
   - deleted → `skipped`
   - not approved (edited, waiting for re-moderation) → back to `pending`, `next_attempt_at = now + 15 min`
     (no attempt counted). It goes out once it's approved again.
6. **Publish** and map the outcome: success → `sent`; `SkipDelivery` → `skipped`;
   `PermanentError` → `failed`; anything else (network, 5xx, 429) → `attempts + 1`, store `last_error`,
   backoff `next_attempt_at = now + 5 min × 2^attempts` (cap 6 h), `failed` at `SOCIAL_MAX_ATTEMPTS`
   (default 5). On 429, honour `Retry-After` / rate-limit reset headers instead.
7. **Alert:** on every transition to `failed`, one email to `NOTIFY_TO_EMAIL` (platform, slug, error).
   Alert failures are logged, never thrown.
8. `last_error` is truncated to 500 chars and passed through a scrubber that removes the configured
   secrets, so tokens never land in the table.
9. Platforms are independent: a failure on one never touches the others' rows.
10. 1 s pause between API calls to the same platform.

---

## 6. Adapters

### Shared text (`socialText()` in `text.ts`)

Every platform posts the same text:

```
{title}
Eine Taxi-Geschichte von {author}

{preview}

#taxigeschichten #heyheyheytaxi #kindergeschichten #vorlesen
```

- `preview` = `storyPreview()`, the same ≤ 200-char excerpt as on the OG/IG images and story cards.
- Empty `authorName` → "anonym". The name is the CC BY-SA attribution; the site shows it too.
- `HASHTAGS` (60 chars) is one constant, never truncated.
- Language `de`.
- No licence line: authors grant the right to share on social media directly in the submit form, so
  the posts don't rely on CC BY-SA terms. The name is still given, and Mastodon/Bluesky link to the
  story page with the licence. _Assessment: defensible, not legally certain; low risk because the
  authors gave explicit consent._

The only per-platform differences are how the link gets in, because the platforms work differently:

| Platform  | Text                   | Added by the adapter                                                       |
| --------- | ---------------------- | -------------------------------------------------------------------------- |
| Mastodon  | shared text            | `{url}` line between preview and hashtags (URLs are clickable, count 23)   |
| Bluesky   | shared text            | nothing in the text; link card with title, preview and OG image (thumb)    |
| Instagram | shared text as caption | `Die ganze Geschichte: Link in der Bio` line before the hashtags; IG image |

**Length check** (title ≤ 200, author ≤ 100, preview ≤ 201, hashtags 60):

- Instagram (2,200): always fits.
- Mastodon (500, URL = 23): typical story ~330, fits. Only an extreme title + name combination
  (worst case ~620) needs the fallback.
- Bluesky (300 graphemes): separators + author line + preview + hashtags ≈ 300 **before** the title,
  so the full shared text does not fit for typical stories. Decision: fallback rule below, Bluesky only.

Fallback rule, applied only where a limit requires it: shorten the preview at a word boundary
(`…`), then the title. Author line and hashtags are never cut.

### Mastodon (plain `fetch`)

- `POST https://cultur.social/api/v1/statuses`, `Authorization: Bearer`, `Idempotency-Key: {site}:{post_id}`.
- Body `{ status, visibility: MASTODON_VISIBILITY, language: 'de' }`. `MASTODON_VISIBILITY` defaults to
  `public`; `direct` is used for testing (only visible to the account itself).
- Text: shared text + URL line (limit read from `GET /api/v2/instance`, cached; currently 500,
  URLs count 23). Fallback rule from §6 if a story ever exceeds it.
- No media upload: Mastodon builds the card from the page's OG tags (already correct).
- Errors: 401/403/422 → `PermanentError`; 429/5xx/network → retry.
- `externalId = id`, `externalUrl = url`.
- Token scope: `write:statuses` (+ `read:accounts` for the preflight `verify_credentials`).
- Account setting (manual, before go-live): Preferences → Profile → "This is a bot account" (currently off).

### Bluesky (`@atproto/api`, in `dependencies` – the runtime image only has those)

- `BLUESKY_SERVICE=https://bsky.social`, `BLUESKY_IDENTIFIER=heyheyheytaxi.de`, `BLUESKY_APP_PASSWORD`.
- Text: shared text, ≤ 300 graphemes (`Intl.Segmenter` in `text.ts`), fallback rule from §6. The URL
  is **not** in the text; the link card carries it. `RichText.detectFacets()` turns the hashtags into
  real tags.
- Link card: `app.bsky.embed.external` with `uri = url`, `title`, `description = preview` (full,
  untruncated – so the complete preview is always visible on Bluesky, even when the text is shortened),
  `thumb` = blob from `renderOgImage(title, preview, storyImageCta)` → `arrayBuffer()` → `uploadBlob`
  (`image/png`). If the thumb fails, post the card without thumb; never fail the delivery for it.
- Auth error → drop the cached agent, log in once more in the same run, then treat as retryable.
  Invalid app password → `PermanentError`.
- `externalId = uri` (`at://…`), `externalUrl = https://bsky.app/profile/heyheyheytaxi.de/post/{rkey}`.
- The handle depends on the DNS TXT record `_atproto.heyheyheytaxi.de` – keep it when changing DNS.

### Instagram (plain `fetch`, Graph API via Facebook Login)

- `INSTAGRAM_GRAPH_URL=https://graph.facebook.com/v{N}` (use the version from your working curl call),
  `INSTAGRAM_USER_ID`, `INSTAGRAM_ACCESS_TOKEN` (`EAA…`).
- **Token lifetime check (once, before go-live):** paste the token into Meta's Access Token Debugger.
  It must say _Expires: Never_ (page token derived from a long-lived user token). A short-lived user
  token expires in hours, a long-lived user token in 60 days – both would break silently. If it isn't
  "Never", generate a page token from a long-lived user token first.
- Image: `{PUBLIC_SITE_URL}/ig/lesen/{slug}.jpg` (exists, 4:5, JPEG, public). Meta fetches it, so it
  must be reachable from the internet → only works with a real domain (dev or prod), not localhost.
- Flow inside `publish()`:
  1. `POST /{IG_USER_ID}/media` `{ image_url, caption }` → container id
  2. poll `GET /{container}?fields=status_code` until `FINISHED` (max ~30 s, every 2 s); `ERROR` → `PermanentError`
  3. `POST /{IG_USER_ID}/media_publish` `{ creation_id }` → media id
  4. `GET /{media}?fields=permalink` → `externalUrl`
- Caption: shared text with the line `Die ganze Geschichte: Link in der Bio` before the hashtags
  (≤ 2,200 chars, links aren't clickable in captions).
- Publishing limit: checked via `GET /{IG_USER_ID}/content_publishing_limit` in the preflight; with
  1 post per run it can't be hit.
- Errors: OAuth error code 190 (token invalid/expired) → `PermanentError` + alert; codes 4/17/32/613
  (rate limits) → retry.

---

## 7. Configuration

Add to `src/env.ts` (all `schema: optional`, private) and `compose.yaml` comments. The names are
already in `.env` and `.env.example`:

```
# Social posting – off | dry | live (default off). Only prod runs live.
SOCIAL_MODE=off
SOCIAL_PLATFORMS=mastodon,bluesky,instagram
SOCIAL_CRON_SECRET=<openssl rand -hex 32>
SOCIAL_DELAY_MINUTES=30
SOCIAL_MAX_PER_RUN=1
SOCIAL_MAX_ATTEMPTS=5

# Service-role key, only used by the social module (table has RLS without policies)
SUPABASE_SERVICE_ROLE_KEY=

MASTODON_URL=https://cultur.social
MASTODON_TOKEN=
MASTODON_VISIBILITY=public

BLUESKY_SERVICE=https://bsky.social
BLUESKY_IDENTIFIER=heyheyheytaxi.de
BLUESKY_APP_PASSWORD=

INSTAGRAM_GRAPH_URL=https://graph.facebook.com/v{N}
INSTAGRAM_USER_ID=
INSTAGRAM_ACCESS_TOKEN=
```

`config.ts` rules: a platform is enabled only if listed in `SOCIAL_PLATFORMS` **and** all its
credentials are set; otherwise log `[social] mastodon listed but MASTODON_TOKEN missing` once.
Missing `SUPABASE_SERVICE_ROLE_KEY` or `SOCIAL_CRON_SECRET` → endpoint returns 503 (not configured).

`client.ts` uses `PUBLIC_SUPABASE_URL` + the service key. It is also the first half of the Supabase
lockdown (project-status §6 step 1); the lockdown can later switch the whole app to this client.

---

## 8. Endpoint

`src/routes/api/cron/social/+server.ts`, `GET` only:

- `Authorization: Bearer {SOCIAL_CRON_SECRET}`, constant-time compare, `401` without details.
- `?dry=1` forces dry mode regardless of `SOCIAL_MODE`.
- `SOCIAL_MODE=off` → `200 { mode: 'off' }`, nothing else (so the scheduled task doesn't error).
- **Dry mode** writes nothing and posts nothing, but runs every read-only step and returns the result:
  - which stories would be seeded / queued / sent now, per platform
  - the exact formatted text per platform (with length / grapheme count)
  - preflight per platform: Mastodon `verify_credentials` + instance char limit; Bluesky login +
    handle; Instagram `GET /{IG_USER_ID}?fields=username` + `content_publishing_limit` + `HEAD` on the image URL
  - `?dry=1&igContainer=1` additionally creates (but never publishes) an Instagram media container,
    which proves token, image URL and caption end to end. Unpublished containers expire after 24 h.
- Response: `{ mode, site, seeded, queued, sent, retried, failed, skipped, preview? }`.

Coolify Scheduled Task (prod app only):

- Command: `wget -qO- --header="Authorization: Bearer $SOCIAL_CRON_SECRET" http://127.0.0.1:3000/api/cron/social`
- Frequency: `*/15 * * * *`
- Verify once by hand that `$SOCIAL_CRON_SECRET` is expanded inside the container (run the task
  manually; a `401` in the task log means it wasn't).

---

## 9. Text changes on the site

- `/datenschutz` §3: one paragraph: approved stories (title, preview, name) may be posted on our
  accounts on Mastodon (cultur.social), Bluesky and Instagram, with links to their privacy policies.
  Since retraction isn't automated: if you delete your story or ask us to, we delete those posts by
  hand on request (the table keeps the links in `external_url`).
- Optional, post-launch: link the three accounts on `/rss` or in the footer.
- No change to the submit form: the social media consent is already there.

---

## 10. Implementation steps (one PR on `feat/social-posting` → `develop`)

1. **Tooling:** `npm i -D vitest`, script `"test": "vitest run"`. `npm i @atproto/api`.
2. **Schema:** SQL file + Drizzle types. Sebastian runs the SQL once on the shared Supabase DB.
3. **Shared preview:** extract `storyPreview()`, switch `og.ts` and the RSS feed to it (RSS description gets shorter: 280 → 200).
4. **Core:** `types`, `config`, `client`, `store`, `source`, `text`, `backoff`, `alert`, `dispatcher`.
5. **Endpoint** with dry mode and preflight.
6. **Adapters:** Mastodon → Bluesky → Instagram (one commit each).
7. **Env docs:** `src/env.ts`, `compose.yaml` (`.env.example` already done).
8. **Datenschutz** paragraph.
9. `npm run check && npm run lint && npm test`, update `plans/project-status.md`.

### Unit tests (Vitest, pure functions only)

- `truncateGraphemes`: emoji/umlauts, never cuts inside a grapheme, adds `…`.
- `socialText`: preview identical to `storyPreview()` output; author line and all four hashtags
  always present; empty author → "anonym".
- Per-platform text: within limits (500 / 300 graphemes / 2,200) for a 200-char title, 100-char name
  and a long story; untouched when it fits; fallback cuts preview first, then title; URL present on
  Mastodon (counted as 23).
- `backoffMs` / `failureOutcome`: growth, 6 h cap, permanent vs. temporary, max attempts,
  `Retry-After`, secrets scrubbed from `last_error`.
- `httpError` / `parseRetryAfter`: 408/429/5xx temporary, other 4xx permanent.
- Not unit-tested (needs the DB or the platforms; covered by dry mode and §11): the dispatcher's
  claim / re-check / requeue flow, the adapters' API calls.

No DB integration tests: the shared Supabase DB plus dry mode covers that (§11).

---

## 11. Testing safely

The dangers are posting the backlog, duplicates, or dev URLs on the real accounts. Safeguards:
`SOCIAL_MODE=off` default, dry mode, per-platform seeding, the delay, the `site` column, the DB claim,
and Mastodon `direct` visibility. Bluesky and Instagram have no private posts, so their live tests
are deliberate, single posts on the real accounts that get deleted by hand right after.

**Local (`npm run dev`, real credentials in `.env`, shared Supabase DB):**

1. `SOCIAL_MODE=dry` → `curl -H "Authorization: Bearer …" localhost:5173/api/cron/social` →
   check texts, counts and preflight for all three platforms. Nothing is written.
2. Check `401` without / with a wrong secret, `200 {mode:'off'}` with `SOCIAL_MODE=off`.
3. The Instagram image check needs a public URL: run it with `PUBLIC_SITE_URL=https://dev.heyheyheytaxi.de`
   (only for the dry run; the image route there serves the same approved stories).

**Dev deployment (dev.heyheyheytaxi.de, rows with `site = dev.heyheyheytaxi.de`):**

4. Set the env in Coolify app `s4g0kg8w48wo0g804gowoc80` with `SOCIAL_MODE=dry`, redeploy, call the
   endpoint via `wget` from the container terminal (same command as the task). Compare with step 1.
   Also run `?dry=1&igContainer=1` once → container id returned, nothing published.
5. **Mastodon:** `SOCIAL_MODE=live`, `SOCIAL_PLATFORMS=mastodon`, `MASTODON_VISIBILITY=direct`,
   `SOCIAL_DELAY_MINUTES=0`. First call → all existing stories `skipped` (check the table), nothing posted.
6. Approve a test story in the Supabase dashboard → call → exactly one **direct** (private) toot.
   Call 3× more → no duplicate. Edit + re-approve the story → no second post.
7. Failure path: `MASTODON_TOKEN=invalid` → approve another test story → `failed` immediately (401),
   one email arrives. Reset the row to `pending` in the table editor, fix the token → posts. Then
   `MASTODON_URL=https://localhost:1` → retries with backoff (shorten by editing `next_attempt_at`),
   `failed` after 5 attempts.
8. **Bluesky** (real account): `SOCIAL_PLATFORMS=mastodon,bluesky`. The first call seeds Bluesky
   (test story from step 6 → `skipped`, so it isn't posted). Approve one new test story → call →
   one Bluesky post. Check the link card + thumb and the four clickable hashtags, then delete the post
   in the app. Logs should show `login` once, not on every call.
9. **Instagram** (real account): step 4 already proved the container step. If you want a full
   publish test, do it the same way as step 8 (`instagram` added → seed → one new test story → one
   post → delete in the app). Otherwise the first real post on prod is the first publish (your curl
   test already proved `media_publish` with this token).
10. Clean up: `SOCIAL_MODE=off` on dev, permanently. Dev never runs live against the real accounts
    again. Delete the test stories and their rows:
    `delete from social_deliveries where site = 'dev.heyheyheytaxi.de';`

Test stories on dev link to `dev.heyheyheytaxi.de` – one more reason to delete those posts right away.

---

## 12. Rollout (prod, after the site launch)

Prerequisites: develop merged to main, prod app `d8koo8k8s84840ssk0s0o8gw` has its full env
(project-status §2 step 6), the SQL migration ran (shared DB, already done during testing), Instagram
token shows _Expires: Never_.

1. Account prep: Mastodon bot flag on; bios with the site link (Instagram "Link in Bio"); avatars.
2. Add the social env to the prod app with `SOCIAL_MODE=dry`, `MASTODON_VISIBILITY=public`,
   `SOCIAL_DELAY_MINUTES=30`. Redeploy.
3. Run the endpoint manually (container terminal), review the preview once more.
4. Create the Scheduled Task (§8) – still harmless in dry mode. Watch 1–2 runs in the task log.
5. **Day 1:** `SOCIAL_MODE=live`, `SOCIAL_PLATFORMS=mastodon`. First run seeds; check the table
   (all `skipped` for `site = heyheyheytaxi.de`, nothing posted). Approve the next real story →
   appears ≥ 30 min later.
6. **Day 2+:** add `bluesky` (seeds itself on its first run).
7. **Day 3+:** add `instagram`. Check the first post's image and caption in the app.
8. Optional backlog: to share selected older stories, set their rows from `skipped` to `pending` in
   the table editor; with `MAX_PER_RUN=1` they go out one per platform every 15 min.

**Monitoring:** failure emails; Coolify task log (JSON summary per run); Supabase table editor
(`social_deliveries` filtered by `status in ('failed','sending')`).

> **After the Postgres migration** (`plans/supabase-to-postgres_v1.md`): the Supabase table editor is
> gone. Monitoring and manual status changes happen in `/admin/social` (tabs Offen / Verlauf).

**Kill switches, fastest first:**

1. Disable the Scheduled Task in Coolify (instant, no deploy).
2. Remove a platform from `SOCIAL_PLATFORMS` or set `SOCIAL_MODE=off` (needs restart).
3. Code rollback: the feature is additive (new route, new module, new table), reverting the merge is
   enough. `drop table social_deliveries;` only if abandoned completely.

**Disaster cases:**

- Table emptied/lost → next run seeds every platform as `skipped` → nothing is reposted (safe failure).
- Run crashes mid-post → row stuck in `sending` → `failed` + email after 15 min → check the account by hand.

---

## 13. Future (not part of this work)

- **Retraction:** when a story is deleted, delete its Mastodon (`DELETE /api/v1/statuses/{id}`) and
  Bluesky (`agent.deletePost(uri)`) posts automatically; email for Instagram. The schema already keeps
  `external_id` and has no FK, so this only needs a dispatcher step and a `retracted` status.
- Link the social accounts on the site.
- Switch the whole app to the service-role client (Supabase lockdown, project-status §6).

## 14. Still open

1. Graph API version for `INSTAGRAM_GRAPH_URL` – take it from your working curl call.
2. Instagram token: confirm _Expires: Never_ in the Access Token Debugger.
3. Instagram full publish test on dev (§11 step 9) – yes or no?
