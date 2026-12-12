# Roadmap

## Phase 1 — Single courier MVP ✅ (this delivery)
Home, booking, map, manual addresses, order DB, WhatsApp handoff, courier dashboard, statuses, scheduling, manual pricing, basic finance, PWA, Capacitor project, demo mode. Merchant profiles + QR links, places directory and audit log were also included early.

## Phase 2 — Merchant network
* Merchant self-service portal (role `merchant`) to create orders and see their history/balance.
* Recurring orders (daily lab pickups) — new `recurring_orders` table + generator job.
* Settlement statements per merchant (PDF/print).
* Automated pricing using `pricing_rules` (zones, per-merchant rates) — UI already stores base/per-km/urgency/waiting/return values.
* Verified directory workflow (periodic re-verification reminders).

## Phase 3 — Android application
* Compile, sign and test the APK/AAB on real devices; Play Store listing.
* Push notifications (FCM) for new orders → courier, status → customer.
* Courier-optimised mode (big buttons, offline queue of status changes).
* Optional, consented, foreground-only location sharing during a delivery.

## Phase 4 — Delivery company
* Multiple couriers: dispatcher board, assignment (`driver_assignments` exists), per-courier RLS (already in `can_access_order`).
* Customer live tracking link with consent and expiry.
* Motorcycle routing + road distance (self-hosted OSRM/Valhalla with a motorcycle profile) via `RoutingProvider`.
* Multi-stop orders in the UI (`order_stops` already supports N stops).
* Service zones on the map (`service_zones.polygon`).
* Advanced reports, per-courier earnings, expansion to other cities (`service_zones.city`).
