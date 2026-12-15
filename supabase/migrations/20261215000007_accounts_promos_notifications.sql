-- Customer accounts (phone verified by OTP), saved addresses, notifications,
-- admin-managed banners/offers and an image bucket.

-- ---------- customer accounts ----------
create table if not exists public.customer_profiles (
  id uuid primary key,                       -- = auth.users.id (created by the phone-auth edge function)
  phone text not null unique check (phone ~ '^9639[0-9]{8}$'),
  name text not null default '' check (char_length(name) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.customer_profiles(id),
  kind text not null default 'other' check (kind in ('home','work','other')),
  label text not null default '' check (char_length(label) <= 40),
  neighborhood text not null default '' check (char_length(neighborhood) <= 80),
  street text not null default '' check (char_length(street) <= 120),
  details text not null default '' check (char_length(details) <= 300),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customer_addresses_account_idx on public.customer_addresses(account_id);

alter table public.customer_profiles enable row level security;
alter table public.customer_addresses enable row level security;

create policy customer_profiles_read on public.customer_profiles for select using (id = auth.uid() or public.is_staff());
create policy customer_profiles_update on public.customer_profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy customer_addresses_own on public.customer_addresses for all using (account_id = auth.uid()) with check (account_id = auth.uid());

-- the verified phone can only be changed by the server
create or replace function public.tg_customer_profile_guard() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    new.phone := old.phone;
    new.id := old.id;
  end if;
  new.updated_at := now();
  return new;
end $$;
create or replace trigger customer_profiles_guard before update on public.customer_profiles
  for each row execute function public.tg_customer_profile_guard();

create or replace function public.tg_customer_address_limit() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if (select count(*) from public.customer_addresses where account_id = new.account_id) >= 20 then
    raise exception 'too many addresses' using errcode = '22023';
  end if;
  return new;
end $$;
create or replace trigger customer_addresses_limit before insert on public.customer_addresses
  for each row execute function public.tg_customer_address_limit();

-- one-time codes; no policies = only the service role (edge function) can touch them
create table if not exists public.phone_otps (
  id bigserial primary key,
  phone text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used boolean not null default false,
  ip text,
  created_at timestamptz not null default now()
);
create index if not exists phone_otps_phone_idx on public.phone_otps(phone, created_at desc);
alter table public.phone_otps enable row level security;

-- ---------- orders placed while signed in ----------
alter table public.orders add column if not exists account_id uuid references public.customer_profiles(id);
create index if not exists orders_account_idx on public.orders(account_id, created_at desc);

create or replace function public.tg_orders_account() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.account_id is null and auth.uid() is not null
     and exists (select 1 from public.customer_profiles where id = auth.uid()) then
    new.account_id := auth.uid();
  end if;
  return new;
end $$;
create or replace trigger orders_set_account before insert on public.orders
  for each row execute function public.tg_orders_account();

create or replace function public.get_my_orders() returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', o.id, 'ref', o.ref, 'createdAt', o.created_at, 'categoryName', o.category_name, 'status', o.status,
      'fee', o.fee, 'currency', o.currency,
      'schedule', jsonb_build_object('mode', o.schedule_mode, 'date', o.schedule_date, 'earliest', o.earliest_time,
                    'latest', o.latest_time, 'deadline', o.deadline_time, 'pickupStart', o.pickup_start,
                    'pickupEnd', o.pickup_end, 'deadlineAt', o.deadline_at),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('status', h.status, 'at', h.at) order by h.at), '[]'::jsonb)
                    from public.order_status_history h where h.order_id = o.id),
      'pickupSummary', (select concat_ws('، ', nullif(s.neighborhood,''), nullif(s.street,''), nullif(s.details,'')) from public.order_stops s where s.order_id = o.id and s.kind = 'pickup' limit 1),
      'dropoffSummary', (select concat_ws('، ', nullif(s.neighborhood,''), nullif(s.street,''), nullif(s.details,'')) from public.order_stops s where s.order_id = o.id and s.kind = 'dropoff' limit 1)
    ) order by o.created_at desc), '[]'::jsonb)
  from (select * from public.orders where auth.uid() is not null and account_id = auth.uid() order by created_at desc limit 100) o;
$$;

-- ---------- notifications ----------
create table if not exists public.customer_notifications (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.customer_profiles(id),   -- null = everyone
  kind text not null default 'broadcast' check (kind in ('broadcast','direct','order')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 1000),
  link text check (link is null or char_length(link) <= 500),
  image_url text check (image_url is null or char_length(image_url) <= 1000),
  order_id uuid,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists customer_notifications_account_idx on public.customer_notifications(account_id, created_at desc);
alter table public.customer_notifications enable row level security;
create policy customer_notifications_read on public.customer_notifications for select using (account_id is null or account_id = auth.uid() or public.is_staff());
create policy customer_notifications_staff_write on public.customer_notifications for all
  using (public.has_any_role(array['owner','admin','dispatcher']))
  with check (public.has_any_role(array['owner','admin','dispatcher']));

create or replace function public.tg_order_notify() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_title text;
begin
  if new.account_id is null or new.status is not distinct from old.status then return new; end if;
  v_title := case new.status
    when 'confirmed' then 'تأكد طلبك ✅'
    when 'picking_up' then 'المندوب بالطريق للاستلام 🛵'
    when 'picked_up' then 'استلمنا طلبك 📦'
    when 'in_transit' then 'طلبك بالطريق إلك 🛵'
    when 'delivered' then 'وصل طلبك 🎉'
    when 'rejected' then 'ما قدرنا ناخد طلبك'
    when 'cancelled' then 'انلغى طلبك'
    else null end;
  if v_title is not null then
    insert into public.customer_notifications(account_id, kind, title, body, link, order_id)
    values (new.account_id, 'order', v_title, 'طلب رقم ' || new.ref, '/my-orders', new.id);
  end if;
  return new;
end $$;
create or replace trigger orders_notify_status after update of status on public.orders
  for each row execute function public.tg_order_notify();

-- ---------- banners & offers ----------
create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('banner','offer')),
  title text not null default '' check (char_length(title) <= 120),
  subtitle text not null default '' check (char_length(subtitle) <= 500),
  image_url text not null default '' check (char_length(image_url) <= 1000),
  link_url text check (link_url is null or char_length(link_url) <= 500),
  place_id uuid,
  price_text text check (price_text is null or char_length(price_text) <= 60),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists promotions_kind_idx on public.promotions(kind, sort_order);
alter table public.promotions enable row level security;
create policy promotions_public_read on public.promotions for select using (
  (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())) or public.is_staff());
create policy promotions_staff_write on public.promotions for all
  using (public.has_any_role(array['owner','admin','dispatcher']))
  with check (public.has_any_role(array['owner','admin','dispatcher']));

-- ---------- public image bucket (staff upload) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy media_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.has_any_role(array['owner','admin','dispatcher']));
create policy media_staff_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.has_any_role(array['owner','admin','dispatcher']));
