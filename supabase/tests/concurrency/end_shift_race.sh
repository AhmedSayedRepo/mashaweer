#!/usr/bin/env bash
# A courier accepts an order and ends the shift at the same instant, in separate connections.
# Whichever comes first, nobody is left off shift with an order in hand.
# Runs after accept_race.sh, which seeds the world.
set -euo pipefail
OUT="$(mktemp -d)"

psql -qAt -v ON_ERROR_STOP=1 -c "insert into tests.ids values ('end_race_order', tests.place_order())" >/dev/null

run() { # name, first to wait, call
  psql -qAt -v ON_ERROR_STOP=1 -c "
    begin;
    select tests.login_as(tests.id('cfar'));
    select pg_sleep($2);
    select $3;
    select pg_sleep(0.6);
    commit;" >"$OUT/$1.out" 2>"$OUT/$1.err" || true
}
run accept 0 "public.accept_order(tests.id('end_race_order'))" &
run finish 0.3 "public.set_courier_availability(false)" &
wait

held=$(grep -c 'shift_has_orders' "$OUT/finish.err" || true)
state=$(psql -qAt -c "select c.is_available, o.status from public.couriers c, public.orders o where c.id = tests.id('cfar') and o.id = tests.id('end_race_order')")
rm -rf "$OUT"

if [ "$held" = "1" ] && [ "$state" = "t|accepted" ]; then
  echo "ok - end of shift race: the order was accepted, so the shift goes on"
else
  echo "not ok - end of shift race: held=$held state='$state'"
  exit 1
fi
