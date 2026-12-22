# Security review: phase 4 (2026-12-21)

Scope: the staging Supabase project (RLS, grants, SECURITY DEFINER functions, Storage, Edge
Function), the admin dashboard (Next.js), and the two Expo apps. Method: Supabase security
advisor, a read of every table policy and every function that `anon` or `authenticated` can
execute, and the pgTAP suite (12 files, 166 tests, plus the accept race test).

## How access works (what was checked)

- Every table in `public` has RLS on. `anon` has no table grants at all. `authenticated` has
  SELECT only, except `profiles.full_name` (column-level UPDATE, own row).
- All writes go through SECURITY DEFINER functions with `search_path = ''`. Each one checks the
  caller: `auth.uid()` for owner actions, `is_admin()` for admin actions, courier status and day
  pass for `accept_order`. Internal helpers (`send_push`, `setting_*`, triggers) are not
  executable by API roles.
- The only anonymous entry point is `public_order_track(token)`: the token is a random UUID
  (122 bits), the link stops working a day after delivery, and it returns no customer phone or
  name.
- Sign-up cannot create an admin: `handle_new_user` only accepts `courier`, else `shop`.
  `admin_set_user_role` refuses to grant or remove `admin`.
- Customer contact details live in `order_contacts`, visible only to the shop, the admin, and
  the courier while the order is theirs and in progress.
- Admin pages call `requireAdmin()` in the layout and in every server action and loader.

## Fixed in this review (migration `20261221001200_security_hardening.sql`, applied to staging)

| # | Finding | Severity | Fix |
|---|---|---|---|
| S1 | `courier-docs` bucket had no size or type limit | Medium | 5 MB cap, images only (jpeg, png, webp, heic) |
| S2 | Any signed-in user (a shop owner too) could upload into the bucket | Low | Insert/update policies also require a `couriers` row |
| S3 | `update_my_location` passed bad coordinates to PostGIS | Low | Range and NaN check, `invalid_location` error |
| S4 | Admin sent no hardening headers | Low | `X-Frame-Options`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS in `next.config.ts` |
| S5 | Courier app asked for background location without an in-app notice (Google Play policy) | Policy | Notice before the system prompt (`apps/courier/src/lib/tracking.ts`) |
| S6 | Courier APK asked for microphone, overlay and legacy storage permissions it never uses | Low | `blockedPermissions` in both apps; gallery picking needs no permission |

Tests: `supabase/tests/120_security_hardening.test.sql`.

## Fixed before the street trial (migration `20261222001400_field_ready.sql`)

| # | Finding | Severity | Fix |
|---|---|---|---|
| F1 | A courier in the zone could read an open order's `track_token` and follow it later through the public tracking page | Medium | The column is no longer readable; the shop gets the link from `shop_order_share()` |
| F2 | Signing out left the phone's push token on the account | Low | `signOut()` calls `unregister_push_token` first |
| F3 | `purge_old_location_pings()` was never called, so location trails were kept forever | Privacy | Runs when the admin records a day pass |

Tests: `supabase/tests/140_field_ready.test.sql`.

## Admin access (migration `20261222001500_admin_security.sql`)

- **Two-step sign-in** with an authenticator app, turned on by each admin under «الأمان». Once on,
  `is_admin()` is false until the session has given the code, so the database refuses a stolen
  password in the dashboard, the admin app and direct API calls. It is optional: an admin who has
  not turned it on still signs in with the password. Turn it on for every admin before launch.
- **Lost phone:** add a second phone as a spare. With no spare, the project owner removes the
  factor: Supabase dashboard, Authentication, Users, the admin, remove the MFA factor.
- **`admin_actions`** records every approval, suspension, order change, payment, role and setting
  changed by an admin. It is filled by triggers and nobody can edit it through the API.
- **Signed-out logging** (found in the review of `log_events`, low): one sender could fill the log
  table. Signed-out events are now limited to 2 KB of data and half of the table.

## Accepted for now (decide before launch)

1. **A shop keeps seeing couriers who delivered for it.** `couriers_of_my_orders` and
   `profiles_of_my_couriers` include delivered orders, so the shop keeps the courier's name,
   phone and plate (and the storage paths of their ID photos, which it cannot open). Useful
   for complaints; could be limited to 7 days.
2. **A suspended courier can still finish orders in hand** (`advance_order` does not check
   status). Kept on purpose: blocking it would strand the order. The admin can move the order to
   another courier with `admin_reassign_order`.
3. **`send-whatsapp` Edge Function has no JWT check.** It is called by `pg_net` from the
   database. It only sends a row that is still `pending`, once, so a caller can at worst send a
   queued message a little early. Could add a shared secret header.
4. **`register_push_token` moves a token to whoever registers it.** A token is only known to
   the phone that owns it.
5. **`pg_net` is installed in `public`** (advisor warning). Moving it is a Supabase-side change
   with no security gain here.

## Before launch (production project)

- Real SMS provider, with Supabase Auth rate limits for OTP and CAPTCHA (Turnstile) on sign-in,
  to stop SMS pumping (each SMS to Egypt costs money).
- Admin accounts: strong passwords and two-step sign-in on for each; leaked password protection needs the Pro plan.
- Production project with Point-in-Time Recovery or daily backups, and a separate Expo
  channel (`production`).
- Rotate nothing secret into the apps: only the publishable key ships in them (correct as is).
