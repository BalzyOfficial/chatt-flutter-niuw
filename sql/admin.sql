-- Jalankan sekali, lalu daftarkan admin (ganti USERNAME_KAMU di baris paling bawah)
create table if not exists public.admins (user_id uuid primary key references public.profiles(id) on delete cascade);
create table if not exists public.banned (user_id uuid primary key references public.profiles(id) on delete cascade);
-- tanpa policy: tabel ini tidak bisa dibaca atau diubah langsung dari aplikasi
alter table public.admins enable row level security;
alter table public.banned enable row level security;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
create or replace function public.is_banned() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.banned where user_id = auth.uid()) $$;

create or replace function public.admin_stats() returns json language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'khusus admin'; end if;
  return json_build_object('users', (select count(*) from public.profiles), 'groups', (select count(*) from public.groups),
    'messages', (select count(*) from public.messages), 'stories', (select count(*) from public.stories where created_at > now() - interval '24 hours'));
end $$;
-- hanya angka dan username: admin tidak bisa membaca isi chat
create or replace function public.admin_users() returns table (id uuid, username text, messages bigint, banned boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'khusus admin'; end if;
  return query select p.id, p.username::text, (select count(*) from public.messages m where m.sender = p.id),
    exists (select 1 from public.banned b where b.user_id = p.id) from public.profiles p order by p.username;
end $$;
create or replace function public.admin_ban(uid uuid, ban boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'khusus admin'; end if;
  if exists (select 1 from public.admins where user_id = uid) then raise exception 'admin tidak bisa diblokir'; end if;
  if ban then insert into public.banned values (uid) on conflict do nothing;
  else delete from public.banned where user_id = uid; end if;
end $$;
revoke execute on function public.is_admin(), public.is_banned(), public.admin_stats(), public.admin_users(), public.admin_ban(uuid, boolean) from public, anon;
grant execute on function public.is_admin(), public.is_banned(), public.admin_stats(), public.admin_users(), public.admin_ban(uuid, boolean) to authenticated;

-- akun yang diblokir tidak bisa mengirim pesan atau membuat status
create policy m_banned on public.messages as restrictive for insert to authenticated with check (not public.is_banned());
create policy s_banned on public.stories as restrictive for insert to authenticated with check (not public.is_banned());

insert into public.admins select id from public.profiles where username = 'USERNAME_KAMU';
