create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  target uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (length(reason) between 3 and 500),
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
-- pengguna hanya bisa mengirim laporan; membaca dan menghapus hanya admin
create policy r_add on public.reports for insert to authenticated with check (reporter = auth.uid());
create policy r_read on public.reports for select to authenticated using (public.is_admin());
create policy r_del on public.reports for delete to authenticated using (public.is_admin());

create or replace function public.admin_today() returns json language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'khusus admin'; end if;
  return (select json_build_object('messages', count(*), 'senders', count(distinct sender))
    from public.messages where created_at > now() - interval '24 hours');
end $$;
-- menghapus status seseorang tanpa admin perlu melihat isinya
create or replace function public.admin_clear_stories(uid uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'khusus admin'; end if;
  delete from public.stories where user_id = uid;
end $$;
revoke execute on function public.admin_today(), public.admin_clear_stories(uuid) from public, anon;
grant execute on function public.admin_today(), public.admin_clear_stories(uuid) to authenticated;
