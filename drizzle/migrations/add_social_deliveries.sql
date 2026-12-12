-- Migration: Add social_deliveries table for social auto-posting
-- Run this in Supabase SQL Editor (shared by dev and prod, run once)
-- See plans/social-posting-implementation.md §4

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
-- (see plans/project-status.md §6), and this table controls what gets posted.
alter table public.social_deliveries enable row level security;
revoke all on public.social_deliveries from anon, authenticated;

comment on table public.social_deliveries is 'One row per story and platform: social auto-posting state';

-- Verify: this should fail or return [] when queried with the anon key
-- curl "$PUBLIC_SUPABASE_URL/rest/v1/social_deliveries?select=*" -H "apikey: $PUBLIC_SUPABASE_ANON_KEY"
