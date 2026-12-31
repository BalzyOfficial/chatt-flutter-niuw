-- Bingkai profil dan gelembung chat yang dipakai tiap pengguna, supaya orang lain bisa melihatnya.
create table if not exists public.hiasan (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  bingkai text check (bingkai in ('emas','neon','pelangi','api')),
  gelembung text check (gelembung in ('senja','laut','galaksi','sultan'))
);
alter table public.hiasan enable row level security;
drop policy if exists "hiasan dibaca pengguna login" on public.hiasan;
create policy "hiasan dibaca pengguna login" on public.hiasan for select to authenticated using (true);
drop policy if exists "tambah hiasan sendiri" on public.hiasan;
create policy "tambah hiasan sendiri" on public.hiasan for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "ubah hiasan sendiri" on public.hiasan;
create policy "ubah hiasan sendiri" on public.hiasan for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.hiasan to authenticated;
