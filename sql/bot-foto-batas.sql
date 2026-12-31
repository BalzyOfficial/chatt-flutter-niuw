-- Foto ObrolBot terkunci + maksimal 50 bot per user. Jalankan setelah penonton-saluran-bot.sql.

create or replace function public.set_bot_avatar(bot uuid, path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_banned() then raise exception 'tidak diizinkan'; end if;
  if path is null or path not like auth.uid()::text || '/avatar/%' then raise exception 'foto tidak valid'; end if;
  if not exists (select 1 from public.bots b where b.id = bot and b.owner = auth.uid())
  then raise exception 'bukan bot kamu'; end if;
  update public.profiles set avatar = path where id = bot;
end $$;

update public.profiles set avatar = null where username = 'obrolbot';

create or replace function public.kunci_foto_obrolbot() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.username = 'obrolbot' then new.avatar := null; end if;
  return new;
end $$;
drop trigger if exists kunci_foto_obrolbot on public.profiles;
create trigger kunci_foto_obrolbot before update on public.profiles
  for each row execute function public.kunci_foto_obrolbot();

create or replace function public.batas_bot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.owner::text));
  if (select count(*) from public.bots where owner = new.owner) >= 50
  then raise exception 'Maksimal 50 bot per pengguna'; end if;
  return new;
end $$;
drop trigger if exists batas_bot on public.bots;
create trigger batas_bot before insert on public.bots
  for each row execute function public.batas_bot();
