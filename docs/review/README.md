# Guide for the outside code review

Thanks for reviewing. The apps were written with an AI coding assistant and tested by the
owner (a QA engineer). We would like a second pair of eyes mainly on **security and data
access**, then on anything that would hurt in production.

## What the system is

Delivery couriers on motorcycles for local shops (Giza, Egypt). Three clients, one backend:

| Folder | What | Stack |
|---|---|---|
| `apps/shop` | Shop app: request a courier, track it, customer book | Expo SDK 58, React Native 0.88, expo-router |
| `apps/courier` | Courier app: shift on/off, accept, pick up, deliver; background location | same |
| `apps/admin` | Admin dashboard: live map, assignment, approvals, payments, reports | Next.js 16 (App Router, server actions) on Vercel |
| `apps/landing` | Public site + customer tracking page `/t/<token>` | static |
| `packages/mobile` | Shared mobile code: phone OTP login, Supabase client, UI kit, push | |
| `packages/shared` | Generated DB types, Arabic error messages, pure helpers (tested with vitest) | |
| `supabase/migrations` | Schema, RLS, all write functions | Postgres 17 + PostGIS |
| `supabase/tests` | pgTAP tests, one file per area | |

Design rule: **clients only read tables (through RLS); every write is a SECURITY DEFINER
function** that checks the caller. Only the publishable key is in the apps.

## Where to look first

1. `supabase/migrations/*.sql`: policies and functions. Start with `can_see_order`,
   `accept_order`, `create_order`, `admin_*`, `public_order_track`, Storage policies for
   `courier-docs`.
2. `apps/admin/src/lib/supabase.ts` (`requireAdmin`) and `apps/admin/src/app/actions.ts`.
3. `apps/courier/src/lib/tracking.ts` (background location task) and
   `packages/mobile/src/push.ts`.
4. `supabase/functions/send-whatsapp/index.ts` (service role key, Edge Function).
5. Our own review: `docs/security/phase-4-review.md`, including what we chose to accept.

## Questions we have for you

- Any way for one shop to see or change another shop's orders or customers?
- Any way for a courier to accept outside their zone, without a day pass, or steal an order
  another courier accepted (see `supabase/tests/concurrency`)?
- Anything in the admin server actions that trusts the client?
- Background location and push: anything that will drain battery or break on Android 14+?
- Anything you would not ship to 3 shops and 5 couriers for a two-week pilot?

## Running it

```bash
pnpm install
pnpm test        # vitest
pnpm typecheck
pnpm lint
pnpm test:db     # pgTAP; needs postgres + postgis + pgtap, see .github/workflows/ci.yml
```

CI runs all of the above on every pull request. The apps point at the **staging** Supabase
project; ask the owner for an account of your own. The fixed sign-in codes in `supabase/config.jsonc` are for
the local stack only.
