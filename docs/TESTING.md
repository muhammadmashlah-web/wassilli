# Test results — 2026-12-12

Commands: `npm test` (Vitest, jsdom), `npm run test:e2e` (real Chrome via playwright-core against `npm run preview`), `bash supabase/tests/run.sh` (PostgreSQL 16).

**Results: 55/55 unit & integration tests, 32/32 end-to-end checks, 12/12 database security tests — all passing. Production build and TypeScript strict type-check pass.**

| # | Acceptance scenario | How verified | Result |
|---|---|---|---|
| 1 | Customer creates a delivery without registration | demo-backend test + e2e full booking | ✅ |
| 2 | Manual addresses for both stops | demo-backend test, e2e (pickup typed manually) | ✅ |
| 3 | Pickup/destination selected on the map | e2e map click sets pin; backend test with coordinates | ✅ |
| 4 | Customer denies GPS | e2e (no permission granted) → warning + manual fallback | ✅ |
| 5 | Schedule a future delivery | e2e + backend + SQL test | ✅ |
| 6 | Invalid time | unit tests (past, reversed, deadline, too far) + e2e + SQL | ✅ |
| 7 | Order saved | e2e shows `WS-000006`; SQL test | ✅ |
| 8 | WhatsApp opens with correct Arabic content | unit (message + encoding round-trip) + e2e intercepts `wa.me/963933111222?text=…` and decodes it | ✅ |
| 9 | WhatsApp unavailable / not configured | e2e: no number → no link, copy + contact fallbacks; ref shown | ✅ |
| 10 | Internet fails during submission | e2e offline → "الطلب ما انبعت لسا", no success; auto-retry on reconnect | ✅ |
| 11 | Repeated submission → no duplicate | backend + SQL idempotency tests; e2e double-click → 1 order | ✅ |
| 12 | Courier confirms & sets price | e2e + backend | ✅ |
| 13 | Courier changes status | e2e + backend + SQL trigger (invalid jump rejected) | ✅ |
| 14 | Courier completes delivery | e2e through "تم التسليم" + "قبضت الأجرة" | ✅ |
| 15 | Admin views daily revenue | e2e finance shows 15,000; COD excluded (unit) | ✅ |
| 16 | Unauthorized users cannot access dashboard | app test + e2e redirect; backend AuthError; SQL non-staff sees 0 orders | ✅ |
| 17 | Customers cannot read others' orders | backend token isolation; SQL anon blocked + token isolation | ✅ |
| 18 | 320/360/390/430 px layouts | e2e: no horizontal overflow at each width, screenshots in `screenshots/` | ✅ |
| 19 | Arabic RTL | e2e `dir=rtl lang=ar`; visual review | ✅ |
| 20 | PWA installable | e2e: manifest (standalone, maskable) + service worker registered | ✅ (Chrome desktop headless; install prompt not tested on a phone) |
| 21 | Android build compatibility | `cap add/sync android` succeeded | ⚠️ APK not compiled — no Android SDK in build environment |
| 22 | No fake data / fake success | demo data labelled "تجريبي", demo banner, no availability faked, WhatsApp never claimed sent | ✅ |

Not yet tested: real Android devices, real Supabase cloud project (SQL verified on local PostgreSQL with a Supabase stub), slow-3G throttling, screen readers beyond semantic checks.
