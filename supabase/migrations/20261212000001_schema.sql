-- =====================================================================
-- Wassilli (وصّللي) — core schema
-- PostgreSQL 15+ / Supabase. UUID keys, FK constraints, timestamps.
-- Designed for 1 courier today, many couriers / cities later.
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- helpers ----------
create or replace function public.tg_set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- identity & roles ----------
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','dispatcher','courier','merchant','customer')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- ---------- fleet ----------
create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  phone text not null default '',
  vehicle text not null default 'موتور',
  availability text not null default 'offline' check (availability in ('available','busy','offline')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index drivers_user_idx on public.drivers(user_id);

-- ---------- customers (guests; no account required) ----------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^[0-9]{10,15}$'),
  name text not null default '',
  last_order_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- directory ----------
create table public.places (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null check (char_length(name_ar) between 1 and 120),
  name_en text,
  category text not null default 'other' check (category in
    ('hospital','lab','pharmacy','restaurant','clothing','shein','supermarket','shop','engineering','school','landmark','other')),
  address text not null default '',
  neighborhood text,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  phone text,
  opening_hours text,
  verification text not null default 'unverified' check (verification in ('unverified','verified','demo')),
  last_verified_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index places_category_idx on public.places(category);
create index places_name_idx on public.places using gin (to_tsvector('simple', name_ar || ' ' || coalesce(name_en,'')));

create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  public_id text not null unique default encode(gen_random_bytes(9), 'hex'),
  name text not null check (char_length(name) between 1 and 120),
  contact_person text not null default '',
  phone text not null default '',
  address text not null default '',
  neighborhood text not null default '',
  lat double precision,
  lng double precision,
  default_place_id uuid references public.places(id) on delete set null,
  agreed_rate numeric(14,2) check (agreed_rate is null or agreed_rate >= 0),
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- catalogue & config ----------
create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  description text,
  icon text not null default 'package',
  kind text not null default 'parcel' check (kind in ('parcel','shop','shein','documents','medical','purchases','scheduled','custom')),
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_categories_sort_idx on public.service_categories(sort_order);

create table public.service_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null default 'إدلب',
  center_lat double precision,
  center_lng double precision,
  radius_km numeric(6,2),
  polygon jsonb, -- optional GeoJSON polygon for future precise zones
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pricing_rules (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('base','per_km','zone','urgency','waiting_per_min','return_trip_pct','merchant')),
  amount numeric(14,2) not null check (amount >= 0),
  zone_id uuid references public.service_zones(id) on delete cascade,
  merchant_id uuid references public.merchants(id) on delete cascade,
  currency text not null default 'SYP',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.business_settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- orders ----------
create sequence public.order_ref_seq start 1;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('WS-' || lpad(nextval('public.order_ref_seq')::text, 6, '0')),
  category_id uuid references public.service_categories(id) on delete set null,
  category_name text not null,
  category_kind text not null default 'parcel',
  custom_request text,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  customer_phone text not null check (customer_phone ~ '^[0-9]{10,15}$'),
  merchant_id uuid references public.merchants(id) on delete set null,
  schedule_mode text not null default 'asap' check (schedule_mode in ('asap','scheduled')),
  schedule_date date,
  earliest_time text,
  latest_time text,
  deadline_time text,
  pickup_start timestamptz,
  pickup_end timestamptz,
  deadline_at timestamptz,
  details jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','confirmed','picking_up','picked_up','in_transit','delivered','rejected','cancelled')),
  fee numeric(14,2) check (fee is null or fee >= 0),
  fee_paid boolean not null default false,
  collected_cash boolean not null default false,
  currency text not null default 'ل.س',
  driver_id uuid references public.drivers(id) on delete set null,
  whatsapp_opened_at timestamptz,
  cancel_reason text,
  access_token_hash text not null,      -- sha256 of the guest's secret token
  idempotency_key text not null unique, -- prevents duplicate submissions
  client_ip text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schedule_window check (
    schedule_mode = 'asap' or (pickup_start is not null and pickup_end is not null and pickup_end > pickup_start
      and (deadline_at is null or deadline_at > pickup_end)))
);
create index orders_status_idx on public.orders(status);
create index orders_created_idx on public.orders(created_at desc);
create index orders_pickup_start_idx on public.orders(pickup_start) where schedule_mode = 'scheduled';
create index orders_driver_idx on public.orders(driver_id);
create index orders_merchant_idx on public.orders(merchant_id);
create index orders_token_idx on public.orders(access_token_hash);
create index orders_customer_phone_idx on public.orders(customer_phone);

create table public.order_stops (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  seq int not null,
  kind text not null check (kind in ('pickup','dropoff')),
  name text not null default '',
  phone text not null default '',
  neighborhood text not null default '',
  street text not null default '',
  details text not null default '',
  lat double precision,
  lng double precision,
  place_id uuid references public.places(id) on delete set null,
  instructions text,
  completed_at timestamptz,
  unique (order_id, seq)
);
create index order_stops_order_idx on public.order_stops(order_id);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  note text,
  actor uuid references auth.users(id),
  actor_label text,
  at timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history(order_id, at);

create table public.driver_assignments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  assigned_by uuid references auth.users(id),
  assigned_at timestamptz not null default now(),
  unassigned_at timestamptz
);
create index driver_assignments_driver_idx on public.driver_assignments(driver_id, assigned_at desc);

-- Scheduling view (one row per scheduled order) used by the calendar.
create view public.delivery_schedules with (security_invoker = true) as
  select o.id as order_id, o.ref, o.driver_id, o.status, o.pickup_start, o.pickup_end, o.deadline_at,
         coalesce(o.deadline_at, o.pickup_end + interval '45 minutes') as busy_until
  from public.orders o where o.schedule_mode = 'scheduled';

-- ---------- money ----------
-- payments: money IN related to orders. cod_collected is held for a
-- merchant and is NOT revenue; customer_purchase is money the courier
-- advanced (a receivable).
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  merchant_id uuid references public.merchants(id) on delete set null,
  kind text not null check (kind in ('delivery_fee','other_income','cod_collected','customer_purchase','purchase_reimbursed')),
  amount numeric(14,2) not null check (amount > 0),
  method text not null default 'cash',
  occurred_at timestamptz not null default now(),
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index payments_occurred_idx on public.payments(occurred_at);

create table public.merchant_settlements (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('fuel','maintenance','phone','other')),
  amount numeric(14,2) not null check (amount > 0),
  driver_id uuid references public.drivers(id) on delete set null,
  occurred_at timestamptz not null default now(),
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index expenses_occurred_idx on public.expenses(occurred_at);

-- Unified ledger read model for the finance screen.
create view public.ledger_entries with (security_invoker = true) as
  select 'payments' as source, p.id, p.kind as type, p.amount, p.occurred_at as date, p.order_id,
         o.ref as order_ref, p.merchant_id, p.note, p.created_at
    from public.payments p left join public.orders o on o.id = p.order_id
  union all
  select 'merchant_settlements', s.id, 'cod_settled', s.amount, s.occurred_at, null, null, s.merchant_id, s.note, s.created_at
    from public.merchant_settlements s
  union all
  select 'expenses', e.id, case when e.category = 'fuel' then 'fuel' else 'expense' end, e.amount, e.occurred_at,
         null, null, null, e.note, e.created_at
    from public.expenses e;

-- ---------- notifications & audit ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('whatsapp_click','whatsapp_api','sms','push','email')),
  recipient text not null,
  order_id uuid references public.orders(id) on delete cascade,
  template text,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','sent','failed','draft')),
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor uuid,
  actor_label text,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb
);
create index audit_logs_at_idx on public.audit_logs(at desc);

create table public.rate_limits (
  bucket text not null,
  at timestamptz not null default now()
);
create index rate_limits_bucket_idx on public.rate_limits(bucket, at);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['users','drivers','customers','places','merchants','service_categories','service_zones','pricing_rules','orders']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.tg_set_updated_at()', t);
  end loop;
end $$;
