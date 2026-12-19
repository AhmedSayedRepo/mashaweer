#!/usr/bin/env bash
# Two couriers accept the same order at the same instant, in separate connections.
# Exactly one must win; the other must get order_already_taken.
# Expects PGHOST/PGPORT/PGUSER/PGDATABASE pointing at a migrated test database.
set -euo pipefail
OUT="$(mktemp -d)"

psql -qAt -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
select tests.seed_world();
insert into tests.ids values ('race_order', tests.place_order());
SQL

race() {
  psql -qAt -v ON_ERROR_STOP=1 -c "
    begin;
    select tests.login_as(tests.id('$1'));
    select public.accept_order(tests.id('race_order'));
    select pg_sleep(0.5);
    commit;" >"$OUT/$1.out" 2>"$OUT/$1.err" && echo ok >"$OUT/$1.status" || echo fail >"$OUT/$1.status"
}

race c1 & race c2 & wait

wins=$(cat "$OUT"/c1.status "$OUT"/c2.status | grep -c '^ok$' || true)
taken=$(cat "$OUT"/c1.err "$OUT"/c2.err | grep -c 'order_already_taken' || true)
winner=$(psql -qAt -c "select p.phone from public.orders o join public.profiles p on p.id = o.courier_id where o.id = tests.id('race_order')")
rm -rf "$OUT"

if [ "$wins" = "1" ] && [ "$taken" = "1" ] && [ -n "$winner" ]; then
  echo "ok - accept race: exactly one courier won ($winner), the other got order_already_taken"
else
  echo "not ok - accept race: wins=$wins taken=$taken winner='$winner'"
  exit 1
fi
