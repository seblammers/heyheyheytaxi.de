#!/usr/bin/env bash
# Phase 0 of plans/supabase-to-postgres_v1.md (§6.1): safety dumps and a read-only
# inspection of the self-hosted Supabase DB, before any migration code is written.
#
# Run on the Coolify server, as a user that may run `docker`:
#   bash inspect-supabase.sh [db-container]
#
# Writes everything into a new folder ./hhht-supabase-<timestamp>/:
#   report.txt                     → send back (counts and schema only, no personal data)
#   supabase-public-schema_v1.sql  → send back (schema only, no data)
#   supabase-full.dump             → copy to a safe place, NOT into a chat (personal data)
#   supabase-public.dump           → same; the 3 app tables with data, used if the full dump fails
#   SHA256SUMS
#
# Read-only: every psql session runs with default_transaction_read_only=on, and
# pg_dump only reads. Nothing on the server is changed except the new output folder.
#
# Env overrides: PGUSER_SRC (default postgres), OUT (output folder).

set -euo pipefail
umask 077 # dumps contain emails and token hashes: owner-only files

SERVICE_UUID=towcc084swkwok4kcowogocg
DB_CONTAINER=${1:-supabase-db-$SERVICE_UUID}
EDGE_CONTAINER=supabase-edge-functions-$SERVICE_UUID
PGUSER_SRC=${PGUSER_SRC:-postgres}
OUT=${OUT:-./hhht-supabase-$(date +%Y-%m-%d_%H%M)}

log() { printf '\n==> %s\n' "$*" >&2; }
warn() { printf 'WARNING: %s\n' "$*" >&2; }
die() {
	printf 'ERROR: %s\n' "$*" >&2
	exit 1
}

# No -t: a TTY would corrupt the binary dump output
src_psql() {
	docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on' "$DB_CONTAINER" \
		psql -X -q -P pager=off -U "$PGUSER_SRC" -d postgres "$@"
}
src_pg_dump() {
	docker exec "$DB_CONTAINER" pg_dump -U "$PGUSER_SRC" -d postgres "$@"
}
# Counts the entries in a custom-format dump; fails if the file is broken
dump_entries() {
	docker exec -i "$DB_CONTAINER" pg_restore --list <"$1" | grep -cv '^;'
}

# --- Preflight ---

command -v docker >/dev/null || die 'docker not found'
[[ $(docker inspect -f '{{.State.Running}}' "$DB_CONTAINER" 2>/dev/null) == true ]] ||
	die "container $DB_CONTAINER is not running. Find it with: docker ps --format '{{.Names}}' | grep supabase-db"
src_psql -c 'select 1' >/dev/null ||
	die "cannot connect as $PGUSER_SRC. Retry with PGUSER_SRC=supabase_admin, or send me this error"
mkdir "$OUT" || die "$OUT already exists"

# --- 1. Safety dumps (there is no backup yet, plan D11) ---

log "Full dump of the Supabase DB (all schemas)"
if src_pg_dump -Fc >"$OUT/supabase-full.dump"; then
	echo "OK: $(dump_entries "$OUT/supabase-full.dump") entries" >&2
else
	warn 'full dump failed (probably permissions on Supabase-internal schemas).'
	warn 'The public dump below still holds all app data. Send me the error above.'
	rm -f "$OUT/supabase-full.dump"
fi

log "Dump of schema public (app tables with data)"
src_pg_dump -Fc -n public >"$OUT/supabase-public.dump" || die 'public dump failed'
echo "OK: $(dump_entries "$OUT/supabase-public.dump") entries" >&2

log "Schema-only dump of public"
src_pg_dump --schema-only -n public >"$OUT/supabase-public-schema_v1.sql" ||
	die 'schema dump failed'

# --- 2. Report: structure and counts only, never row contents ---

log "Inspection report"
{
	echo "Supabase inspection, $(date -u +%Y-%m-%dT%H:%M:%SZ), container $DB_CONTAINER, user $PGUSER_SRC"
	# Errors go into the report too (2>&1): a missing column is a finding, not a crash
	src_psql 2>&1 <<'SQL'
\pset footer off
\echo '\n== server'
select version();
show timezone;
select pg_size_pretty(pg_database_size(current_database())) as db_size;
select datname from pg_database where not datistemplate order by 1;

\echo '\n== non-system schemas'
select nspname from pg_namespace
where nspname !~ '^pg_' and nspname <> 'information_schema' order by 1;

\echo '\n== extensions'
select e.extname, e.extversion, n.nspname as schema
from pg_extension e join pg_namespace n on n.oid = e.extnamespace order by 1;

\echo '\n== public: relations (expect 3 tables: announcements, posts, social_deliveries)'
select c.relname,
       case c.relkind when 'r' then 'table' when 'p' then 'partitioned' when 'v' then 'view'
                      when 'm' then 'matview' when 'S' then 'sequence' when 'f' then 'foreign' end as kind,
       c.relrowsecurity as rls, c.relforcerowsecurity as force_rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f') order by 2, 1;

\echo '\n== public: exact row counts'
select format('select %L as table_name, count(*) as row_count from public.%I', tablename, tablename)
from pg_tables where schemaname = 'public' order by tablename \gexec

\echo '\n== public: columns'
select table_name, column_name, data_type, udt_name, is_nullable, column_default
from information_schema.columns where table_schema = 'public' order by table_name, ordinal_position;

\echo '\n== public: enums'
select t.typname, string_agg(e.enumlabel, ', ' order by e.enumsortorder) as labels
from pg_type t join pg_enum e on e.enumtypid = t.oid
where t.typnamespace = 'public'::regnamespace group by 1 order by 1;

\echo '\n== public: constraints'
select conrelid::regclass as table_name, conname, contype, pg_get_constraintdef(oid) as definition
from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2;

\echo '\n== public: indexes'
select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' order by 1, 2;

\echo '\n== public: RLS policies (expected: maybe some on posts, none elsewhere)'
select tablename, policyname, roles, cmd, qual, with_check from pg_policies where schemaname = 'public';

\echo '\n== public: triggers (expect none)'
select t.tgrelid::regclass as table_name, t.tgname, pg_get_triggerdef(t.oid) as definition
from pg_trigger t join pg_class c on c.oid = t.tgrelid
where c.relnamespace = 'public'::regnamespace and not t.tgisinternal order by 1, 2;

\echo '\n== public: functions (expect none)'
select p.proname, pg_get_function_identity_arguments(p.oid) as args
from pg_proc p where p.pronamespace = 'public'::regnamespace order by 1;

\echo '\n== public: grants to Supabase API roles'
select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated', 'service_role')
group by 1, 2 order by 1, 2;

\echo '\n== data overview (counts only)'
select status, count(*) from public.posts group by 1 order by 1;
select count(*) filter (where author_email is not null and author_email <> '') as with_email,
       count(*) filter (where edit_token_hash is null) as without_token,
       min(created_at) as first_created, max(created_at) as last_created, max(updated_at) as last_updated
from public.posts;
select site, platform, source, status, count(*)
from public.social_deliveries group by 1, 2, 3, 4 order by 1, 2, 3, 4;
select count(*) as sending_now from public.social_deliveries where status = 'sending';
select status, count(*) from public.announcements group by 1 order by 1;

\echo '\n== Supabase features outside public (expect 0 rows each, or table missing)'
select format('select %L as object, count(*) as row_count from %s', name, name)
from unnest(array['auth.users', 'storage.buckets', 'storage.objects', 'supabase_functions.hooks',
                  'cron.job', 'vault.secrets']) as name
where to_regclass(name) is not null \gexec

\echo '\n== publications (Realtime)'
select pubname, schemaname, tablename from pg_publication_tables order by 1, 2, 3;
SQL

	echo
	echo "== edge functions folder ($EDGE_CONTAINER; Supabase ships 'main' and 'hello' by default)"
	docker exec "$EDGE_CONTAINER" ls -la /home/deno/functions 2>&1 ||
		echo "(container or folder not found)"
} >"$OUT/report.txt"

# --- 3. Checksums and next steps ---

(cd "$OUT" && sha256sum -- * >SHA256SUMS)

cat >&2 <<EOF

Done: $OUT
$(ls -lh "$OUT" | tail -n +2)

Next steps:
1. Send back: report.txt and supabase-public-schema_v1.sql (no personal data).
2. Copy the dumps off the server, then check the checksums there:
     scp -r <server>:$(cd "$OUT" && pwd) .   &&   sha256sum -c SHA256SUMS
   Keep them in an encrypted place. Do not share the dumps in a chat.
3. Then delete the folder on the server: rm -r $OUT
EOF
