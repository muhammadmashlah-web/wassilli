-- =====================================================================
-- Business logic in the database (server-side validation & workflows)
-- =====================================================================

-- ---------- status workflow ----------
create or replace function public.order_transition_allowed(p_from text, p_to text) returns boolean
language sql immutable as $$
  select case p_from
    when 'pending'    then p_to in ('confirmed','rejected','cancelled')
    when 'confirmed'  then p_to in ('picking_up','cancelled')
    when 'picking_up' then p_to in ('picked_up','cancelled')
    when 'picked_up'  then p_to in ('in_transit','cancelled')
    when 'in_transit' then p_to in ('delivered','cancelled')
    else false end;
$$;

create or replace function public.tg_orders_guard() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history(order_id, status, actor_label) values (new.id, new.status, 'customer');
    return new;
  end if;
  if new.status <> old.status then
    if not public.order_transition_allowed(old.status, new.status) then
      raise exception 'invalid status transition % -> %', old.status, new.status using errcode = '22023';
    end if;
    insert into public.order_status_history(order_id, status, note, actor)
      values (new.id, new.status, nullif(current_setting('wassilli.status_note', true), ''), auth.uid());
    insert into public.audit_logs(actor, action, entity, entity_id) values (auth.uid(), 'status:' || new.status, 'order', new.id::text);
  end if;
  if new.fee is distinct from old.fee then
    if old.fee_paid then raise exception 'fee already paid' using errcode = '22023'; end if;
    insert into public.audit_logs(actor, action, entity, entity_id, details)
      values (auth.uid(), 'set_fee', 'order', new.id::text, jsonb_build_object('old', old.fee, 'new', new.fee));
  end if;
  if new.driver_id is distinct from old.driver_id and new.driver_id is not null then
    insert into public.driver_assignments(order_id, driver_id, assigned_by) values (new.id, new.driver_id, auth.uid());
  end if;
  return new;
end $$;

create trigger orders_guard after insert on public.orders for each row execute function public.tg_orders_guard();
create trigger orders_guard_upd before update on public.orders for each row execute function public.tg_orders_guard();

-- generic audit for admin-managed tables
create or replace function public.tg_audit() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into public.audit_logs(actor, action, entity, entity_id)
  values (auth.uid(), lower(tg_op), tg_table_name, coalesce(case when tg_op = 'DELETE' then to_jsonb(old)->>'id' else to_jsonb(new)->>'id' end, case when tg_op = 'DELETE' then to_jsonb(old)->>'user_id' else to_jsonb(new)->>'user_id' end, ''));
  return coalesce(new, old);
end $$;
create trigger audit_settings after insert or update or delete on public.business_settings for each row execute function public.tg_audit();
create trigger audit_categories after insert or update or delete on public.service_categories for each row execute function public.tg_audit();
create trigger audit_merchants after insert or update or delete on public.merchants for each row execute function public.tg_audit();
create trigger audit_places after insert or update or delete on public.places for each row execute function public.tg_audit();
create trigger audit_roles after insert or update or delete on public.user_roles for each row execute function public.tg_audit();
create trigger audit_payments after insert or delete on public.payments for each row execute function public.tg_audit();
create trigger audit_expenses after insert or delete on public.expenses for each row execute function public.tg_audit();

-- ---------- staff RPCs ----------
create or replace function public.set_order_status(p_order uuid, p_status text, p_note text default null)
returns void language plpgsql security invoker set search_path = public, extensions as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform set_config('wassilli.status_note', coalesce(p_note, ''), true);
  update public.orders set status = p_status,
         cancel_reason = case when p_status in ('cancelled','rejected') then p_note else cancel_reason end
   where id = p_order;
  if not found then raise exception 'order not found'; end if;
end $$;

create or replace function public.mark_fee_paid(p_order uuid) returns void
language plpgsql security invoker set search_path = public, extensions as $$
declare o public.orders;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'order not found'; end if;
  if o.fee is null then raise exception 'fee not set'; end if;
  if o.fee_paid then return; end if;
  update public.orders set fee_paid = true where id = p_order;
  insert into public.payments(order_id, merchant_id, kind, amount, created_by) values (o.id, o.merchant_id, 'delivery_fee', o.fee, auth.uid());
end $$;

create or replace function public.mark_cash_collected(p_order uuid) returns void
language plpgsql security invoker set search_path = public, extensions as $$
declare o public.orders; amt numeric;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  amt := nullif(o.details->>'collectAmount', '')::numeric;
  if amt is null or amt <= 0 then raise exception 'no collection amount'; end if;
  if o.collected_cash then return; end if;
  update public.orders set collected_cash = true where id = p_order;
  insert into public.payments(order_id, merchant_id, kind, amount, note, created_by) values (o.id, o.merchant_id, 'cod_collected', amt, 'تحصيل عند التسليم', auth.uid());
end $$;

create or replace function public.set_driver_availability(p_driver uuid, p_availability text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not (public.is_admin() or exists (select 1 from public.drivers where id = p_driver and user_id = auth.uid())
          or (public.is_staff() and (select count(*) from public.drivers where active) = 1)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.drivers set availability = p_availability where id = p_driver;
end $$;

-- One-time bootstrap: the first signed-in user becomes owner+courier if no owner exists.
-- Disable public sign-ups in Supabase Auth so only invited accounts can sign in.
create or replace function public.claim_first_owner() returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from public.user_roles where role = 'owner') then return false; end if;
  insert into public.user_roles(user_id, role) values (auth.uid(), 'owner'), (auth.uid(), 'courier') on conflict do nothing;
  insert into public.users(id, display_name) values (auth.uid(), 'صاحب الشغل') on conflict do nothing;
  insert into public.drivers(user_id, name, availability) values (auth.uid(), 'المندوب', 'offline');
  return true;
end $$;

-- ---------- public (guest) RPCs ----------
create or replace function public.get_service_status() returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare s jsonb; h jsonb; local_ts timestamp; dow int; mins int; o int; c int; is_open boolean := false; avail text := 'unknown';
begin
  select data into s from public.business_settings where id = 1;
  local_ts := now() at time zone 'Asia/Damascus';
  dow := extract(dow from local_ts)::int;
  mins := extract(hour from local_ts)::int * 60 + extract(minute from local_ts)::int;
  h := s->'hours'->(dow::text);
  if h is not null and jsonb_typeof(h) = 'object' then
    o := split_part(h->>'open', ':', 1)::int * 60 + split_part(h->>'open', ':', 2)::int;
    c := split_part(h->>'close', ':', 1)::int * 60 + split_part(h->>'close', ':', 2)::int;
    is_open := case when c > o then mins >= o and mins < c else mins >= o or mins < c end;
  end if;
  if not is_open then avail := 'closed';
  elsif exists (select 1 from public.drivers where active and availability = 'available') then avail := 'available';
  elsif exists (select 1 from public.drivers where active and availability = 'busy') then avail := 'busy';
  elsif exists (select 1 from public.drivers where active) then avail := 'offline';
  end if;
  return jsonb_build_object('open', is_open, 'availability', avail,
    'acceptsScheduled', coalesce((s->>'allowScheduledWhileBusy')::boolean, true) or avail = 'available');
end $$;

create or replace function public.get_public_merchant(p_public_id text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('publicId', m.public_id, 'name', m.name,
           'pickupSummary', concat_ws('، ', nullif(m.neighborhood, ''), nullif(m.address, '')),
           'hasLocation', m.lat is not null)
    from public.merchants m where m.public_id = p_public_id and m.active;
$$;

create or replace function public._clean(t text, maxlen int) returns text language sql immutable as $$
  select left(btrim(coalesce(t, '')), maxlen);
$$;

create or replace function public._phone_ok(p text) returns boolean language sql immutable as $$
  select p ~ '^[0-9]{10,15}$';
$$;

/**
 * Create a guest order. Validates everything server-side, rate-limits,
 * de-duplicates by idempotency key and returns a one-time secret token
 * that the device keeps to read its own orders later.
 */
create or replace function public.create_guest_order(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_existing public.orders;
  v_cat public.service_categories;
  v_merchant public.merchants;
  v_settings jsonb;
  v_token text := encode(gen_random_bytes(24), 'base64');
  v_ip text := split_part(coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1);
  v_phone text := regexp_replace(coalesce(p#>>'{customer,phone}', ''), '[^0-9]', '', 'g');
  v_name text := public._clean(p#>>'{customer,name}', 80);
  v_drop jsonb := p->'dropoff';
  v_pick jsonb := p->'pickup';
  v_sched jsonb := p->'schedule';
  v_det jsonb := coalesce(p->'details', '{}'::jsonb);
  v_mode text := coalesce(p#>>'{schedule,mode}', 'asap');
  v_start timestamptz; v_end timestamptz; v_deadline timestamptz;
  v_customer uuid; v_order public.orders; v_driver uuid; v_kind text; v_catname text;
begin
  v_token := translate(v_token, '+/=', '-_');
  if coalesce(p->>'website', '') <> '' then raise exception 'spam' using errcode = '22023'; end if;
  if char_length(coalesce(p->>'idempotencyKey', '')) < 16 then raise exception 'missing idempotency key' using errcode = '22023'; end if;

  select * into v_existing from public.orders where idempotency_key = p->>'idempotencyKey';
  if v_existing.id is not null then
    return jsonb_build_object('id', v_existing.id, 'ref', v_existing.ref, 'accessToken', '', 'duplicate', true);
  end if;

  -- rate limiting (per phone and per IP)
  delete from public.rate_limits where at < now() - interval '1 hour';
  if (select count(*) from public.rate_limits where bucket = 'phone:' || v_phone) >= 5
     or (v_ip <> '' and (select count(*) from public.rate_limits where bucket = 'ip:' || v_ip) >= 20) then
    raise exception 'rate_limited' using errcode = 'P0429';
  end if;

  if not public._phone_ok(v_phone) then raise exception 'invalid customer phone' using errcode = '22023'; end if;
  if char_length(v_name) < 2 then raise exception 'invalid customer name' using errcode = '22023'; end if;
  if char_length(public._clean(v_drop->>'name', 80)) < 2 then raise exception 'invalid recipient name' using errcode = '22023'; end if;
  if not public._phone_ok(regexp_replace(coalesce(v_drop->>'phone', ''), '[^0-9]', '', 'g')) then raise exception 'invalid recipient phone' using errcode = '22023'; end if;
  if char_length(public._clean(v_det->>'description', 500)) < 3 then raise exception 'invalid description' using errcode = '22023'; end if;
  if coalesce((v_det->>'weightKg')::numeric, 1) not between 0.01 and 30 then raise exception 'invalid weight' using errcode = '22023'; end if;

  if p->>'categoryId' is not null then
    select * into v_cat from public.service_categories where id = (p->>'categoryId')::uuid and active;
    if v_cat.id is null then raise exception 'category unavailable' using errcode = '22023'; end if;
    v_kind := v_cat.kind; v_catname := v_cat.name;
  else
    if char_length(public._clean(p->>'customRequest', 200)) < 3 then raise exception 'custom request required' using errcode = '22023'; end if;
    v_kind := 'custom'; v_catname := 'طلب خاص';
  end if;
  if v_kind = 'medical' and coalesce((v_det->>'medicalConfirmed')::boolean, false) = false then
    raise exception 'medical confirmation required' using errcode = '22023';
  end if;

  if p->>'merchantPublicId' is not null then
    select * into v_merchant from public.merchants where public_id = p->>'merchantPublicId' and active;
  end if;
  if v_merchant.id is null and (v_pick->>'lat') is null and char_length(public._clean(v_pick->>'neighborhood', 80) || public._clean(v_pick->>'street', 120) || public._clean(v_pick->>'details', 300)) < 2 then
    raise exception 'pickup location required' using errcode = '22023';
  end if;
  if (v_drop->>'lat') is null and char_length(public._clean(v_drop->>'neighborhood', 80) || public._clean(v_drop->>'street', 120) || public._clean(v_drop->>'details', 300)) < 2 then
    raise exception 'dropoff location required' using errcode = '22023';
  end if;

  if v_mode = 'scheduled' then
    -- recompute instants from business-local wall clock (never trust client instants)
    v_start := ((v_sched->>'date') || ' ' || (v_sched->>'earliest'))::timestamp at time zone 'Asia/Damascus';
    v_end   := ((v_sched->>'date') || ' ' || (v_sched->>'latest'))::timestamp at time zone 'Asia/Damascus';
    if nullif(v_sched->>'deadline', '') is not null then
      v_deadline := ((v_sched->>'date') || ' ' || (v_sched->>'deadline'))::timestamp at time zone 'Asia/Damascus';
    end if;
    if v_start < now() + interval '10 minutes' then raise exception 'pickup time in the past' using errcode = '22023'; end if;
    if v_end <= v_start then raise exception 'invalid pickup window' using errcode = '22023'; end if;
    if v_deadline is not null and v_deadline <= v_end then raise exception 'invalid deadline' using errcode = '22023'; end if;
    if v_start > now() + interval '31 days' then raise exception 'too far in future' using errcode = '22023'; end if;
  end if;

  select data into v_settings from public.business_settings where id = 1;

  insert into public.customers(phone, name, last_order_at) values (v_phone, v_name, now())
    on conflict (phone) do update set name = excluded.name, last_order_at = now()
    returning id into v_customer;

  select id into v_driver from public.drivers where active order by created_at limit 1; -- single-courier default

  insert into public.orders(category_id, category_name, category_kind, custom_request, customer_id, customer_name, customer_phone,
     merchant_id, schedule_mode, schedule_date, earliest_time, latest_time, deadline_time, pickup_start, pickup_end, deadline_at,
     details, currency, driver_id, access_token_hash, idempotency_key, client_ip)
  values (v_cat.id, v_catname, v_kind, nullif(public._clean(p->>'customRequest', 200), ''), v_customer, v_name, v_phone,
     v_merchant.id, v_mode,
     case when v_mode = 'scheduled' then (v_sched->>'date')::date end,
     case when v_mode = 'scheduled' then v_sched->>'earliest' end,
     case when v_mode = 'scheduled' then v_sched->>'latest' end,
     case when v_mode = 'scheduled' then nullif(v_sched->>'deadline', '') end,
     v_start, v_end, v_deadline,
     jsonb_strip_nulls(jsonb_build_object(
       'description', public._clean(v_det->>'description', 500), 'size', coalesce(v_det->>'size', 'small'),
       'weightKg', (v_det->>'weightKg')::numeric, 'fragile', coalesce((v_det->>'fragile')::boolean, false),
       'handling', public._clean(v_det->>'handling', 300), 'collectAmount', (v_det->>'collectAmount')::numeric,
       'purchaseAmount', (v_det->>'purchaseAmount')::numeric, 'storeName', public._clean(v_det->>'storeName', 120),
       'sheinCode', public._clean(v_det->>'sheinCode', 60), 'sealed', (v_det->>'sealed')::boolean,
       'medicalConfirmed', (v_det->>'medicalConfirmed')::boolean, 'feePayer', coalesce(v_det->>'feePayer', 'sender'),
       'notes', public._clean(v_det->>'notes', 500))),
     coalesce(v_settings#>>'{currency,label}', 'ل.س'), v_driver,
     encode(digest(v_token, 'sha256'), 'hex'), p->>'idempotencyKey', nullif(v_ip, ''))
  returning * into v_order;

  insert into public.order_stops(order_id, seq, kind, name, phone, neighborhood, street, details, lat, lng, place_id, instructions)
  values
   (v_order.id, 1, 'pickup',
    coalesce(v_merchant.name, public._clean(v_pick->>'name', 80)),
    coalesce(v_merchant.phone, regexp_replace(coalesce(v_pick->>'phone', ''), '[^0-9]', '', 'g')),
    coalesce(v_merchant.neighborhood, public._clean(v_pick->>'neighborhood', 80)),
    case when v_merchant.id is null then public._clean(v_pick->>'street', 120) else '' end,
    coalesce(v_merchant.address, public._clean(v_pick->>'details', 300)),
    coalesce(v_merchant.lat, (v_pick->>'lat')::double precision), coalesce(v_merchant.lng, (v_pick->>'lng')::double precision),
    nullif(v_pick->>'placeId', '')::uuid, public._clean(v_pick->>'instructions', 300)),
   (v_order.id, 2, 'dropoff', public._clean(v_drop->>'name', 80), regexp_replace(coalesce(v_drop->>'phone', ''), '[^0-9]', '', 'g'),
    public._clean(v_drop->>'neighborhood', 80), public._clean(v_drop->>'street', 120), public._clean(v_drop->>'details', 300),
    (v_drop->>'lat')::double precision, (v_drop->>'lng')::double precision, nullif(v_drop->>'placeId', '')::uuid,
    public._clean(v_drop->>'instructions', 300));

  insert into public.rate_limits(bucket) values ('phone:' || v_phone);
  if v_ip <> '' then insert into public.rate_limits(bucket) values ('ip:' || v_ip); end if;

  return jsonb_build_object('id', v_order.id, 'ref', v_order.ref, 'accessToken', v_token, 'duplicate', false);
end $$;

-- Read only the orders whose secret token the device holds. Minimal fields.
create or replace function public.get_guest_orders(p_tokens text[]) returns jsonb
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
  from public.orders o
  where o.access_token_hash = any (select encode(digest(t, 'sha256'), 'hex') from unnest(p_tokens[1:50]) t);
$$;

create or replace function public.guest_mark_whatsapp(p_order uuid, p_token text) returns void
language sql volatile security definer set search_path = public, extensions as $$
  update public.orders set whatsapp_opened_at = coalesce(whatsapp_opened_at, now())
   where id = p_order and access_token_hash = encode(digest(p_token, 'sha256'), 'hex');
$$;

create or replace function public.guest_cancel_order(p_order uuid, p_token text) returns void
language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  perform set_config('wassilli.status_note', 'ألغاه الزبون', true);
  update public.orders set status = 'cancelled', cancel_reason = 'ألغاه الزبون'
   where id = p_order and access_token_hash = encode(digest(p_token, 'sha256'), 'hex') and status = 'pending';
  if not found then raise exception 'cannot cancel' using errcode = '22023'; end if;
end $$;

-- Lock down function execution
revoke execute on all functions in schema public from public, anon;
grant execute on function public.get_service_status(), public.get_public_merchant(text), public.create_guest_order(jsonb),
  public.get_guest_orders(text[]), public.guest_mark_whatsapp(uuid, text), public.guest_cancel_order(uuid, text)
  to anon, authenticated;
grant execute on function public.has_any_role(text[]), public.is_staff(), public.is_admin(), public.can_access_order(uuid),
  public.set_order_status(uuid, text, text), public.mark_fee_paid(uuid), public.mark_cash_collected(uuid),
  public.set_driver_availability(uuid, text), public.claim_first_owner(), public.order_transition_allowed(text, text),
  public._clean(text, int), public._phone_ok(text)
  to authenticated;
