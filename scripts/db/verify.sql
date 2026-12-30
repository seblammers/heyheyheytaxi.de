-- Fingerprint of the app data, run on the Supabase source and on the new target by
-- copy-supabase-data.sh. Both outputs must be identical (plans/supabase-to-postgres_v1.md §6.3).
--
-- Timestamps are compared as epoch seconds: on the source posts.created_at/updated_at are
-- `timestamp` (UTC wall time), on the target `timestamptz`. Equal epochs prove the UTC
-- conversion. Text columns go in as md5, so the output holds no personal data.
\pset footer off
\pset tuples_only on
\pset format unaligned

select 'posts', status::text, count(*) from public.posts group by status order by status;
select 'posts', 'fingerprint', md5(coalesce(string_agg(concat_ws('|',
    id, md5(slug), status, md5(title), md5(content), md5(coalesce(author_name, '')),
    md5(coalesce(author_email, '')), md5(coalesce(edit_token_hash, '')), like_count,
    extract(epoch from created_at), coalesce(extract(epoch from updated_at)::text, '')
  ), ',' order by id), ''))
from public.posts;

select 'social_deliveries', site || ' ' || platform || ' ' || source || ' ' || status, count(*)
from public.social_deliveries group by 2 order by 2;
select 'social_deliveries', 'fingerprint', md5(coalesce(string_agg(concat_ws('|',
    site, post_id, platform, source, status, md5(slug), coalesce(external_id, ''),
    coalesce(external_url, ''), attempts, md5(coalesce(last_error, '')),
    extract(epoch from next_attempt_at), coalesce(extract(epoch from claimed_at)::text, ''),
    coalesce(extract(epoch from sent_at)::text, ''), extract(epoch from created_at)
  ), ',' order by site, post_id, platform), ''))
from public.social_deliveries;

select 'announcements', status, count(*) from public.announcements group by status order by status;
select 'announcements', 'fingerprint', md5(coalesce(string_agg(concat_ws('|',
    id, md5(title), md5(body), md5(coalesce(link_url, '')), status,
    coalesce(extract(epoch from ready_at)::text, ''), extract(epoch from created_at),
    coalesce(extract(epoch from updated_at)::text, '')
  ), ',' order by id), ''))
from public.announcements;
