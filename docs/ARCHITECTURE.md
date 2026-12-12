# Architecture

## Overview

```
 React SPA (Vite build, static files)          Backend (replaceable)
 ┌──────────────────────────────┐              ┌───────────────────────────────┐
 │ pages/ customer + dashboard  │              │ Supabase: Postgres + Auth     │
 │   │                          │   HTTPS      │  - tables + RLS               │
 │ features/ (pure logic)       │ ───────────▶ │  - SECURITY DEFINER RPCs for  │
 │   │                          │              │    guests (create/read order) │
 │ services/data DataProvider ──┼─ demo ──▶ localStorage (browser only)         │
 │ native/ (Capacitor wrappers) │              └───────────────────────────────┘
 └──────────────────────────────┘
       │ same build → PWA (browser) and Android (Capacitor WebView)
```

* **One codebase.** The static `dist/` is served by any web host and copied into the Android app by `cap sync`.
* **Backend independence.** Screens only use the `DataProvider` interface (`src/services/data/types.ts`). Two implementations exist: `demo.ts` (localStorage, simulates server rules) and `supabase.ts`. A custom REST API (e.g. if hosting must be inside Syria) only needs a third implementation.
* **Business logic is separate from UI:** `features/booking/schema.ts` (validation, scheduling), `features/orders/status.ts` (workflow), `features/finance/calc.ts`, `features/schedule/conflicts.ts`, `features/pricing/estimate.ts`, `integrations/whatsapp.ts`. All are unit-tested.
* **Replaceable providers:** map tiles (`VITE_MAP_TILE_URL`), geocoder (`services/geocoding.ts`), routing (`integrations/geo.ts → RoutingProvider`), notifications (`services/notifications.ts`).

## Modules (as required)

| Module | Location |
|---|---|
| Customer interface | `src/pages/customer`, `src/layouts/CustomerLayout.tsx`, `src/features/booking` |
| Courier dashboard | `src/pages/dashboard/{Overview,Orders,OrderDetail,Schedule}.tsx`, `src/features/orders` |
| Administration | `src/pages/dashboard/{Settings,Categories,Merchants,Places,Drivers,Audit}.tsx` |
| Mapping services | `src/components/map`, `src/services/geocoding.ts`, `src/integrations/geo.ts` |
| Order management | `src/features/orders`, `src/services/data/orderFactory.ts`, SQL functions |
| Notification services | `src/services/notifications.ts`, `src/integrations/whatsapp.ts` |
| Authentication | `DataProvider.signIn/currentUser`, `layouts/DashboardLayout.tsx` guard, Supabase Auth |
| Database access | `src/services/data/*` |
| Business configuration | `src/config/defaults.ts` + `business_settings` table, edited in the admin panel |
| Native integrations | `src/native/platform.ts`, `src/hooks/useOnline.ts`, `capacitor.config.ts` |

## Order lifecycle

1. Customer fills the wizard; the draft is kept in `localStorage` (minimal data, expires after 3 days).
2. Submit → `create_guest_order(p)` (server validates everything, rate-limits, de-duplicates by `idempotencyKey`) → returns `id`, `ref` (`WS-000123`) and a random **access token**.
3. The device stores `{id, ref, token}`; the server only stores `sha256(token)`.
4. Success page: "registered" ✓ → button opens WhatsApp draft → "WhatsApp opened" (we never claim it was sent) → status polled until "confirmed by courier".
5. Courier: `pending → confirmed → picking_up → picked_up → in_transit → delivered` (or `rejected` / `cancelled`). Transitions are enforced in the UI, the demo backend and a database trigger, and every change is written to `order_status_history` and `audit_logs`.
6. Courier sets the fee manually, marks it paid → a `payments(delivery_fee)` row (revenue). COD collected → `payments(cod_collected)` (liability to the merchant, never revenue).

## Database

Tables: `users, user_roles, drivers, customers, merchants, places, service_categories, service_zones, orders, order_stops, order_status_history, driver_assignments, pricing_rules, payments, merchant_settlements, expenses, notifications, business_settings, audit_logs, rate_limits`; views `delivery_schedules`, `ledger_entries`.

UUID keys, human-readable `ref` from a sequence, FK constraints, indexes on status/date/driver/merchant/token, `created_at/updated_at` triggers, check constraints (phone format, schedule window, amounts ≥ 0, status values).

Multi-driver ready: orders carry `driver_id`, `driver_assignments` keeps history, `can_access_order()` already limits couriers to their own or unassigned orders, and `order_stops` supports N stops per order.
