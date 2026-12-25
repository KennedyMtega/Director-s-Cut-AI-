-- The studio: everything learned about making Solitude content, and the private files that go with it
-- (voice recordings, unreleased stories). It lives in its own schema that the web API does not expose,
-- so no API key can read it: only the project owner can (SQL editor, Supabase connector, or an access token).
-- Read all of it at once:  select studio.book();
-- Safe to re-run.

create schema if not exists studio;

create table if not exists studio.knowledge (
  area text not null,                 -- start, brand, voice, look, sound, story, film, platform, posting, how-to, later
  slug text not null,
  kind text not null default 'fact' check (kind in ('rule', 'decision', 'fact', 'lesson', 'how-to', 'plan')),
  title text not null,
  body text not null,                 -- Markdown, one subject per entry
  sort int not null default 100,
  updated_at timestamptz not null default now(),
  primary key (area, slug)
);

-- every earlier version of an entry is kept
create table if not exists studio.knowledge_history (
  id bigserial primary key,
  at timestamptz not null default now(),
  area text, slug text, kind text, title text, body text
);
create or replace function studio.keep_history() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' or (old.kind, old.title, old.body) is distinct from (new.kind, new.title, new.body) then
    insert into studio.knowledge_history (area, slug, kind, title, body) values (old.area, old.slug, old.kind, old.title, old.body);
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists keep_history on studio.knowledge;
create trigger keep_history before update or delete on studio.knowledge for each row execute function studio.keep_history();

-- private files, in parts
create table if not exists studio.files (
  name text primary key, version int not null, mime text, note text,
  size int not null, sha256 text not null, updated_at timestamptz not null default now()
);
create table if not exists studio.file_parts (
  name text not null, version int not null, n int not null, data bytea not null,
  primary key (name, version, n)
);

-- the whole knowledge base as one Markdown text, for any person, model or tool
create or replace function studio.book(only_area text default null) returns text language sql stable as $$
  with areas(area, name, pos) as (values
    ('start', 'Start here', 1), ('brand', 'Brand', 2), ('voice', 'Voice', 3), ('look', 'Look', 4), ('sound', 'Sound', 5),
    ('story', 'Stories: how we make them', 6), ('film', 'Films', 7), ('platform', 'Platforms and their rules', 8),
    ('posting', 'Posting system', 9), ('how-to', 'How to', 10), ('later', 'Later', 11)
  ), rows as (
    select coalesce(a.pos, 99) as pos, coalesce(a.name, k.area) as area_name, k.*
    from studio.knowledge k left join areas a using (area) where only_area is null or k.area = only_area
  ), parts as (
    select pos, area_name, '# ' || area_name || E'\n\n' || string_agg(
      '## ' || title || E'\n`' || area || '/' || slug || '` · ' || kind || ' · ' || to_char(updated_at, 'YYYY-MM-DD') || E'\n\n' || body, E'\n\n' order by sort, slug) as t
    from rows group by pos, area_name
  )
  select string_agg(t, E'\n\n' order by pos, area_name) from parts
$$;

revoke all on schema studio from public, anon, authenticated, service_role;
revoke all on all tables in schema studio from public, anon, authenticated, service_role;
revoke all on all functions in schema studio from public, anon, authenticated, service_role;
