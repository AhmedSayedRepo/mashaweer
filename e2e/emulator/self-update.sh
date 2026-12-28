#!/usr/bin/env bash
# The installed shop app (build 1) finds a newer release, downloads it, and replaces itself when it is left,
# with nobody pressing anything. Called by test.sh, with the app installed and signed in.
set -euo pipefail
cd "$(dirname "$0")/.."
id=com.mashaweer.shop
build() { adb shell dumpsys package "$id" | grep -m1 -oE 'versionCode=[0-9]+' | cut -d= -f2; }
screen() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml; }
[ "$(build)" = 1 ] || { echo "expected build 1, found $(build)"; exit 1; }

python3 -m http.server 8123 --directory .work/apk >.work/android/http.log 2>&1 &
server=$!
trap 'kill $server 2>/dev/null || true' EXIT
# Real releases are on https only; this local one is not.
docker exec -i "$(docker ps -qf name=supabase_db)" psql -U postgres -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
alter table public.app_releases drop constraint app_releases_url_check;
insert into public.app_releases (app, version, build, url) values ('shop', '1.1.2', 2, 'http://10.0.2.2:8123/shop-next.apk');
SQL

# What the person turns on once, in "install unknown apps".
adb shell appops set "$id" REQUEST_INSTALL_PACKAGES allow
adb shell am force-stop "$id"
adb shell monkey -p "$id" -c android.intent.category.LAUNCHER 1 >/dev/null
for _ in $(seq 30); do
  if screen | grep -q '1\.1\.2'; then break; fi
  sleep 4
done
screen | grep -q '1\.1\.2' || { echo "the app never offered the new version"; exit 1; }
adb exec-out screencap -p >.work/android/update-offered.png
# Downloaded: the bar no longer says it is downloading.
for _ in $(seq 30); do
  if grep -q 'GET /shop-next.apk.* 200' .work/android/http.log; then break; fi
  sleep 2
done
grep -q 'GET /shop-next.apk.* 200' .work/android/http.log || { echo "the file was not downloaded"; exit 1; }
sleep 15
[ "$(build)" = 1 ] || { echo "it replaced itself while it was on screen"; exit 1; }

adb shell input keyevent KEYCODE_HOME
for _ in $(seq 30); do
  if [ "$(build)" = 2 ]; then break; fi
  sleep 2
done
[ "$(build)" = 2 ] || { echo "it did not update itself after it was left"; exit 1; }
echo "ok - the shop app updated itself"
adb shell monkey -p "$id" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 10
adb shell dumpsys activity activities | grep -q "ResumedActivity.*$id" || { echo "the updated app did not open"; exit 1; }
if adb logcat -d -b crash | grep -q "$id"; then echo "it crashed"; adb logcat -d -b crash; exit 1; fi
adb exec-out screencap -p >.work/android/update-after.png
