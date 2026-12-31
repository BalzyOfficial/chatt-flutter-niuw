-- Saluran, pencocokan kontak HP, dan notifikasi email. Hanya menambah objek baru; aman dijalankan ulang.
create schema if not exists private;

/* ---------- Saluran ---------- */
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 50),
  description text not null default '' check (length(description) <= 300),
  created_at timestamptz not null default now()
);
create table if not exists public.channel_followers (
  channel_id uuid not null references public.channels(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  primary key (channel_id, user_id)
);
create table if not exists public.channel_posts (
  id bigint generated always as identity primary key,
  channel_id uuid not null references public.channels(id) on delete cascade,
  body text not null default '' check (length(body) <= 4000),
  path text,
  created_at timestamptz not null default now(),
  check (path is not null or length(btrim(body)) > 0)
);
create index if not exists channel_posts_idx on public.channel_posts (channel_id, id desc);
create index if not exists channel_followers_user_idx on public.channel_followers (user_id);
create index if not exists channels_owner_idx on public.channels (owner);
alter table public.channels enable row level security;
alter table public.channel_followers enable row level security;
alter table public.channel_posts enable row level security;

create or replace function private.owns_channel(cid uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.channels where id = cid and owner = auth.uid()) $$;
grant usage on schema private to authenticated;
grant execute on function private.owns_channel(uuid) to authenticated;

drop policy if exists ch_read on public.channels;
create policy ch_read on public.channels for select to authenticated using (true);
drop policy if exists ch_add on public.channels;
create policy ch_add on public.channels for insert to authenticated with check (owner = auth.uid() and not public.is_banned() and public.is_open());
drop policy if exists ch_del on public.channels;
create policy ch_del on public.channels for delete to authenticated using (owner = auth.uid() or public.is_admin());

drop policy if exists cf_own on public.channel_followers;
create policy cf_own on public.channel_followers for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists cpost_read on public.channel_posts;
create policy cpost_read on public.channel_posts for select to authenticated using (true);
drop policy if exists cpost_add on public.channel_posts;
create policy cpost_add on public.channel_posts for insert to authenticated with check (
  private.owns_channel(channel_id) and not public.is_banned() and public.is_open()
  and (path is null or path like auth.uid()::text || '/channel/%'));
drop policy if exists cpost_del on public.channel_posts;
create policy cpost_del on public.channel_posts for delete to authenticated using (private.owns_channel(channel_id) or public.is_admin());

-- foto kiriman saluran boleh dilihat semua pengguna yang masuk
drop policy if exists f_channel on storage.objects;
create policy f_channel on storage.objects for select to authenticated using (
  bucket_id = 'media' and (storage.foldername(name))[2] = 'channel'
  and exists (select 1 from public.channel_posts p where p.path = objects.name));

-- daftar saluran beserta jumlah pengikut (tanpa membuka siapa saja pengikutnya)
create or replace function public.list_channels(q text default '')
returns table (id uuid, owner uuid, name text, description text, followers bigint, followed boolean, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.owner, c.name, c.description,
    (select count(*) from public.channel_followers f where f.channel_id = c.id),
    exists (select 1 from public.channel_followers f where f.channel_id = c.id and f.user_id = auth.uid()),
    (select max(p.created_at) from public.channel_posts p where p.channel_id = c.id)
  from public.channels c
  where auth.uid() is not null and (coalesce(q, '') = '' or strpos(lower(c.name), lower(q)) > 0)
  order by 6 desc, 5 desc, c.created_at desc limit 50
$$;
revoke execute on function public.list_channels(text) from public, anon;
grant execute on function public.list_channels(text) to authenticated;

/* ---------- Kontak HP ---------- */
-- Nomor belum diverifikasi OTP, jadi aplikasi menandainya "belum diverifikasi".
create table if not exists public.phones (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  phone text not null check (phone ~ '^[0-9]{8,15}$')
);
create index if not exists phones_phone_idx on public.phones (phone);
alter table public.phones enable row level security;
drop policy if exists ph_own on public.phones;
create policy ph_own on public.phones for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- batas harian supaya nomor pengguna tidak bisa disisir
create table if not exists private.contact_lookups (
  user_id uuid not null, day date not null default current_date, total int not null default 0,
  primary key (user_id, day)
);
create or replace function public.find_contacts(numbers text[])
returns table (user_id uuid, phone text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare jumlah int := coalesce(array_length(numbers, 1), 0); hari int;
begin
  if auth.uid() is null then raise exception 'harus masuk'; end if;
  if jumlah > 2000 then raise exception 'terlalu banyak nomor'; end if;
  insert into private.contact_lookups as l (user_id, total) values (auth.uid(), jumlah)
    on conflict (user_id, day) do update set total = l.total + excluded.total returning total into hari;
  if hari > 6000 then raise exception 'batas pencarian hari ini sudah habis'; end if;
  return query select p.user_id, p.phone from public.phones p
    where p.phone = any(numbers) and p.user_id <> auth.uid() and not private.is_blocked(p.user_id, auth.uid());
end $$;
revoke execute on function public.find_contacts(text[]) from public, anon;
grant execute on function public.find_contacts(text[]) to authenticated;

/* ---------- Notifikasi email ---------- */
-- Kedua tabel hanya dipakai fungsi server (service_role): RLS aktif tanpa kebijakan.
create table if not exists public.known_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (length(device_id) between 8 and 64),
  name text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, device_id)
);
create table if not exists public.email_log (
  id bigint generated always as identity primary key,
  email_hash text not null,
  sent_at timestamptz not null default now()
);
create index if not exists email_log_idx on public.email_log (email_hash, sent_at);
alter table public.known_devices enable row level security;
alter table public.email_log enable row level security;

create or replace function public.email_registered(e text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from auth.users where lower(email) = lower(e) and email_confirmed_at is not null) $$;
revoke execute on function public.email_registered(text) from public, anon, authenticated;
grant execute on function public.email_registered(text) to service_role;
