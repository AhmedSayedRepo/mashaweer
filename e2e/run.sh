#!/usr/bin/env bash
# End-to-end tests: a real Supabase in Docker with our migrations, the dashboard, the tracking page,
# and the browser builds of the shop, courier and admin apps. Nothing here touches staging.
#   pnpm --filter e2e e2e                 # everything
#   SKIP_BUILD=1 pnpm --filter e2e e2e    # reuse the last builds
# Arguments go to Playwright.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
export SUPABASE_TELEMETRY_DISABLED=1 EXPO_NO_TELEMETRY=1 NEXT_TELEMETRY_DISABLED=1
. ./supabase.sh

if [ -z "${SKIP_BUILD:-}" ]; then
  export EXPO_PUBLIC_SUPABASE_URL="$API_URL" EXPO_PUBLIC_SUPABASE_ANON_KEY="$PUBLISHABLE_KEY" EXPO_OFFLINE=1
  export NEXT_PUBLIC_SUPABASE_URL="$API_URL" NEXT_PUBLIC_SUPABASE_ANON_KEY="$PUBLISHABLE_KEY"
  # The pages in the repo must be the ones their sources build.
  (cd "$ROOT" && node apps/landing/build.mjs >/dev/null && git diff --exit-code --stat -- apps/landing/public) || { echo "run: node apps/landing/build.mjs, then commit apps/landing/public"; exit 1; }
  pids=()
  for app in shop courier admin-mobile; do
    (cd "$ROOT/apps/$app" && npx expo export --platform web --output-dir "$ROOT/e2e/.work/$app" >"$ROOT/e2e/.work/$app.log" 2>&1 || { tail -30 "$ROOT/e2e/.work/$app.log"; exit 1; }) & pids+=($!)
  done
  (cd "$ROOT/apps/admin" && npx next build >"$ROOT/e2e/.work/admin.log" 2>&1 || { tail -30 "$ROOT/e2e/.work/admin.log"; exit 1; }) & pids+=($!)
  for p in "${pids[@]}"; do wait "$p"; done
fi
npx playwright test --trace "${TRACE:-off}" "$@"
