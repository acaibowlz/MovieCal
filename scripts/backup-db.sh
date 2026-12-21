#!/usr/bin/env bash
# Copy the production database into the "backup" environment on Railway, replacing what is there.
# Production is only read. If anything fails, the previous backup stays as it was.
#
#   npm run db:backup
#
# Needs: the railway CLI (signed in, this folder linked to the project), jq, and pg_dump/psql
# at least as new as the server (Postgres 18).
set -euo pipefail

FROM_ENV=production
FROM_SERVICE=Postgres
TO_ENV=backup
TO_SERVICE=Postgres-p44i

die() {
	echo "✗ $*" >&2
	exit 1
}
for tool in railway jq pg_dump psql; do
	command -v "$tool" >/dev/null || die "$tool is not installed"
done

# connection settings of production; they go through the environment, never printed or on a command line
vars=$(railway variables --environment "$FROM_ENV" --service "$FROM_SERVICE" --json) ||
	die "Could not read the settings of $FROM_SERVICE in $FROM_ENV"
var() { jq -er ".$1" <<<"$vars" || die "$FROM_SERVICE in $FROM_ENV has no $1"; }
[[ $(var RAILWAY_ENVIRONMENT_NAME) == "$FROM_ENV" ]] || die "The source is not $FROM_ENV"
PGHOST=$(var RAILWAY_TCP_PROXY_DOMAIN)
PGPORT=$(var RAILWAY_TCP_PROXY_PORT)
PGUSER=$(var PGUSER)
PGPASSWORD=$(var PGPASSWORD)
PGDATABASE=$(var PGDATABASE)
source_db() {
	PGHOST=$PGHOST PGPORT=$PGPORT PGUSER=$PGUSER PGPASSWORD=$PGPASSWORD PGDATABASE=$PGDATABASE \
		PGSSLMODE=require PGCONNECT_TIMEOUT=15 PGOPTIONS='-c default_transaction_read_only=on' "$@"
}

# the target gets wiped, so be sure it is the backup
target=$(railway variables --environment "$TO_ENV" --service "$TO_SERVICE" --json |
	jq -er '.RAILWAY_ENVIRONMENT_NAME + " " + .RAILWAY_SERVICE_NAME') ||
	die "Could not find $TO_SERVICE in $TO_ENV"
[[ $target == "backup $TO_SERVICE" ]] || die "The target is not the backup database"
# runs the SQL on stdin; goes over SSH, since the backup has no public address
target_db() { railway connect "$TO_SERVICE" --environment "$TO_ENV" --ssh; }

dir=$(mktemp -d) # private to this user
trap 'rm -rf "$dir"' EXIT

echo "Reading $FROM_ENV…"
# sign-in sessions are left out: they are not worth keeping and could be used to log in
source_db pg_dump --no-owner --no-privileges --schema=public --schema=drizzle \
	--exclude-table-data=public.sessions --file="$dir/dump.sql"

echo "Writing to $TO_ENV…"
{
	echo '\set ON_ERROR_STOP on'
	echo '\set QUIET on'
	echo 'BEGIN;'
	echo 'SET client_min_messages = warning;'
	echo 'DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA IF EXISTS public CASCADE;'
	cat "$dir/dump.sql"
	echo 'COMMIT;'
	echo '\echo restore-complete'
} >"$dir/restore.sql"
# the railway CLI hides psql's exit code, so look for the line printed after COMMIT
target_db <"$dir/restore.sql" >"$dir/log" 2>&1 || true
grep -q '^restore-complete' "$dir/log" || {
	tail -n 15 "$dir/log" >&2
	die "Restoring failed; the previous backup is unchanged"
}

COUNTS="select format('= %s %s', rpad(t, 14), n) from (
	select 1 o, 'users' t, count(*) n from public.users union all
	select 2, 'titles', count(*) from public.titles union all
	select 3, 'entries', count(*) from public.entries union all
	select 4, 'entry_viewers', count(*) from public.entry_viewers union all
	select 5, 'rankings', count(*) from public.rankings union all
	select 6, 'migrations', count(*) from drizzle.__drizzle_migrations) c order by o;"
before=$(source_db psql --no-psqlrc -At -c "$COUNTS")
after=$(printf '\\pset format unaligned\n\\pset tuples_only on\n%s\n' "$COUNTS" | target_db 2>&1 | grep '^= ') ||
	die "Could not check the backup"
echo "$after"
[[ $before == "$after" ]] || die "Row counts differ from $FROM_ENV (was something logged just now? run it again):
$before"
echo "✓ Backup finished $(date '+%Y-%m-%d %H:%M')"
