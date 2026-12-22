#!/usr/bin/env bash
# Both apps on an Android emulator against a real Supabase: starts it, then runs what it is given.
#   bash e2e/emulator/run.sh build   # only the APKs
#   bash e2e/emulator/run.sh test    # with an emulator open
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(cd .. && pwd)"
export SUPABASE_TELEMETRY_DISABLED=1
. ./supabase.sh
bash "emulator/$1.sh"
