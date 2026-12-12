# وصّللي — Wassilli

**Local motorcycle courier platform for Idlib City, Syria.** Built to start with one owner, one courier and one phone, and to grow into a multi-driver delivery company.

Mobile-first · Arabic-first (Syrian dialect) · full RTL · PWA · Android-ready (Capacitor) · works on slow connections.

> **Demo mode:** with no backend credentials, the app runs fully in the browser with clearly-labelled sample data ("تجريبي"). Orders stay on that device and reach no one. Staff login in demo: `demo@wassilli.app` / `demo1234`.

## What's inside (Phase 1 — Single Courier MVP)

| Area | Features |
|---|---|
| Customer | App-like home with real interactive Idlib map, service categories, 6-step booking (service → pickup → destination → time → details → review), GPS optional, manual addresses, local business search, saved locations on device, scheduling in Asia/Damascus time, category-specific fields, medical safeguards |
| WhatsApp | Order saved to backend first, then official Click-to-Chat draft (`wa.me/963…?text=`). Clear distinction between *registered* / *WhatsApp opened* / *confirmed by courier*. Copy-message + call fallbacks. Never sends to a fake number |
| Guest orders | No registration. "طلباتي" shows only orders whose secret token is stored on the device (server stores SHA-256 hash only) |
| Reliability | Offline detection, local drafts, auto-retry on reconnect, idempotency key (no duplicate orders), never claims success before the server confirms |
| Courier dashboard | Real stats, order cards with quick actions (accept, set fee, call, WhatsApp, navigate, status steps, cancel/reject with confirmation), validated status workflow with history, availability switch, conflict warnings |
| Schedule | Day strip + timeline agenda, filters, overlap detection for a single courier |
| Finance | Delivery fees, other income, COD held for merchants (not revenue), customer purchases, settlements, fuel and expenses; daily/weekly/monthly; unpaid orders; merchant balances; CSV export |
| Admin | Brand name, logo, colours, contact & WhatsApp numbers, hours, service area on map, pricing rules (off by default — no invented prices), currency, categories (add/edit/disable/reorder), merchants with QR booking links, places directory with map-based adding and verification, drivers, audit log |
| PWA / Android | Manifest, maskable icons, service worker (app shell only), controlled update prompt, offline page; Capacitor project in `android/` with permissions, icons, splash, back button, external links |

## Quick start

```bash
# Node 24+ (required by Capacitor 9 CLI; the web app itself builds on Node 20+)
npm install
npm run dev          # http://localhost:5173 (demo mode)
npm test             # unit + integration tests (Vitest)
npm run build        # type-check + production build in dist/
npm run preview      # serve the build on http://localhost:4173
npm run test:e2e     # real-Chrome end-to-end checks against the preview server
```

## Going to production

1. Create a Supabase project (or self-host Supabase/PostgreSQL — see `docs/DEPLOYMENT.md`).
2. Run the SQL in `supabase/migrations/` in order, then `supabase/seed.sql`.
3. In Supabase Auth: **disable public sign-ups**, create the owner account (email + password).
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`), rebuild and deploy `dist/`.
5. Sign in at `/dashboard` — the first account automatically becomes **owner + courier**.
6. In **إعدادات الشغل**, enter the WhatsApp number, phone, hours, service area and brand.
7. Delete demo places (none exist in production seed) and add real, verified businesses.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — modules, data flow, database
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — hosting, Supabase, env vars, map/geocoding providers
- [docs/ANDROID.md](docs/ANDROID.md) — APK / AAB build workflow
- [docs/SECURITY.md](docs/SECURITY.md) — authorization, RLS, privacy, data retention
- [docs/TESTING.md](docs/TESTING.md) — test results against the acceptance criteria
- [docs/RESEARCH.md](docs/RESEARCH.md) — reference sites (which were reachable) and design principles
- [docs/ROADMAP.md](docs/ROADMAP.md) — phases 2–4
- [docs/LIMITATIONS.md](docs/LIMITATIONS.md) — what is not done yet and production requirements

## Project structure

```
src/
  app/            app-wide context (settings, provider, auth state)
  components/     ui/ (design system), map/ (Leaflet), layout/
  config/         env + default business configuration
  features/       booking, orders, schedule, finance, pricing (business logic)
  hooks/          useOnline, useAsync
  integrations/   whatsapp, geo (links, distance, routing interface)
  layouts/        customer + dashboard shells
  native/         Capacitor wrappers (GPS, back button, external links)
  pages/          customer/ and dashboard/ screens
  services/       data providers (demo, supabase), geocoding, notifications, drafts, guest tokens
  types/          domain model
supabase/         migrations, seed, database security tests
android/          Capacitor Android project
tests/            Vitest suites
scripts/          icon generation, Android assets, e2e
docs/
```
