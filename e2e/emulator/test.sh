#!/usr/bin/env bash
# Runs the apps on the Android emulator that is already open. See .github/workflows/android-e2e.yml.
set -euo pipefail
cd "$(dirname "$0")/.."
out=.work/android
mkdir -p "$out"

# What a failure looked like, in the job's log too: the words on the screen, and what the app and Android said.
finish() {
  code=$?
  adb logcat -d >"$out/logcat.txt" 2>/dev/null || true
  adb exec-out screencap -p >"$out/last.png" 2>/dev/null || true
  [ "$code" = 0 ] && return
  echo "--- on top"; adb shell dumpsys activity activities | grep -m3 ResumedActivity || true
  echo "--- on the screen"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/ui.xml 2>/dev/null | grep -oE '(text|resource-id|content-desc|package)="[^"]+"' | sort -u | head -60 || true
  echo "--- crashes"; adb logcat -d -b crash 2>/dev/null | tail -40 || true
  echo "--- the app"; grep -E 'ReactNative|mashaweer|expo|ANR in|SoLoader|FATAL' "$out/logcat.txt" | grep -v ' Maestro ' | tail -60 || true
}
trap finish EXIT

open() { adb shell dumpsys activity activities | grep -q "ResumedActivity.*$1"; }

# What the admin does before someone's first sign-in: only a number the app knows gets a code.
docker exec -i "$(docker ps -qf name=supabase_db)" psql -U postgres -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
insert into public.account_invites (role, phone, name, plate_number, zone_id, approved)
select v.role::public.user_role, v.phone, v.name, v.plate, z.id, false
  from (values ('shop', '201000000002', 'Test', ''), ('courier', '201000000011', 'Test courier', '123')) v(role, phone, name, plate)
  join public.zones z on z.name = 'حدائق الأهرام';
SQL

for app in shop courier; do
  id="com.mashaweer.$app"
  adb install -r ".work/apk/$app.apk"
  maestro test --debug-output "$out/$app" "emulator/$app.yaml"

  # The back button leaves only when pressed twice.
  open "$id" || { echo "$app is not open"; exit 1; }
  adb shell input keyevent KEYCODE_BACK; sleep 4
  open "$id" || { echo "$app closed on one back press"; exit 1; }
  adb shell "input keyevent KEYCODE_BACK; input keyevent KEYCODE_BACK"; sleep 3
  ! open "$id" || { echo "$app stayed open after two back presses"; exit 1; }

  # It opens again, still signed in, and never crashed.
  adb shell monkey -p "$id" -c android.intent.category.LAUNCHER 1 >/dev/null
  sleep 8
  open "$id" || { echo "$app did not open again"; exit 1; }
  if adb logcat -d -b crash | grep -q "$id"; then echo "$app crashed"; adb logcat -d -b crash; exit 1; fi
  if adb logcat -d | grep -q "ANR in $id"; then echo "$app stopped responding"; exit 1; fi
  # The languages, each with its reading direction. These builds don't restart themselves (updates are off),
  # so the flow closes the app and opens it again.
  maestro test --debug-output "$out/$app-language" -e APP="$id" emulator/language.yaml
  if adb logcat -d -b crash | grep -q "$id"; then echo "$app crashed"; adb logcat -d -b crash; exit 1; fi
  echo "ok - $app"
  [ "$app" != shop ] || bash emulator/self-update.sh
done
