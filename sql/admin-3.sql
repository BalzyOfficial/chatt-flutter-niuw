create table if not exists public.app_config (
  id int primary key default 1 check (id = 1),
  maintenance boolean not null default false,
  message text not null default '',
  min_version int not null default 0
);
insert into public.app_config (id) values (1) on conflict do nothing;
alter table public.app_config enable row level security;
create policy cfg_read on public.app_config for select to anon, authenticated using (true);

alter table public.banned add column if not exists until timestamptz;
alter table public.banned add column if not exists reason text not null default '';

-- blokir yang sudah lewat waktunya otomatis tidak berlaku
create or replace function public.is_banned() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.banned where user_id = auth.uid() and (until is null or until > now())) $$;
create or replace function public.my_ban() returns json language sql stable security definer set search_path = '' as
$$ select json_build_object('until', until, 'reason', reason) from public.banned where user_id = auth.uid() and (until is null or until > now()) $$;

create or replace function public.admin_users() returns table (id uuid, username text, messages bigint, banned boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'khusus admin'; end if;
  return query select p.id, p.username::text, (select count(*) from public.messages m where m.sender = p.id),
    exists (select 1 from public.banned b where b.user_id = p.id and (b.until is null or b.until > now())) from public.profiles p order by p.username;
end $$;
-- hours null = permanen
create or replace function public.admin_suspend(uid uuid, hours int, why text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'khusus admin'; end if;
  if exists (select 1 from public.admins where user_id = uid) then raise exception 'admin tidak bisa diblokir'; end if;
  insert into public.banned (user_id, until, reason) values (uid, now() + make_interval(hours => hours), left(coalesce(why, ''), 200))
  on conflict (user_id) do update set until = excluded.until, reason = excluded.reason;
  -- make_interval dengan null menghasilkan null, jadi until kosong = permanen
end $$;
create or replace function public.admin_config(on_maintenance boolean, note text, min_v int) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'khusus admin'; end if;
  update public.app_config set maintenance = on_maintenance, message = left(coalesce(note, ''), 300), min_version = greatest(min_v, 0) where id = 1;
end $$;
revoke execute on function public.my_ban(), public.admin_suspend(uuid, int, text), public.admin_config(boolean, text, int) from public, anon;
grant execute on function public.my_ban(), public.admin_suspend(uuid, int, text), public.admin_config(boolean, text, int) to authenticated;

create or replace function public.is_open() returns boolean language sql stable security definer set search_path = '' as
$$ select public.is_admin() or not coalesce((select maintenance from public.app_config where id = 1), false) $$;
grant execute on function public.is_open() to authenticated;
create policy m_open on public.messages as restrictive for insert to authenticated with check (public.is_open());
create policy s_open on public.stories as restrictive for insert to authenticated with check (public.is_open());
