-- Security & workflow tests for the database layer. Run after migrations + seed:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/security_test.sql
\set ON_ERROR_STOP 1
do $$ begin raise notice 'running security tests'; end $$;

-- staff account
insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'owner@test');
insert into auth.users values ('00000000-0000-0000-0000-000000000002', 'stranger@test');

-- 1) guest creates an order through the RPC
set role anon;
select set_config('request.jwt.claim.sub', '', false);
create temp table t_res as select public.create_guest_order(jsonb_build_object(
  'idempotencyKey', 'key-aaaaaaaaaaaaaaaaaaaa',
  'categoryId', null, 'customRequest', 'جيبلي مفتاح',
  'pickup', jsonb_build_object('neighborhood', 'الحي الشمالي', 'street', 'جنب الجامع'),
  'dropoff', jsonb_build_object('name', 'سارة', 'phone', '963933000002', 'neighborhood', 'حي القصور'),
  'schedule', jsonb_build_object('mode', 'asap'),
  'details', jsonb_build_object('description', 'مفتاح', 'size', 'small', 'fragile', false, 'feePayer', 'sender'),
  'customer', jsonb_build_object('name', 'محمد', 'phone', '0933123456')
)) as r;
reset role;
do $$ declare r jsonb; begin
  select t_res.r into r from t_res;
  assert r->>'ref' ~ '^WS-[0-9]{6}$', 'ref format';
  assert length(r->>'accessToken') > 20, 'token returned';
  raise notice 'PASS guest order created %', r->>'ref';
end $$;

-- 2) duplicate submission returns same order
set role anon;
do $$ declare r jsonb; begin
  r := public.create_guest_order(jsonb_build_object('idempotencyKey', 'key-aaaaaaaaaaaaaaaaaaaa', 'customer', jsonb_build_object('phone','0933123456','name','x')));
  assert (r->>'duplicate')::boolean, 'duplicate flagged';
  raise notice 'PASS idempotent duplicate';
end $$;

-- 3) anon cannot read orders table directly
do $$ begin
  begin perform * from public.orders; raise exception 'anon could read orders';
  exception when insufficient_privilege then raise notice 'PASS anon blocked from orders table'; end;
end $$;

-- 4) anon cannot insert directly
do $$ begin
  begin insert into public.orders(category_name, customer_name, customer_phone, access_token_hash, idempotency_key) values ('x','x','963933123456','x','y');
    raise exception 'anon could insert';
  exception when insufficient_privilege then raise notice 'PASS anon blocked from direct insert'; end;
end $$;

-- 5) guest reads only with own token
do $$ declare tok text; n int; begin
  select (r->>'accessToken') into tok from t_res;
  select jsonb_array_length(public.get_guest_orders(array[tok])) into n; assert n = 1, 'own order visible';
  select jsonb_array_length(public.get_guest_orders(array['wrong-token'])) into n; assert n = 0, 'other tokens see nothing';
  raise notice 'PASS guest isolation by token';
end $$;

-- 6) invalid schedule rejected
do $$ begin
  begin perform public.create_guest_order(jsonb_build_object('idempotencyKey','key-bbbbbbbbbbbbbbbbbbbb',
    'customRequest','x y z','pickup', jsonb_build_object('neighborhood','حي'),
    'dropoff', jsonb_build_object('name','سارة','phone','963933000002','neighborhood','حي'),
    'schedule', jsonb_build_object('mode','scheduled','date','2020-01-01','earliest','10:00','latest','11:00'),
    'details', jsonb_build_object('description','شي'), 'customer', jsonb_build_object('name','محمد','phone','0933123456')));
    raise exception 'past schedule accepted';
  exception when sqlstate '22023' then raise notice 'PASS past schedule rejected'; end;
end $$;

-- 7) anon cannot change status via RPC
do $$ begin
  begin perform public.set_order_status((select (r->>'id')::uuid from t_res), 'confirmed', null); raise exception 'anon changed status';
  exception when insufficient_privilege then raise notice 'PASS anon cannot call staff RPC'; end;
end $$;
reset role;

-- 8) first signed-in user claims owner; a second user cannot
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ begin assert public.claim_first_owner(), 'owner claimed'; raise notice 'PASS first owner bootstrap'; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
do $$ declare n int; begin
  assert not public.claim_first_owner(), 'second claim refused';
  select count(*) into n from public.orders; assert n = 0, 'non-staff sees no orders';
  raise notice 'PASS non-staff authenticated user sees no orders';
end $$;

-- 9) staff workflow: fee, transitions, invalid jump, delivered, paid -> payment
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ declare oid uuid; n int; begin
  select id into oid from public.orders limit 1;
  assert oid is not null, 'staff can see orders';
  update public.orders set fee = 15000 where id = oid;
  perform public.set_order_status(oid, 'confirmed', null);
  begin perform public.set_order_status(oid, 'delivered', null); raise exception 'skip allowed';
  exception when sqlstate '22023' then null; end;
  perform public.set_order_status(oid, 'picking_up', null);
  perform public.set_order_status(oid, 'picked_up', null);
  perform public.set_order_status(oid, 'in_transit', null);
  perform public.set_order_status(oid, 'delivered', null);
  perform public.mark_fee_paid(oid);
  perform public.mark_fee_paid(oid); -- idempotent
  select count(*) into n from public.payments where order_id = oid and kind = 'delivery_fee'; assert n = 1, 'one payment';
  select count(*) into n from public.order_status_history where order_id = oid; assert n = 6, 'history rows ' || n;
  begin update public.orders set fee = 1 where id = oid; raise exception 'fee changed after paid';
  exception when sqlstate '22023' then null; end;
  begin update public.orders set customer_phone = '963900000000' where id = oid; raise exception 'identity column writable';
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.ledger_entries where type = 'delivery_fee'; assert n = 1, 'ledger view';
  select count(*) into n from public.audit_logs; assert n > 0, 'audit rows';
  raise notice 'PASS courier workflow, payment, history, audit';
end $$;

-- 10) settings readable publicly, writable only by admin
reset role;
set role anon;
do $$ declare n int; begin
  select count(*) into n from public.business_settings; assert n = 1, 'public settings';
  begin update public.business_settings set data = '{}' where id = 1;
    get diagnostics n = row_count; assert n = 0, 'anon updated settings';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS settings public read / no anon write';
  assert (public.get_service_status()->>'availability') is not null, 'service status';
  raise notice 'PASS service status RPC';
end $$;
reset role;
do $$ begin raise notice 'ALL DATABASE TESTS PASSED'; end $$;
