# Social Auto-Posting – Progress

Tracks the implementation of `plans/social-posting-implementation.md`. Newest entries at the top of the log.

## Status

| #   | Step (plan §10)                                       | Status  | Notes                               |
| --- | ----------------------------------------------------- | ------- | ----------------------------------- |
| 1   | Tooling: Vitest, `@atproto/api`                       | open    |                                     |
| 2   | Schema: SQL file + Drizzle types, SQL run on DB       | open    | SQL run needs Sebastian (shared DB) |
| 3   | Shared preview: `storyPreview()`, `og.ts` switched    | open    |                                     |
| 4   | Core modules                                          | open    |                                     |
| 5   | Endpoint `/api/cron/social` with dry mode + preflight | open    |                                     |
| 6   | Adapters: Mastodon, Bluesky, Instagram                | open    |                                     |
| 7   | Env docs: `src/env.ts`, `compose.yaml`                | partial | `.env` / `.env.example` names done  |
| 8   | Datenschutz paragraph                                 | open    |                                     |
| 9   | check / lint / test, project-status update            | open    |                                     |
| –   | Testing (plan §11)                                    | open    | needs credentials in `.env`         |
| –   | Rollout (plan §12)                                    | open    | after site launch                   |

## Blockers / waiting for

- SQL migration run by Sebastian (after step 2).
- Credentials in local `.env`: all social values still empty; `INSTAGRAM_GRAPH_URL` lacks the version.

## Log

### 2026-12-12

- Decisions: Bluesky fallback (a), og:description unchanged, RSS uses the shared preview,
  Sebastian runs the SQL, Vitest + `@atproto/api` OK, branch `feat/social-posting`.
- Plan adapted: one shared post text for all platforms, preview = same excerpt as OG/IG images
  (`storyPreview()`), same hashtags everywhere, no licence line. Bluesky length conflict documented (§14.1).
- Plan written, generic plan merged in, env var names added to `.env` / `.env.example` (`2db4279`).
