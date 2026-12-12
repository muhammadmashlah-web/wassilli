# Security & privacy

## Authorization model

* **Guests (anon):** no direct table access to orders, stops, history or customers (`revoke all` + RLS without anon policies). They can only:
  * `create_guest_order(jsonb)` — server-side validation, honeypot, rate limit (5/hour per phone, 20/hour per IP), idempotency key, recomputes schedule instants in Asia/Damascus, fills merchant pickup from the database (client cannot forge it). Returns a random 24-byte access token.
  * `get_guest_orders(tokens[])` — returns minimal fields (no names/phones) only for orders whose `sha256(token)` matches.
  * `guest_mark_whatsapp`, `guest_cancel_order` (pending only) — token required.
  * Read public data: active categories, business settings, places directory, `get_public_merchant` (name + pickup summary only), `get_service_status`.
* **Staff:** Supabase Auth (email + password, public sign-up disabled). Roles in `user_roles`: `owner, admin, dispatcher, courier` (+ `merchant, customer` reserved). Helper functions `has_any_role`, `is_staff`, `is_admin`, `can_access_order` drive RLS.
  * Couriers see orders assigned to them or unassigned; owners/admins/dispatchers see all.
  * Staff may update only `status, fee, fee_paid, collected_cash, driver_id, cancel_reason` (column grants). Status transitions are validated by a trigger; fee is frozen once paid.
  * Deleting financial records and editing settings/categories/drivers requires owner/admin.
* **Audit trail:** triggers write `audit_logs` for status changes, fee changes, settings, categories, merchants, places, roles, payments, expenses. Readable by owner/admin only.
* The **service_role key is never used in the frontend**. Only the anon key (public by design) is bundled.

Database tests (`supabase/tests/security_test.sql`) verify: anon cannot read/insert orders, guest isolation by token, idempotency, invalid schedule rejection, staff-only RPCs, non-staff authenticated users see nothing, workflow + immutability rules, settings write protection.

## Frontend protections

* Dashboard routes require a signed-in staff user (redirect to login otherwise); the backend enforces it regardless.
* All input validated with Zod on the client and again on the server.
* CSV export escapes formula injection (`=`, `+`, `-`, `@`).
* No `dangerouslySetInnerHTML` with user data; map tooltips use text.
* Service worker precaches only the static app shell — **no API responses or order data are cached**.
* Local storage holds: booking draft (expires after 3 days, cleared on success), saved addresses (max 8), guest order tokens, cached public settings, and in demo mode the demo database. The last order summary is kept in `sessionStorage` (cleared when the tab closes).

## Privacy

* Minimal data: name, phone, addresses, item description. No account, email or online payment required.
* GPS is requested only on tap, one-shot, never continuous or in background.
* Medical: no results, diagnoses, records or patient identifiers are requested; medical order details are excluded from WhatsApp messages; specimen transport is off by default and requires explicit confirmation of provider-approved packaging.
* Arabic privacy notice (`/privacy`) and terms (`/terms`).

## Data retention (recommended procedure)

* Keep orders for 12 months for accounting, then anonymise:
  ```sql
  update public.orders set customer_name = 'محذوف', customer_phone = '000000000000', client_ip = null
   where created_at < now() - interval '12 months';
  update public.order_stops set name = '', phone = '', details = '' where order_id in
   (select id from public.orders where created_at < now() - interval '12 months');
  delete from public.customers where last_order_at < now() - interval '12 months';
  delete from public.rate_limits where at < now() - interval '1 day';
  ```
  Schedule with `pg_cron` (Supabase) monthly.
* Deletion requests: find by phone in `customers`/`orders` and run the same anonymisation for that phone.

## Operational

* HTTPS only in production. Rotate the owner password; enable Supabase MFA for owner accounts when available.
* Keep Android signing keys and `.env*` files out of Git (already in `.gitignore`).
* Review `audit_logs` periodically.
