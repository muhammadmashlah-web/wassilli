-- Merchants (المحلات والتجار) were private and never reached the customer
-- directory, so a newly added shop did not show in the customer app or its
-- search. Each merchant now keeps one linked row in public.places, kept in
-- sync by a trigger. Only public fields are copied (no phone, notes or rates).

alter table public.places add column if not exists merchant_id uuid unique references public.merchants(id);
alter table public.places add column if not exists listed boolean not null default true;
create index if not exists places_listed_idx on public.places(listed);

alter table public.merchants add column if not exists place_category text not null default 'shop'
  references public.place_categories(id) on update cascade;
alter table public.merchants add column if not exists listed boolean not null default true;

create or replace function public.tg_merchant_place() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into public.places(name_ar, category, address, neighborhood, lat, lng, verification, last_verified_at, merchant_id, listed)
  values (new.name, new.place_category, coalesce(new.address, ''), nullif(new.neighborhood, ''), new.lat, new.lng,
          'verified', now(), new.id, new.active and new.listed)
  on conflict (merchant_id) do update set
    name_ar = excluded.name_ar, category = excluded.category, address = excluded.address,
    neighborhood = excluded.neighborhood, lat = excluded.lat, lng = excluded.lng,
    listed = excluded.listed, updated_at = now();
  return new;
end $$;

create or replace trigger merchants_sync_place after insert or update on public.merchants
  for each row execute function public.tg_merchant_place();

-- backfill existing merchants
insert into public.places(name_ar, category, address, neighborhood, lat, lng, verification, last_verified_at, merchant_id, listed)
select name, place_category, coalesce(address, ''), nullif(neighborhood, ''), lat, lng, 'verified', now(), id, active and listed
from public.merchants
on conflict (merchant_id) do nothing;
