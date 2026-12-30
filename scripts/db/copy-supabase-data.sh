#!/usr/bin/env bash
# Copies the app data from the Supabase DB into a new Postgres and checks the result
# (plans/supabase-to-postgres_v1.md §6.3). Used for the dev fill, the prod rehearsal
# and the cutover.
#
# Run on the Coolify server, next to verify.sql, as a user that may run `docker`:
#   bash copy-supabase-data.sh <target-container> [target-user] [target-db]
#
# - Source (read-only): SRC, default the Supabase DB container.
# - Target: must already have the app's migrations (start the app against it once, or
#   `npm run db:migrate` over an SSH tunnel). Its 3 app tables are REPLACED: truncate and
#   load run in one transaction, so a failed load leaves the target as it was.
# - Copies only posts, social_deliveries, announcements. Never _secrets (plan §1.3, S1).
# - Asks you to type the target name first. CONFIRM=<target-container> skips the prompt.

set -euo pipefail

SRC=${SRC:-supabase-db-towcc084swkwok4kcowogocg}
SRC_USER=${SRC_USER:-postgres}
DST=${1:?usage: copy-supabase-data.sh <target-container> [target-user] [target-db]}
DST_USER=${2:-heyheyheytaxi}
DST_DB=${3:-heyheyheytaxi}
VERIFY_SQL=$(dirname "$0")/verify.sql
TABLES=(posts social_deliveries announcements)

die() {
	printf 'ERROR: %s\n' "$*" >&2
	exit 1
}
log() { printf '\n==> %s\n' "$*" >&2; }

# Source sessions are read-only; nothing in Supabase changes
src_psql() {
	docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on' "$SRC" \
		psql -X -q -v ON_ERROR_STOP=1 -U "$SRC_USER" -d postgres "$@"
}
# PGTZ=UTC: the source writes posts timestamps without zone (UTC wall time); the target
# columns are timestamptz, so the load must read them as UTC (plan D5)
dst_psql() {
	docker exec -i -e PGTZ=UTC "$DST" psql -X -q -v ON_ERROR_STOP=1 -U "$DST_USER" -d "$DST_DB" "$@"
}
running() { [[ $(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null) == true ]]; }

# --- Preflight ---

[[ -f $VERIFY_SQL ]] || die "verify.sql not found next to this script ($VERIFY_SQL)"
running "$SRC" || die "source container $SRC is not running"
running "$DST" || die "target container $DST is not running. Find it with: docker ps --format '{{.Names}}'"
[[ $SRC != "$DST" ]] || die 'source and target are the same container'

migrated=$(dst_psql -tA -c "select to_regclass('drizzle.__drizzle_migrations') is not null
	and to_regclass('public.posts') is not null")
[[ $migrated == t ]] || die 'target has no app migrations yet: start the app against it once first'

sending=$(src_psql -tA -c "select count(*) from public.social_deliveries where status = 'sending'")
if [[ $sending != 0 ]]; then
	printf 'WARNING: %s delivery row(s) are "sending" in the source. The first run on the new\n' "$sending" >&2
	printf 'DB marks them failed after 15 min with an alert; resolve them in the admin (plan §10).\n' >&2
fi

log "Target $DST ($DST_DB) now holds:"
dst_psql -c "select 'posts' as table_name, count(*) from posts
	union all select 'social_deliveries', count(*) from social_deliveries
	union all select 'announcements', count(*) from announcements"

if [[ ${CONFIRM:-} != "$DST" ]]; then
	read -r -p "Replace this data with the Supabase data? Type the target container name: " answer
	[[ $answer == "$DST" ]] || die 'not confirmed, nothing changed'
fi

# --- Copy ---

log "Copying ${TABLES[*]} (one transaction)"
dump_args=()
for table in "${TABLES[@]}"; do dump_args+=(-t "public.$table"); done
printf -v table_list '%s, ' "${TABLES[@]}"
{
	echo "truncate ${table_list%, };"
	docker exec "$SRC" pg_dump -U "$SRC_USER" -d postgres --data-only --no-owner --no-privileges \
		"${dump_args[@]}"
} | dst_psql -1

# --- Verify ---

log 'Verifying (counts per status and a fingerprint per table)'
src_out=$(src_psql <"$VERIFY_SQL")
dst_out=$(dst_psql <"$VERIFY_SQL")
printf '%s\n' "$dst_out"
if [[ $src_out == "$dst_out" ]]; then
	log 'OK: target matches the source'
else
	log 'MISMATCH between source (<) and target (>):'
	diff <(printf '%s\n' "$src_out") <(printf '%s\n' "$dst_out") || true
	exit 1
fi
