#!/usr/bin/env bash
# Regenerates packages/shared/src/database.types.ts from the migrations.
set -euo pipefail
source "$(dirname "$0")/local-db.sh"
cd "$ROOT"
SUPABASE_TELEMETRY_DISABLED=1 PGSSLMODE=disable npx supabase gen types --lang typescript --schema public \
  --remote="postgresql://postgres@localhost:$PORT/postgres" > packages/shared/src/database.types.ts
npx prettier --write packages/shared/src/database.types.ts >/dev/null
echo "wrote packages/shared/src/database.types.ts"
