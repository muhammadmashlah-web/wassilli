-- Admin-managed place categories (stores, labs, hospitals, …) and a Google
-- Maps link on each place. Public can read; only admins write.

create table if not exists public.place_categories (
  id text primary key default ('c_' || substr(md5(gen_random_uuid()::text), 1, 8)) check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  name text not null check (char_length(name) between 1 and 60),
  icon text not null default 'map-pin',
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists place_categories_sort_idx on public.place_categories(sort_order);

insert into public.place_categories(id, name, icon, sort_order) values
  ('shop', 'محل تجاري', 'store', 1),
  ('supermarket', 'سوبرماركت', 'shopping-cart', 2),
  ('restaurant', 'مطعم', 'utensils', 3),
  ('pharmacy', 'صيدلية', 'pill', 4),
  ('lab', 'مخبر تحاليل', 'flask', 5),
  ('hospital', 'مشفى', 'hospital', 6),
  ('clothing', 'ألبسة', 'shirt', 7),
  ('shein', 'مكتب شي إن', 'shopping-bag', 8),
  ('engineering', 'مكتب هندسي', 'building', 9),
  ('school', 'مدرسة', 'school', 10),
  ('landmark', 'معلم عام', 'landmark', 11),
  ('other', 'غير ذلك', 'map-pin', 12)
on conflict (id) do nothing;

-- places.category now points at the managed list instead of a fixed set
alter table public.places drop constraint if exists places_category_check;
alter table public.places add constraint places_category_fk foreign key (category) references public.place_categories(id) on update cascade;
alter table public.places add column if not exists maps_url text check (maps_url is null or char_length(maps_url) <= 2000);

alter table public.place_categories enable row level security;
create policy place_categories_public_read on public.place_categories for select using (true);
create policy place_categories_admin_insert on public.place_categories for insert with check (public.is_admin());
create policy place_categories_admin_update on public.place_categories for update using (public.is_admin()) with check (public.is_admin());
create policy place_categories_admin_remove on public.place_categories for delete using (public.is_admin());

create trigger set_updated_at before update on public.place_categories for each row execute function public.tg_set_updated_at();
create trigger audit_place_categories after insert or update or delete on public.place_categories for each row execute function public.tg_audit();
