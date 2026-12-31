alter table public.admins add column if not exists owner boolean not null default false;
alter table public.admins add column if not exists accepted_at timestamptz not null default now();
-- admin yang sudah ada sekarang menjadi pemilik
update public.admins set owner = true;
create table if not exists public.admin_invites (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_invites enable row level security;

create or replace function public.admin_ids() returns setof uuid language sql stable security definer set search_path = '' as
$$ select user_id from public.admins $$;
create or replace function public.is_owner() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where user_id = auth.uid() and owner) $$;
create or replace function public.my_invite() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admin_invites where user_id = auth.uid()) $$;

create or replace function public.admin_invite(uname text) returns void language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if not public.is_owner() then raise exception 'khusus pemilik'; end if;
  select id into target from public.profiles where username = lower(uname);
  if target is null then raise exception 'username tidak ditemukan'; end if;
  if exists (select 1 from public.admins where user_id = target) then raise exception 'sudah admin'; end if;
  if exists (select 1 from public.banned where user_id = target and (until is null or until > now())) then raise exception 'akun sedang diblokir'; end if;
  insert into public.admin_invites (user_id) values (target) on conflict do nothing;
end $$;
-- hanya yang diundang yang bisa menjawab undangannya sendiri
create or replace function public.admin_respond(agree boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.admin_invites where user_id = auth.uid();
  if not found then raise exception 'tidak ada undangan'; end if;
  if agree then insert into public.admins (user_id) values (auth.uid()) on conflict do nothing; end if;
end $$;
create or replace function public.admin_list() returns table (id uuid, username text, owner boolean, pending boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'khusus pemilik'; end if;
  return query select p.id, p.username::text, a.owner, false from public.admins a join public.profiles p on p.id = a.user_id
    union all select p.id, p.username::text, false, true from public.admin_invites i join public.profiles p on p.id = i.user_id;
end $$;
create or replace function public.admin_remove(uid uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'khusus pemilik'; end if;
  delete from public.admin_invites where user_id = uid;
  delete from public.admins where user_id = uid and not owner;
end $$;
revoke execute on function public.admin_ids(), public.is_owner(), public.my_invite(), public.admin_invite(text), public.admin_respond(boolean), public.admin_list(), public.admin_remove(uuid) from public, anon;
grant execute on function public.admin_ids(), public.is_owner(), public.my_invite(), public.admin_invite(text), public.admin_respond(boolean), public.admin_list(), public.admin_remove(uuid) to authenticated;
