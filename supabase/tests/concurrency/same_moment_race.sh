#!/usr/bin/env bash
# An admin gives a courier an order as they end the shift, and a shop's order is sent twice at once.
# Runs after accept_race.sh, which seeds the world.
set -euo pipefail
OUT="$(mktemp -d)"

psql -qAt -v ON_ERROR_STOP=1 -c "insert into tests.ids values ('assign_order', tests.place_order())" >/dev/null

run() { # name, who, wait first, call
  psql -qAt -v ON_ERROR_STOP=1 -c "
    begin;
    select tests.login_as(tests.id('$2'));
    select pg_sleep($3);
    select $4;
    select pg_sleep(0.6);
    commit;" >"$OUT/$1.out" 2>"$OUT/$1.err" || true
}
run assign admin 0 "public.admin_assign_order(tests.id('assign_order'), tests.id('cother'))" &
run finish cother 0.3 "public.set_courier_availability(false)" &
wait

held=$(grep -c 'shift_has_orders' "$OUT/finish.err" || true)

ask="public.request_courier('شارع 9', '+201234567890', 25, p_request_ref => '22222222-2222-4222-8222-222222222222')"
before=$(psql -qAt -c "select count(*) from public.orders")
run first shop_owner 0 "$ask" &
run again shop_owner 0.3 "$ask" &
wait
made=$(( $(psql -qAt -c "select count(*) from public.orders") - before ))
rm -rf "$OUT"

if [ "$held" = "1" ] && [ "$made" = "1" ]; then
  echo "ok - same moment: the assigned order keeps the shift on, and one order for two sends"
else
  echo "not ok - same moment: held=$held orders made=$made"
  exit 1
fi
