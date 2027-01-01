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

-- Reports keep the comment text so an administrator can review it even if the
-- author later deletes the original comment. Admin review can use the service role.
create table if not exists public.studio_comment_reports (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.studio_books(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  comment_id uuid,
  comment_author text not null,
  comment_body text not null,
  reason text not null,
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved')),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists studio_comment_reports_book_created_idx
  on public.studio_comment_reports (book_id, created_at desc);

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

create table if not exists public.studio_beta_links (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.studio_books(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  label text not null default 'Beta reader link',
  chapter_scope text not null default 'all' check (chapter_scope in ('all', 'selected')),
  chapter_ids jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists studio_beta_links_book_idx on public.studio_beta_links (book_id, created_at desc);
create index if not exists studio_beta_links_token_idx on public.studio_beta_links (token);

create table if not exists public.studio_beta_feedback (
  id uuid primary key default gen_random_uuid(),
  beta_link_id uuid not null references public.studio_beta_links(id) on delete cascade,
  book_id uuid not null references public.studio_books(id) on delete cascade,
  chapter_id uuid not null,
  reader_name text not null default 'Anonymous reader',
  rating integer not null check (rating between 1 and 5),
  reaction text not null default '',
  note text not null default '',
  paragraph_ref text,
  created_at timestamptz not null default timezone('utc', now()),
  foreign key (chapter_id, book_id) references public.studio_chapters(id, book_id) on delete cascade
);

create index if not exists studio_beta_feedback_link_idx on public.studio_beta_feedback (beta_link_id, created_at desc);
create index if not exists studio_beta_feedback_book_chapter_idx on public.studio_beta_feedback (book_id, chapter_id, created_at desc);

-- Public beta reads use a token-bound RPC rather than anonymous table SELECT
-- policies. This prevents capability-token enumeration and enforces selected
-- chapter scopes inside the database.
create or replace function public.studio_get_beta_reader_payload(input_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
select jsonb_build_object(
  'link', jsonb_build_object(
    'id', l.id,
    'book_id', l.book_id,
    'token', l.token,
    'label', l.label,
    'chapter_scope', l.chapter_scope,
    'chapter_ids', l.chapter_ids,
    'active', l.active,
    'expires_at', l.expires_at,
    'created_at', l.created_at
  ),
  'book', jsonb_build_object('id', b.id, 'title', b.title, 'author', b.author, 'language', b.language),
  'chapters', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'book_id', c.book_id, 'section', c.section, 'title', c.title,
      'sort_order', c.sort_order, 'status', c.status, 'content', c.content,
      'word_count', c.word_count, 'updated_at', c.updated_at
    ) order by case c.section when 'front' then 0 when 'body' then 1 else 2 end, c.sort_order)
    from public.studio_chapters c
    where c.book_id = l.book_id
      and (l.chapter_scope = 'all' or l.chapter_ids ? c.id::text)
  ), '[]'::jsonb)
)
from public.studio_beta_links l
join public.studio_books b on b.id = l.book_id
where l.token = input_token
  and l.active
  and (l.expires_at is null or l.expires_at > timezone('utc', now()))
limit 1;
$$;

revoke execute on function public.studio_get_beta_reader_payload(text) from public;
grant execute on function public.studio_get_beta_reader_payload(text) to anon, authenticated;

create or replace function public.studio_submit_beta_feedback(
  input_token text,
  input_chapter_id uuid,
  input_reader_name text,
  input_rating integer,
  input_reaction text,
  input_note text,
  input_paragraph_ref text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  beta_link public.studio_beta_links%rowtype;
  feedback_id uuid;
begin
  select * into beta_link
  from public.studio_beta_links
  where token = input_token
    and active
    and (expires_at is null or expires_at > timezone('utc', now()));
  if not found then raise exception 'This beta link is inactive or expired.'; end if;
  if input_rating < 1 or input_rating > 5 then raise exception 'Rating must be between 1 and 5.'; end if;
  if not exists (select 1 from public.studio_chapters where id = input_chapter_id and book_id = beta_link.book_id) then
    raise exception 'That chapter is not part of this book.';
  end if;
  if beta_link.chapter_scope = 'selected' and not (beta_link.chapter_ids ? input_chapter_id::text) then
    raise exception 'That chapter is not included in this beta link.';
  end if;
  insert into public.studio_beta_feedback (beta_link_id, book_id, chapter_id, reader_name, rating, reaction, note, paragraph_ref)
  values (beta_link.id, beta_link.book_id, input_chapter_id, coalesce(nullif(trim(input_reader_name), ''), 'Anonymous reader'), input_rating, coalesce(input_reaction, ''), coalesce(trim(input_note), ''), nullif(trim(input_paragraph_ref), ''))
  returning id into feedback_id;
  return feedback_id;
end;
$$;

revoke execute on function public.studio_submit_beta_feedback(text, uuid, text, integer, text, text, text) from public;
grant execute on function public.studio_submit_beta_feedback(text, uuid, text, integer, text, text, text) to anon, authenticated;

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
alter table public.studio_comment_reports enable row level security;
alter table public.studio_chapter_snapshots enable row level security;
alter table public.studio_story_notes enable row level security;
alter table public.studio_beta_links enable row level security;
alter table public.studio_beta_feedback enable row level security;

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

drop policy if exists "Studio owners can create comment reports" on public.studio_comment_reports;
create policy "Studio owners can create comment reports"
on public.studio_comment_reports for insert to authenticated
with check (owner_id = auth.uid() and exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_comment_reports.book_id
    and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Studio owners can read comment reports" on public.studio_comment_reports;
create policy "Studio owners can read comment reports"
on public.studio_comment_reports for select to authenticated
using (owner_id = auth.uid());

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

drop policy if exists "Studio owners can manage beta links" on public.studio_beta_links;
create policy "Studio owners can manage beta links"
on public.studio_beta_links for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "Book owners can read beta feedback" on public.studio_beta_feedback;
create policy "Book owners can read beta feedback"
on public.studio_beta_feedback for select to authenticated
using (exists (
  select 1 from public.studio_books
  where public.studio_books.id = studio_beta_feedback.book_id
    and public.studio_books.owner_id = auth.uid()
));

drop policy if exists "Book owners can update beta feedback" on public.studio_beta_feedback;
create policy "Book owners can update beta feedback"
on public.studio_beta_feedback for update to authenticated
using (exists (select 1 from public.studio_books where public.studio_books.id = studio_beta_feedback.book_id and public.studio_books.owner_id = auth.uid()))
with check (exists (select 1 from public.studio_books where public.studio_books.id = studio_beta_feedback.book_id and public.studio_books.owner_id = auth.uid()));

drop policy if exists "Book owners can delete beta feedback" on public.studio_beta_feedback;
create policy "Book owners can delete beta feedback"
on public.studio_beta_feedback for delete to authenticated
using (exists (select 1 from public.studio_books where public.studio_books.id = studio_beta_feedback.book_id and public.studio_books.owner_id = auth.uid()));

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
