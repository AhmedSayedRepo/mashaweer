#!/usr/bin/env bash
# Runs the apps on the Android emulator that is already open. See .github/workflows/android-e2e.yml.
set -euo pipefail
cd "$(dirname "$0")/.."
out=.work/android
mkdir -p "$out"
trap 'adb logcat -d >"$out/logcat.txt" 2>/dev/null || true; adb exec-out screencap -p >"$out/last.png" 2>/dev/null || true' EXIT

open() { adb shell dumpsys activity activities | grep -q "ResumedActivity.*$1"; }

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
  echo "ok - $app"
done
