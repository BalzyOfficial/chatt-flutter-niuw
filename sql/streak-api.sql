-- Streak api tersimpan di database. Jalankan sekali di Supabase SQL Editor.
-- Hari dihitung dengan jam WIB. Tiap chat punya 3x pemulihan.
create table if not exists public.streak_api (
  chat text primary key,
  hari date not null,              -- hari terakhir ada pesan
  pengirim text not null,          -- pengirim pertama di hari itu
  terakhir date,                   -- hari terakhir api bertambah
  jumlah int not null default 0,
  putus int not null default 0,    -- api lama yang bisa dipulihkan
  pulih int not null default 3 check (pulih between 0 and 3)
);
-- tanpa policy: hanya bisa diakses lewat fungsi di bawah
alter table public.streak_api enable row level security;

create or replace function public.api_catat(c text, s text, d date) returns void
language plpgsql security definer set search_path = public as $$
declare r streak_api;
begin
  insert into streak_api (chat, hari, pengirim) values (c, d, s) on conflict (chat) do nothing;
  select * into r from streak_api where chat = c for update;
  if r.hari < d then
    update streak_api set hari = d, pengirim = s where chat = c;
  elsif r.hari = d and r.pengirim <> s and r.terakhir is distinct from d then
    update streak_api set terakhir = d,
      jumlah = case when r.terakhir = d - 1 then r.jumlah + 1 else 1 end,
      putus = case when r.terakhir < d - 1 then r.putus + r.jumlah else r.putus end
    where chat = c;
  end if;
end $$;

create or replace function public.api_kunci(g text, a text, b text) returns text
language sql immutable as $$
  select case when g is not null then 'g:' || g else 'd:' || least(a, b) || ':' || greatest(a, b) end
$$;

create or replace function public.api_pesan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform api_catat(api_kunci(new.group_id::text, new.sender::text, new.receiver::text),
      new.sender::text, (now() at time zone 'Asia/Jakarta')::date);
  exception when others then
    raise warning 'streak api: %', sqlerrm; -- pesan tetap terkirim
  end;
  return null;
end $$;

-- isi awal dari pesan yang sudah ada (hanya saat tabel masih kosong)
do $$
declare m record;
begin
  if exists (select 1 from public.streak_api) then return; end if;
  for m in select group_id::text g, sender::text s, receiver::text t,
             (created_at at time zone 'Asia/Jakarta')::date d
           from public.messages order by created_at loop
    if m.g is not null or m.t is not null then
      perform public.api_catat(public.api_kunci(m.g, m.s, m.t), m.s, m.d);
    end if;
  end loop;
end $$;

drop trigger if exists streak_api_pesan on public.messages;
create trigger streak_api_pesan after insert on public.messages
  for each row execute function public.api_pesan();

-- daftar api milik pengguna yang login
create or replace function public.api_saya()
returns table (lawan text, jumlah int, hilang int, pulih int)
language sql stable security definer set search_path = public as $$
  with k as (select auth.uid()::text u, (now() at time zone 'Asia/Jakarta')::date d)
  select case when s.chat like 'g:%' then substr(s.chat, 3)
              when split_part(s.chat, ':', 2) = k.u then split_part(s.chat, ':', 3)
              else split_part(s.chat, ':', 2) end,
         case when s.terakhir >= k.d - 1 then s.jumlah else 0 end,
         case when s.terakhir < k.d - 1 then s.putus + s.jumlah else s.putus end,
         s.pulih
  from streak_api s, k
  where (s.chat like 'd:%' and k.u in (split_part(s.chat, ':', 2), split_part(s.chat, ':', 3)))
     or exists (select 1 from group_members g where g.user_id::text = k.u and s.chat = 'g:' || g.group_id::text)
$$;

create or replace function public.api_pulihkan(id_lawan text) returns int
language plpgsql security definer set search_path = public as $$
declare
  u text := auth.uid()::text;
  d date := (now() at time zone 'Asia/Jakarta')::date;
  c text;
  r streak_api;
begin
  if u is null then raise exception 'Harus login'; end if;
  if exists (select 1 from group_members g where g.user_id::text = u and g.group_id::text = id_lawan) then
    c := 'g:' || id_lawan;
  else
    c := api_kunci(null, u, id_lawan);
  end if;
  select * into r from streak_api where chat = c for update;
  if not found or r.pulih < 1 then raise exception 'Pemulihan sudah habis'; end if;
  if r.terakhir < d - 1 and r.jumlah > 0 then
    update streak_api set terakhir = d - 1, jumlah = r.jumlah + r.putus, putus = 0, pulih = r.pulih - 1 where chat = c;
  elsif r.putus > 0 then
    update streak_api set jumlah = r.jumlah + r.putus, putus = 0, pulih = r.pulih - 1 where chat = c;
  else
    raise exception 'Api tidak sedang putus';
  end if;
  return r.pulih - 1;
end $$;

revoke execute on function public.api_catat(text, text, date), public.api_saya(), public.api_pulihkan(text) from public, anon, authenticated;
grant execute on function public.api_saya(), public.api_pulihkan(text) to authenticated;
