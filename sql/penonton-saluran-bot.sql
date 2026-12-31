-- Penonton status, pengaturan saluran, dan foto bot. Aman dijalankan ulang.

/* ---------- Penonton status ---------- */
create table if not exists public.story_views (
  story_id bigint not null references public.stories(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);
alter table public.story_views enable row level security;
grant select, insert on public.story_views to authenticated;
drop policy if exists sv_add on public.story_views;
create policy sv_add on public.story_views for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.stories s where s.id = story_id));
drop policy if exists sv_read on public.story_views;
create policy sv_read on public.story_views for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.stories s where s.id = story_id and s.user_id = auth.uid()));

/* ---------- Pengaturan saluran ---------- */
alter table public.channels add column if not exists avatar text;
revoke update on public.channels from anon, authenticated;
grant update (name, description, avatar) on public.channels to authenticated;
drop policy if exists ch_upd on public.channels;
create policy ch_upd on public.channels for update to authenticated
  using (owner = auth.uid() and not public.is_banned())
  with check (owner = auth.uid() and (avatar is null or avatar like auth.uid()::text || '/avatar/%'));

/* ---------- Foto bot ---------- */
create or replace function public.set_bot_avatar(bot uuid, path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_banned() then raise exception 'tidak diizinkan'; end if;
  if path is null or path not like auth.uid()::text || '/avatar/%' then raise exception 'foto tidak valid'; end if;
  if not exists (select 1 from public.bots b where b.id = bot and b.owner = auth.uid())
     and not (public.is_admin() and exists (select 1 from public.profiles p where p.id = bot and p.username = 'obrolbot'))
  then raise exception 'bukan bot kamu'; end if;
  update public.profiles set avatar = path where id = bot;
end $$;
revoke execute on function public.set_bot_avatar(uuid, text) from public, anon;
grant execute on function public.set_bot_avatar(uuid, text) to authenticated;
