-- Peringkat koin game. Jalankan sekali di Supabase SQL Editor.
-- Koin hanya mainan: tiap pengguna menulis skornya sendiri dari HP-nya.
create table if not exists public.skor_game (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  koin bigint not null check (koin >= 0),
  diubah timestamptz not null default now()
);
alter table public.skor_game enable row level security;
drop policy if exists "skor dibaca pengguna login" on public.skor_game;
create policy "skor dibaca pengguna login" on public.skor_game for select to authenticated using (true);
drop policy if exists "tambah skor sendiri" on public.skor_game;
create policy "tambah skor sendiri" on public.skor_game for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "ubah skor sendiri" on public.skor_game;
create policy "ubah skor sendiri" on public.skor_game for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.skor_game to authenticated;
