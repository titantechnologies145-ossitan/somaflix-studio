-- Somaflix Studio cloud persistence foundation.
-- Run this migration in the Studio Supabase project. It does not alter the
-- existing public reader site's tables.

create extension if not exists pgcrypto;

-- The public reader already owns a `books` table. These prefixed tables keep
-- Studio data isolated while sharing the same Auth project and Storage.
create table if not exists public.studio_books (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  author text not null default '',
  language text not null default 'en',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Optional publishing metadata stays in one JSONB document so older Studio
-- rows remain valid and the metadata form can evolve without table churn.
alter table public.studio_books
  add column if not exists publish_metadata jsonb not null default '{}'::jsonb;

create table if not exists public.studio_chapters (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.studio_books(id) on delete cascade,
  section text not null check (section in ('front', 'body', 'back')),
  title text not null,
  sort_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'under_review', 'locked')),
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  word_count integer not null default 0 check (word_count >= 0),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (book_id, id)
);

-- Safe upgrade for Studio projects that already created studio_chapters before
-- chapter locks were introduced.
alter table public.studio_chapters
  add column if not exists status text not null default 'draft';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.studio_chapters'::regclass
      and conname = 'studio_chapters_status_check'
  ) then
    alter table public.studio_chapters
      add constraint studio_chapters_status_check
      check (status in ('draft', 'under_review', 'locked'));
  end if;
end $$;

create index if not exists studio_chapters_book_order_idx on public.studio_chapters (book_id, section, sort_order);

create table if not exists public.studio_comments (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.studio_books(id) on delete cascade,
  chapter_id uuid not null,
  author_name text not null,
  body text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  foreign key (chapter_id, book_id) references public.studio_chapters(id, book_id) on delete cascade
);

create index if not exists studio_comments_chapter_created_idx on public.studio_comments (chapter_id, created_at);

create table if not exists public.studio_chapter_snapshots (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.studio_books(id) on delete cascade,
  chapter_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Snapshot',
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  word_count integer not null default 0 check (word_count >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  foreign key (chapter_id, book_id) references public.studio_chapters(id, book_id) on delete cascade
);

create index if not exists studio_chapter_snapshots_chapter_created_idx
  on public.studio_chapter_snapshots (chapter_id, created_at desc);

create table if not exists public.studio_story_notes (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.studio_books(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('character', 'location', 'timeline', 'research')),
  title text not null,
  body text not null default '',
  updated_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists studio_story_notes_book_category_idx
  on public.studio_story_notes (book_id, category, updated_at desc);

create or replace function public.studio_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists studio_books_set_updated_at on public.studio_books;
create trigger studio_books_set_updated_at
before update on public.studio_books
for each row execute function public.studio_set_updated_at();

drop trigger if exists studio_chapters_set_updated_at on public.studio_chapters;
create trigger studio_chapters_set_updated_at
before update on public.studio_chapters
for each row execute function public.studio_set_updated_at();

drop trigger if exists studio_story_notes_set_updated_at on public.studio_story_notes;
create trigger studio_story_notes_set_updated_at
before update on public.studio_story_notes
for each row execute function public.studio_set_updated_at();

alter table public.studio_books enable row level security;
alter table public.studio_chapters enable row level security;
alter table public.studio_comments enable row level security;
alter table public.studio_chapter_snapshots enable row level security;
alter table public.studio_story_notes enable row level security;

drop policy if exists "Studio owners can read books" on public.studio_books;
create policy "Studio owners can read books"
on public.studio_books for select to authenticated
using (owner_id = auth.uid());

drop policy if exists "Studio owners can create books" on public.studio_books;
create policy "Studio owners can create books"
on public.studio_books for insert to authenticated
with check (owner_id = auth.uid());

drop policy if exists "Studio owners can update books" on public.studio_books;
create policy "Studio owners can update books"
on public.studio_books for update to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "Studio owners can delete books" on public.studio_books;
create policy "Studio owners can delete books"
on public.studio_books for delete to authenticated
using (owner_id = auth.uid());

drop policy if exists "Studio owners can read chapters" on public.studio_chapters;
create policy "Studio owners can read chapters"
on public.studio_chapters for select to authenticated
using (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_chapters.book_id and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can create chapters" on public.studio_chapters;
create policy "Studio owners can create chapters"
on public.studio_chapters for insert to authenticated
with check (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_chapters.book_id and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can update chapters" on public.studio_chapters;
create policy "Studio owners can update chapters"
on public.studio_chapters for update to authenticated
using (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_chapters.book_id and public.studio_books.owner_id = auth.uid()
))
with check (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_chapters.book_id and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can delete chapters" on public.studio_chapters;
create policy "Studio owners can delete chapters"
on public.studio_chapters for delete to authenticated
using (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_chapters.book_id and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can read comments" on public.studio_comments;
create policy "Studio owners can read comments"
on public.studio_comments for select to authenticated
using (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_comments.book_id and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can create comments" on public.studio_comments;
create policy "Studio owners can create comments"
on public.studio_comments for insert to authenticated
with check (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_comments.book_id and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can update comments" on public.studio_comments;
create policy "Studio owners can update comments"
on public.studio_comments for update to authenticated
using (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_comments.book_id and public.studio_books.owner_id = auth.uid()
))
with check (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_comments.book_id and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can delete comments" on public.studio_comments;
create policy "Studio owners can delete comments"
on public.studio_comments for delete to authenticated
using (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_comments.book_id and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can read chapter snapshots" on public.studio_chapter_snapshots;
create policy "Studio owners can read chapter snapshots"
on public.studio_chapter_snapshots for select to authenticated
using (owner_id = auth.uid());

drop policy if exists "Studio owners can create chapter snapshots" on public.studio_chapter_snapshots;
create policy "Studio owners can create chapter snapshots"
on public.studio_chapter_snapshots for insert to authenticated
with check (owner_id = auth.uid() and exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_chapter_snapshots.book_id
    and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can delete chapter snapshots" on public.studio_chapter_snapshots;
create policy "Studio owners can delete chapter snapshots"
on public.studio_chapter_snapshots for delete to authenticated
using (owner_id = auth.uid());

drop policy if exists "Studio owners can read story notes" on public.studio_story_notes;
create policy "Studio owners can read story notes"
on public.studio_story_notes for select to authenticated
using (owner_id = auth.uid());

drop policy if exists "Studio owners can create story notes" on public.studio_story_notes;
create policy "Studio owners can create story notes"
on public.studio_story_notes for insert to authenticated
with check (owner_id = auth.uid() and exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_story_notes.book_id
    and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can update story notes" on public.studio_story_notes;
create policy "Studio owners can update story notes"
on public.studio_story_notes for update to authenticated
using (owner_id = auth.uid() and exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_story_notes.book_id
    and public.studio_books.owner_id = auth.uid()
))
with check (owner_id = auth.uid() and exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_story_notes.book_id
    and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can delete story notes" on public.studio_story_notes;
create policy "Studio owners can delete story notes"
on public.studio_story_notes for delete to authenticated
using (owner_id = auth.uid());

-- Private bucket. Store objects as <auth.uid()>/<uuid>-<filename>.
insert into storage.buckets (id, name, public)
values ('studio-assets', 'studio-assets', false)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Studio owners can read assets" on storage.objects;
create policy "Studio owners can read assets"
on storage.objects for select to authenticated
using (bucket_id = 'studio-assets' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Studio owners can upload assets" on storage.objects;
create policy "Studio owners can upload assets"
on storage.objects for insert to authenticated
with check (bucket_id = 'studio-assets' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Studio owners can update assets" on storage.objects;
create policy "Studio owners can update assets"
on storage.objects for update to authenticated
using (bucket_id = 'studio-assets' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'studio-assets' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Studio owners can delete assets" on storage.objects;
create policy "Studio owners can delete assets"
on storage.objects for delete to authenticated
using (bucket_id = 'studio-assets' and (storage.foldername(name))[1] = auth.uid()::text);
