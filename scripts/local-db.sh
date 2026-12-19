#!/usr/bin/env bash
# Sourced by test-db.sh and gen-types.sh: starts a throwaway Postgres (PostGIS + pgTAP),
# applies the Supabase shim, all migrations and the test fixtures. Stops it on exit.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
WORK="$(mktemp -d)"
PORT="${PGTEST_PORT:-54329}"
export PGHOST="$WORK" PGPORT="$PORT" PGDATABASE=postgres PGUSER=postgres

cleanup() { "${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

RUN_AS=()
if [ "$(id -u)" = "0" ]; then chown -R postgres "$WORK"; RUN_AS=(runuser -u postgres --); fi

"${RUN_AS[@]}" "$PG_BIN/initdb" -D "$WORK/data" -A trust -U postgres >/dev/null
"${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=localhost" \
  -l "$WORK/log" -w start >/dev/null

psql -q -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/_shim/supabase_shim.sql" >/dev/null
for f in "$ROOT"/supabase/migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>"$WORK/migrate.err" \
    || { echo "migration failed: $f"; cat "$WORK/migrate.err"; exit 1; }
done
psql -q -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/_shim/fixtures.sql" >/dev/null
