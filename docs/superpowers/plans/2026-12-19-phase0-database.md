# Phase 0 — Database, Permissions and Tests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Supabase Postgres schema for Mashaweer's MVP, with row level security and server-side functions for every sensitive action, proven by pgTAP tests that run locally and in CI.

**Architecture:** All three apps talk to Supabase directly. Clients may only `SELECT` from tables; every write that matters (create/accept/advance/cancel an order, availability, location, payments) goes through a `SECURITY DEFINER` Postgres function that checks the caller. Customer phone lives in a separate table that a courier can read only while carrying that order.

**Tech Stack:** Postgres 15+/16, PostGIS, pgTAP, Supabase Auth (phone OTP). Mobile framework choice (Expo vs Flutter) does not affect this plan.

**Spec:** Technical plan doc https://claude.ai/artifact/JjbVZsjWvB9uErFGUCbbUE (sections: الداتابيز، دورة حياة الأوردر، الدفع والاشتراكات، الأمان والصلاحيات، التتبع اللايف).

## Global Constraints

- Every table in `public` has RLS enabled; `anon` gets nothing; `authenticated` gets `SELECT` only (plus the narrow column grants listed per task).
- Money is `numeric(10,2)` in EGP. Delivery fees are recorded, never collected (courier keeps 100%).
- "Today" for day passes is the Cairo date: `(now() at time zone 'Africa/Cairo')::date`.
- Dispatch radius starts at 3 km, widens to 5 km; both are settings in `app_settings`, not constants.
- Location pings for an order are stored at most one per 30 s and deleted after 90 days.
- Customer phone is visible to a courier only from `accepted` until `delivered`/`cancelled`.
- Admin is never self-assigned: sign-up metadata may request only `shop` or `courier`.

## Review Focus

1. Two couriers accept the same order at the same moment → exactly one wins, the other gets `order_already_taken` (test in Task 4).
2. Shop with an expired subscription tries to order → `subscription_inactive` (Task 3).
3. Courier with no paid day pass goes available or accepts → refused (Task 4).
4. Courier tries to read customer phone before accepting or after delivering → no rows (Task 4).
5. A user signs up claiming role `admin` → gets no admin power (Task 2).

---

### Task 1: Local test harness with a Supabase auth shim

**Files:** `supabase/tests/_shim/supabase_shim.sql`, `scripts/test-db.sh`, `supabase/tests/000_harness.test.sql`

- Shim creates roles `anon`, `authenticated`, `service_role`, schema `auth` with `auth.users(id, phone, raw_user_meta_data, created_at)` and `auth.uid()` reading `request.jwt.claim.sub`, schema `extensions` with `postgis`, and Supabase's default grants on `public`.
- `scripts/test-db.sh`: create a throwaway cluster, apply shim, apply `supabase/migrations/*.sql` in order, run `pg_prove supabase/tests/*.test.sql`.
- Test helpers (`tests.create_user(phone, role) -> uuid`, `tests.login_as(uuid)`, `tests.logout()`) live in the shim's `tests` schema.

### Task 2: Core schema, profiles and sign-up trigger
Tables `zones, app_settings, profiles, shops, subscriptions, couriers, courier_day_passes`; trigger `handle_new_user` on `auth.users`; helpers `is_admin()`, `shop_has_active_subscription(uuid)`, `courier_has_day_pass(uuid)`; RLS. Tests: RLS on every table; sign-up metadata role `admin` (or anything other than `courier`) gives role `shop`.

### Task 3: Orders, contacts, events, `create_order`, `cancel_order`
Tables `orders, order_contacts, order_events`; status trigger writes `order_events`. Tests: no subscription → error; shop A cannot see shop B orders; cancel allowed only before `picked_up`.

### Task 4: Courier flow — `set_courier_availability`, `accept_order`, `advance_order`, `available_orders` RLS
Tests: Review Focus 1, 3, 4; only `accepted → picked_up → delivered` by the assigned courier.

### Task 5: Tracking and admin actions
`update_my_location(lng, lat)`, `nearby_available_couriers(order_id, radius_m)`, `record_subscription_payment`, `record_day_pass`, `purge_old_location_pings()`. Tests: shop sees courier location only while its order is active; ping throttling; non-admin cannot record payments.
