-- =====================================================================
-- Authorization: roles + Row Level Security
-- Guests (anon) can NEVER read the orders table directly. They create
-- and read their own orders only through SECURITY DEFINER functions that
-- require the secret access token stored on their device.
-- =====================================================================

create or replace function public.has_any_role(roles text[]) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = any(roles));
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select public.has_any_role(array['owner','admin','dispatcher','courier']);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select public.has_any_role(array['owner','admin']);
$$;

-- Couriers see orders assigned to them or unassigned (Phase 1: one courier sees all).
create or replace function public.can_access_order(p_driver uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select public.has_any_role(array['owner','admin','dispatcher'])
      or (public.has_any_role(array['courier']) and (p_driver is null or exists
           (select 1 from public.drivers d where d.id = p_driver and d.user_id = auth.uid())));
$$;

alter table public.users                enable row level security;
alter table public.user_roles           enable row level security;
alter table public.drivers              enable row level security;
alter table public.customers            enable row level security;
alter table public.places               enable row level security;
alter table public.merchants            enable row level security;
alter table public.service_categories   enable row level security;
alter table public.service_zones        enable row level security;
alter table public.pricing_rules        enable row level security;
alter table public.business_settings    enable row level security;
alter table public.orders               enable row level security;
alter table public.order_stops          enable row level security;
alter table public.order_status_history enable row level security;
alter table public.driver_assignments   enable row level security;
alter table public.payments             enable row level security;
alter table public.merchant_settlements enable row level security;
alter table public.expenses             enable row level security;
alter table public.notifications        enable row level security;
alter table public.audit_logs           enable row level security;
alter table public.rate_limits          enable row level security; -- no policies = no client access

-- users / roles
create policy users_self on public.users for select using (id = auth.uid() or public.is_admin());
create policy users_self_upd on public.users for update using (id = auth.uid()) with check (id = auth.uid());
create policy roles_read on public.user_roles for select using (user_id = auth.uid() or public.is_admin());
create policy roles_owner_write on public.user_roles for all using (public.has_any_role(array['owner'])) with check (public.has_any_role(array['owner']));

-- public catalogue
create policy categories_public_read on public.service_categories for select using (active or public.is_staff());
create policy categories_admin_write on public.service_categories for all using (public.is_admin()) with check (public.is_admin());

create policy settings_public_read on public.business_settings for select using (true);
create policy settings_admin_write on public.business_settings for all using (public.is_admin()) with check (public.is_admin());

create policy zones_public_read on public.service_zones for select using (active or public.is_staff());
create policy zones_admin_write on public.service_zones for all using (public.is_admin()) with check (public.is_admin());

create policy pricing_staff_read on public.pricing_rules for select using (public.is_staff());
create policy pricing_admin_write on public.pricing_rules for all using (public.is_admin()) with check (public.is_admin());

-- Business directory: public businesses are readable (used for autocomplete).
create policy places_public_read on public.places for select using (true);
create policy places_staff_write on public.places for insert with check (public.is_staff());
create policy places_staff_update on public.places for update using (public.is_staff()) with check (public.is_staff());
create policy places_admin_delete on public.places for delete using (public.is_admin());

-- Merchants are private (public link only exposes name + pickup summary via RPC).
create policy merchants_staff_read on public.merchants for select using (public.is_staff());
create policy merchants_admin_write on public.merchants for all using (public.has_any_role(array['owner','admin','dispatcher'])) with check (public.has_any_role(array['owner','admin','dispatcher']));

-- Drivers
create policy drivers_staff_read on public.drivers for select using (public.is_staff());
create policy drivers_admin_write on public.drivers for all using (public.is_admin()) with check (public.is_admin());

-- Customers & orders: staff only. (No insert policy for anon: inserts go through create_guest_order.)
create policy customers_staff on public.customers for select using (public.is_staff());
create policy orders_staff_read on public.orders for select using (public.can_access_order(driver_id));
create policy orders_staff_update on public.orders for update using (public.can_access_order(driver_id)) with check (public.can_access_order(driver_id));
create policy stops_staff_read on public.order_stops for select using (exists (select 1 from public.orders o where o.id = order_id and public.can_access_order(o.driver_id)));
create policy history_staff_read on public.order_status_history for select using (exists (select 1 from public.orders o where o.id = order_id and public.can_access_order(o.driver_id)));
create policy assignments_staff on public.driver_assignments for select using (public.is_staff());
create policy assignments_dispatch on public.driver_assignments for insert with check (public.has_any_role(array['owner','admin','dispatcher']));

-- Money
create policy payments_staff_read on public.payments for select using (public.is_staff());
create policy payments_staff_insert on public.payments for insert with check (public.is_staff());
create policy payments_admin_delete on public.payments for delete using (public.is_admin());
create policy settlements_staff_read on public.merchant_settlements for select using (public.is_staff());
create policy settlements_staff_insert on public.merchant_settlements for insert with check (public.is_staff());
create policy settlements_admin_delete on public.merchant_settlements for delete using (public.is_admin());
create policy expenses_staff_read on public.expenses for select using (public.is_staff());
create policy expenses_staff_insert on public.expenses for insert with check (public.is_staff());
create policy expenses_admin_delete on public.expenses for delete using (public.is_admin());

create policy notifications_staff on public.notifications for select using (public.is_staff());
create policy audit_admin_read on public.audit_logs for select using (public.is_admin());

-- Column-level hardening: staff updates on orders may not rewrite identity/token columns.
revoke update on public.orders from authenticated;
grant update (status, fee, fee_paid, collected_cash, driver_id, cancel_reason) on public.orders to authenticated;
revoke all on public.orders, public.order_stops, public.order_status_history, public.customers from anon;
revoke all on public.rate_limits from anon, authenticated;
