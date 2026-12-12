-- Migration: Add announcements for social posting (admin stage 3)
-- Run this in Supabase SQL Editor (shared by dev and prod, run once)
-- See plans/admin-plan.md §5

create table if not exists public.announcements (
  id          uuid        primary key default gen_random_uuid(),
  title       text        not null check (char_length(title) between 1 and 200),
  body        text        not null check (char_length(body) between 1 and 200),
  link_url    text,                               -- optional, default: homepage
  status      text        not null default 'draft' check (status in ('draft', 'ready')),
  ready_at    timestamptz,                        -- set on release; only the last 24 h get posted
  created_at  timestamptz not null default now(),
  updated_at  timestamptz,
  -- Hard limit so nothing is ever shortened: Bluesky allows 300 graphemes,
  -- minus hashtags (60) and separators (4). char_length counts code points,
  -- which is never less than graphemes, so this is a safe upper bound.
  constraint announcements_fit_bluesky check (char_length(title) + char_length(body) <= 236),
  constraint announcements_ready_at check ((status = 'ready') = (ready_at is not null))
);

-- Only the server (service-role key) may touch this; see add_social_deliveries.sql
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;

comment on table public.announcements is 'Announcements posted to social media via the admin';

-- Deliveries now belong to a story or an announcement. post_id holds the id of
-- either; uuids don't collide, so the primary key stays as it is.
alter table public.social_deliveries
  add column if not exists source text not null default 'story'
  check (source in ('story', 'announcement'));

comment on column public.social_deliveries.post_id is 'posts.id or announcements.id, see source';

-- Verify: both should fail or return [] when queried with the anon key
-- curl "$PUBLIC_SUPABASE_URL/rest/v1/announcements?select=*" -H "apikey: $PUBLIC_SUPABASE_ANON_KEY"
