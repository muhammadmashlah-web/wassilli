-- Marketplace: stores (merchants) with their own login, products, cart
-- orders with line items, and a merchant view of incoming orders.
--
-- Roles:
--   customer  sees listed stores and available products only (via RLS / RPCs)
--   merchant  manages its own store profile, products, and sees its orders
--   admin     (owner/admin/dispatcher) manages every store and product

-- ---------- stores ----------
alter table public.merchants add column if not exists owner_user_id uuid unique references auth.users(id);
alter table public.merchants add column if not exists description text not null default '' check (char_length(description) <= 1000);
alter table public.merchants add column if not exists logo_url text not null default '' check (char_length(logo_url) <= 1000);
alter table public.merchants add column if not exists cover_url text not null default '' check (char_length(cover_url) <= 1000);
alter table public.merchants add column if not exists is_open boolean not null default true;
alter table public.merchants add column if not exists login_phone text check (login_phone is null or login_phone ~ '^9639[0-9]{8}$');

create or replace function public.my_merchant_id() returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select id from public.merchants where owner_user_id = auth.uid() and auth.uid() is not null limit 1;
$$;

create or replace function public.can_manage_store(p_merchant uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select public.has_any_role(array['owner','admin','dispatcher'])
      or (auth.uid() is not null and exists (select 1 from public.merchants m where m.id = p_merchant and m.owner_user_id = auth.uid()));
$$;

-- a store owner can read and edit its own row (protected columns are kept by the guard below)
create policy merchants_owner_read on public.merchants for select using (owner_user_id = auth.uid());
create policy merchants_owner_write on public.merchants for update using (owner_user_id = auth.uid()) with check (owner_user_id = auth.uid());

create or replace function public.tg_merchant_owner_guard() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null or public.has_any_role(array['owner','admin','dispatcher']) then return new; end if;
  -- store owners may change only their public profile and open/closed state
  new.owner_user_id := old.owner_user_id;
  new.login_phone := old.login_phone;
  new.public_id := old.public_id;
  new.active := old.active;
  new.listed := old.listed;
  new.agreed_rate := old.agreed_rate;
  new.notes := old.notes;
  new.default_place_id := old.default_place_id;
  new.updated_at := now();
  return new;
end $$;
create or replace trigger merchants_owner_guard before update on public.merchants
  for each row execute function public.tg_merchant_owner_guard();

-- ---------- products ----------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id),
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  price numeric(14,2) not null default 0 check (price >= 0),
  image_url text not null default '' check (char_length(image_url) <= 1000),
  section text not null default '' check (char_length(section) <= 60),
  available boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_merchant_idx on public.products(merchant_id, sort_order);
alter table public.products enable row level security;
create policy products_read on public.products for select using (
  (available and exists (select 1 from public.merchants m where m.id = merchant_id and m.active and m.listed))
  or public.can_manage_store(merchant_id));
create policy products_manage on public.products for all
  using (public.can_manage_store(merchant_id)) with check (public.can_manage_store(merchant_id));
create trigger audit_products after insert or update or delete on public.products for each row execute function public.tg_audit();

-- ---------- public store listing (no private merchant fields) ----------
create or replace function public._store_json(m public.merchants) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('id', m.id, 'publicId', m.public_id, 'name', m.name, 'category', m.place_category,
    'description', m.description, 'logoUrl', m.logo_url, 'coverUrl', m.cover_url,
    'neighborhood', m.neighborhood, 'address', m.address, 'isOpen', m.is_open,
    'productCount', (select count(*) from public.products p where p.merchant_id = m.id and p.available));
$$;

create or replace function public.list_stores() returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(public._store_json(m) order by m.is_open desc, m.name), '[]'::jsonb)
    from public.merchants m where m.active and m.listed;
$$;

create or replace function public.get_store(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select public._store_json(m) from public.merchants m
   where m.id = p_id and ((m.active and m.listed) or public.can_manage_store(m.id));
$$;

-- ---------- cart orders ----------
alter table public.orders add column if not exists items_total numeric(14,2);
alter table public.orders add column if not exists merchant_state text check (merchant_state in ('new','accepted','ready','rejected'));

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  product_id uuid references public.products(id),
  name text not null,
  price numeric(14,2) not null,
  qty int not null check (qty between 1 and 99),
  created_at timestamptz not null default now()
);
create index if not exists order_items_order_idx on public.order_items(order_id);
alter table public.order_items enable row level security;
create policy order_items_staff_read on public.order_items for select using (public.is_staff());

/**
 * Order the contents of a cart from one store. Prices come from the
 * database, never from the client. The goods total is stored as cash the
 * courier collects for the store.
 */
create or replace function public.create_cart_order(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_store public.merchants;
  v_item jsonb;
  v_prod public.products;
  v_qty int;
  v_total numeric(14,2) := 0;
  v_lines text[] := '{}';
  v_items jsonb := '[]'::jsonb;
  v_res jsonb;
  v_order uuid;
  v_name text := public._clean(p#>>'{customer,name}', 80);
  v_phone text := regexp_replace(coalesce(p#>>'{customer,phone}', ''), '[^0-9]', '', 'g');
begin
  select * into v_store from public.merchants where id = nullif(p->>'storeId', '')::uuid and active and listed;
  if v_store.id is null then raise exception 'store unavailable' using errcode = '22023'; end if;
  if not v_store.is_open then raise exception 'store closed' using errcode = '22023'; end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') not between 1 and 50 then
    raise exception 'cart empty' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    v_qty := coalesce((v_item->>'qty')::int, 0);
    if v_qty not between 1 and 99 then raise exception 'invalid quantity' using errcode = '22023'; end if;
    select * into v_prod from public.products where id = nullif(v_item->>'productId', '')::uuid and merchant_id = v_store.id and available;
    if v_prod.id is null then raise exception 'product unavailable' using errcode = '22023'; end if;
    v_total := v_total + v_prod.price * v_qty;
    v_lines := v_lines || (v_prod.name || ' × ' || v_qty);
    v_items := v_items || jsonb_build_object('productId', v_prod.id, 'name', v_prod.name, 'price', v_prod.price, 'qty', v_qty);
  end loop;

  v_res := public.create_guest_order(jsonb_build_object(
    'idempotencyKey', p->>'idempotencyKey',
    'website', p->>'website',
    'categoryId', null,
    'customRequest', 'طلب من ' || v_store.name,
    'merchantPublicId', v_store.public_id,
    'pickup', '{}'::jsonb,
    'dropoff', coalesce(p->'dropoff', '{}'::jsonb) || jsonb_build_object('name', v_name, 'phone', v_phone),
    'schedule', jsonb_build_object('mode', 'asap'),
    'details', jsonb_build_object('description', left(array_to_string(v_lines, '، '), 500), 'size', 'small',
                 'fragile', false, 'feePayer', 'customer', 'collectAmount', v_total, 'storeName', v_store.name,
                 'notes', p->>'notes'),
    'customer', jsonb_build_object('name', v_name, 'phone', v_phone)));

  if coalesce((v_res->>'duplicate')::boolean, false) then return v_res; end if;
  v_order := (v_res->>'id')::uuid;

  update public.orders set category_name = 'طلب من متجر', category_kind = 'shop', merchant_state = 'new', items_total = v_total
   where id = v_order;
  insert into public.order_items(order_id, product_id, name, price, qty)
  select v_order, (x->>'productId')::uuid, x->>'name', (x->>'price')::numeric, (x->>'qty')::int
    from jsonb_array_elements(v_items) x;

  return v_res || jsonb_build_object('itemsTotal', v_total);
end $$;

-- ---------- merchant view of its orders ----------
create or replace function public.merchant_orders(p_merchant uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare v_id uuid := coalesce(p_merchant, public.my_merchant_id());
begin
  if v_id is null or not public.can_manage_store(v_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', o.id, 'ref', o.ref, 'createdAt', o.created_at, 'status', o.status, 'merchantState', o.merchant_state,
      'itemsTotal', o.items_total, 'currency', o.currency, 'customerName', o.customer_name,
      'notes', o.details->>'notes',
      'items', (select coalesce(jsonb_agg(jsonb_build_object('productId', i.product_id, 'name', i.name, 'price', i.price, 'qty', i.qty) order by i.created_at), '[]'::jsonb)
                  from public.order_items i where i.order_id = o.id)
    ) order by o.created_at desc), '[]'::jsonb)
    from (select * from public.orders where merchant_id = v_id and merchant_state is not null order by created_at desc limit 200) o);
end $$;

create or replace function public.merchant_set_state(p_order uuid, p_state text) returns void
language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_merchant uuid;
begin
  if p_state not in ('new','accepted','ready','rejected') then raise exception 'invalid state' using errcode = '22023'; end if;
  select merchant_id into v_merchant from public.orders where id = p_order and merchant_state is not null;
  if v_merchant is null or not public.can_manage_store(v_merchant) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.orders set merchant_state = p_state where id = p_order;
end $$;

-- ---------- images: store owners upload under m/<their user id>/ ----------
create policy media_merchant_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = 'm' and (storage.foldername(name))[2] = auth.uid()::text
              and exists (select 1 from public.merchants where owner_user_id = auth.uid()));

grant execute on function public.list_stores() to anon, authenticated;
grant execute on function public.get_store(uuid) to anon, authenticated;
grant execute on function public.create_cart_order(jsonb) to anon, authenticated;
grant execute on function public.merchant_orders(uuid) to authenticated;
grant execute on function public.merchant_set_state(uuid, text) to authenticated;
grant execute on function public.my_merchant_id() to authenticated;
grant execute on function public.can_manage_store(uuid) to anon, authenticated;
grant select, insert, update, delete on public.products to anon, authenticated;
grant select on public.order_items to authenticated;
