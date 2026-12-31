-- Jalankan sekali di Supabase > SQL Editor
create table if not exists public.story_comments (
  id bigint generated always as identity primary key,
  story_id bigint not null references public.stories(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists story_comments_story on public.story_comments(story_id);
alter table public.story_comments enable row level security;
-- hanya yang boleh melihat statusnya yang bisa membaca dan menulis komentar
create policy sc_read on public.story_comments for select to authenticated
  using (exists (select 1 from public.stories s where s.id = story_id));
create policy sc_add on public.story_comments for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.stories s where s.id = story_id));
create policy sc_del on public.story_comments for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.stories s where s.id = story_id and s.user_id = auth.uid()));

-- supaya status Teks dan Tautan bisa disimpan (sekarang ditolak database)
alter table public.stories alter column path drop not null;
alter table public.stories drop constraint if exists stories_type_check;
alter table public.stories add constraint stories_type_check check (type in ('image','video','text','link'));
alter table public.stories drop constraint if exists stories_caption_check;
alter table public.stories add constraint stories_caption_check check (length(caption) <= 700);
drop policy if exists s_add on public.stories;
create policy s_add on public.stories for insert to authenticated
  with check (user_id = auth.uid() and (
    (type in ('image','video') and path like auth.uid()::text || '/story/%') or (type in ('text','link') and path is null)));
