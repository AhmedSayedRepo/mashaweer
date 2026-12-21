# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (admin dashboard, `apps/admin`). The shop and courier apps (`apps/shop`, `apps/courier`) are Expo React Native, Android first, and will adopt the same design tokens later.

## Users
- **Admin (now: Ahmed, the founder; later a small ops team).** Runs the service day to day from a laptop: approves new shops and couriers, records shop subscription payments and couriers' daily entry fees (cash, Vodafone Cash, InstaPay, collected by hand), suspends accounts. Later: watches live orders and courier positions.
- Shop staff and motorcycle couriers use the two mobile apps, not this dashboard.

## Product Purpose
Mashaweer (مشاوير) is errands and order delivery by motorcycle couriers for local shops, starting in one area, Hadayek El Ahram (Giza), then growing area by area. The admin dashboard is where the operator keeps the network healthy: who is allowed to work, who has paid, and what needs attention today.

## Positioning
Shops pay a fixed monthly subscription (2,000–3,000 EGP, any shop size) instead of a per-order commission; couriers pay a one-time daily entry fee and keep 100% of delivery fees. The admin's money work is therefore subscriptions and day passes, not order commissions.

## Operating Context
- Arabic, right to left, Egyptian dialect in all UI copy. Numbers and phone numbers shown in local Egyptian format (01xxxxxxxxx), Western digits.
- Payments are recorded manually after cash or mobile-wallet collection, often right after a phone call or a visit.
- Areas are called zones (المنطقة); the first zone is حدائق الأهرام. Couriers are called طيارين.

## Capabilities and Constraints
- Next.js App Router + Supabase (RLS; all important writes go through database functions). Deployed on Vercel.
- Current admin capabilities: sign in with email/password; list shops (name, category, address, zone, phone, status, subscription end) with activate/suspend and record subscription; list couriers (name, phone, plate, zone, status, availability, paid today) with approve/suspend and record today's day pass.
- Orders and live tracking exist in the database but are not in the admin yet.

## Brand Commitments
- Name: مشاوير. Brand colour: petrol-blue enamel (#0A5677). Ahmed chose the Cairo street-sign direction on 2026-12-21, then picked the petrol shade over the first darker navy (#163E8C) the same day. It replaces the earlier orange (#E8590C); the shop and courier apps move to it when they adopt the shared tokens.
- Voice: plain, friendly Egyptian Arabic ("مستني موافقة", "سجّل اشتراك").

## Evidence on Hand
- Staging data only (test shops and couriers). No real customers, metrics, or testimonials yet; do not invent any.

## Product Principles
- What needs action today comes first (pending approvals, expiring subscriptions, unpaid day passes).
- Recording money must be fast and hard to get wrong: clear amounts, dates, method, and confirmation.
- One shared visual language across admin, shop, and courier apps.

## Accessibility & Inclusion
- WCAG 2.1 AA contrast and keyboard access. Proper RTL with mixed LTR content (emails, phones, dates).
