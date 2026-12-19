#!/usr/bin/env bash
# Runs the database tests against a throwaway local Postgres with PostGIS + pgTAP.
# Needs: postgres 15/16 server binaries, postgis, pgtap, pg_prove.
#   scripts/test-db.sh                      # all tests
#   scripts/test-db.sh supabase/tests/030*  # some tests
set -euo pipefail
source "$(dirname "$0")/local-db.sh"

if [ "$#" -gt 0 ]; then
  pg_prove "$@"
else
  pg_prove "$ROOT"/supabase/tests/*.test.sql
  for t in "$ROOT"/supabase/tests/concurrency/*.sh; do bash "$t"; done
fi
