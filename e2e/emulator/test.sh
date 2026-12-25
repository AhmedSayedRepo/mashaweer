#!/usr/bin/env bash
set -uo pipefail
cd "$(dirname "$0")/.."
out=.work/android
mkdir -p "$out"
id=com.mashaweer.courier
DB=$(docker ps --format '{{.Names}}' | grep supabase_db | head -1)
sql() { docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qtA; }

adb install -r .work/apk/courier.apk >/dev/null
adb root; sleep 5
sleep 30
try() { maestro test --debug-output "$out/$1" emulator/alert-$1.yaml >/tmp/m.log 2>&1; }
if try signin || { grep -E "FAILED|Error|not found|visible" /tmp/m.log | head -12; try signin; }; then echo "RESULT signin ok"; else echo "RESULT signin FAIL"; grep -E "FAILED|Error|not found|visible" /tmp/m.log | head -12; fi
sql <<'SQL'
insert into public.couriers (id, plate_number, zone_id, status)
  select id, '123', (select id from public.zones order by name limit 1), 'approved' from public.profiles where phone like '%1000000011'
  on conflict (id) do update set status = 'approved';
update public.profiles set full_name = 'طيار تجربة', role = 'courier' where phone like '%1000000011';
insert into public.courier_day_passes (courier_id, pass_date, amount_egp) select id, public.cairo_today(), 50 from public.couriers;
SQL
for p in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION ACCESS_BACKGROUND_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $id android.permission.$p; done
adb emu geo fix 31.0860 29.9765 || true
maestro test --debug-output "$out/shift" emulator/alert-shift.yaml >/dev/null 2>&1 && echo "RESULT shift ok" || echo "RESULT shift FAIL"
sleep 15
record() {
  adb shell dumpsys notification --noredact | grep -A40 -E "NotificationRecord\(.*$id" | grep -E "NotificationRecord\(|contentView=com|android.colorized=|groupKey=" | sed -E 's/.*id=([0-9-]+).*(channel=[^ ]+).*(contentView=[^ ]+).*(flags=[^ ]+).*/id=\1 \2 \3 \4/; s/com.mashaweer.courier\/0x[0-9a-f]+/our-design/' | tr -s ' ' | head -16
}
dump() { # label
  adb shell rm -f /sdcard/s.xml; adb shell uiautomator dump /sdcard/s.xml >/dev/null 2>&1; adb pull /sdcard/s.xml "$out/$1.xml" >/dev/null 2>&1
  adb exec-out screencap -p >"$out/$1.png"
  echo "--- $1"; python3 emulator/ink.py "$out/$1.xml" "$out/$1.png"
}
push() { # title body status order
  n=$((${n:-0} + 1))
  adb shell "am broadcast -a com.google.android.c2dm.intent.RECEIVE -n $id/com.google.firebase.iid.FirebaseInstanceIdReceiver --es google.message_id m$n$RANDOM --es from 1234567890 --es gcm.n.e 1 --es gcm.n.title '$1' --es gcm.n.body '$2' --es gcm.n.android_channel_id orders --es body '{\"status\":\"$3\",\"order_id\":\"$4\"}'" >/dev/null
  sleep 6
}
look() { # language label
  adb shell input keyevent KEYCODE_HOME; sleep 3
  echo "RESULT $1 system language: $(adb shell getprop persist.sys.locale) $(adb shell settings get system system_locales)"
  echo "=== $1 records"; record
  adb shell cmd statusbar expand-notifications; sleep 4
  dump "$1-collapsed"
  # A pull down on the shift notification opens it.
  xy=$(adb shell cat /sdcard/s.xml | grep -oE 'resource-id="[^"]*notify_main"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | head -1 | grep -oE '[0-9]+\]\[[0-9]+,[0-9]+\]$' | grep -oE '[0-9]+' | tr '\n' ' ')
  if [ -n "$xy" ]; then read -r _ x y <<<"$xy"; adb shell input swipe $((x - 300)) $y $((x - 300)) $((y + 500)) 600; sleep 3; dump "$1-opened"; fi
  adb shell cmd statusbar collapse; sleep 2
  echo "--- $1 with an order push and a mixed Latin one"
  push 'أوردر جديد · 30 جنيه' 'من KFC الهرم 5' accepted x1
  push 'طيار قبل الأوردر' 'Ahmed محمود جاي يستلم.' picked_up x2
  adb shell cmd statusbar expand-notifications; sleep 4
  dump "$1-pushes"
  xy=$(adb shell cat /sdcard/s.xml | grep -oE 'text="[2-9]"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | grep -oE '[0-9]+' | tr '\n' ' ')
  if [ -n "$xy" ]; then read -r x1 y1 x2 y2 <<<"$xy"; adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2)); sleep 3; dump "$1-bundle"; fi
  adb shell cmd statusbar collapse; sleep 2
}
look english
adb shell "setprop persist.sys.locale ar-EG; settings put system system_locales ar-EG; stop; sleep 5; start"
sleep 40
for i in $(seq 1 30); do [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ] && break; sleep 5; done
sleep 20
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard
adb shell monkey -p $id -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 30
look arabic
echo "--- log"; adb logcat -d | grep -E "couldn't inflate|InflationException|FATAL EXCEPTION|location\.(started|failed|background_failed)" | cut -c1-220 | head -20
echo "--- crashes"; adb logcat -d -b crash | grep -B3 -A25 "$id" | head -40
echo "--- done"
true
