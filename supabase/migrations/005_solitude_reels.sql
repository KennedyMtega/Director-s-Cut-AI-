-- Solitude Script: every planned Instagram Reel, its schedule and its outcome.
-- Filled by solitude-autopilot/scripts/supabase-setup.js; posted by supabase/functions/solitude-post,
-- which a pg_cron job calls every 10 minutes (set up by the same script).

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create table if not exists public.solitude_reels (
  slot int primary key,                 -- position in the posting order (0 = first)
  lang text not null,                   -- 'sw' or 'en'
  entry_id int not null,                -- quote id in solitude-autopilot/data/library.json
  theme text not null,
  quote text not null,
  byline text,
  caption text not null,
  cover_ms int not null default 0,      -- Instagram cover frame
  video_path text not null,             -- object in the public Storage bucket "solitude"
  due_at timestamptz,                   -- planned posting time (re-planned after every post)
  status text not null default 'queued' check (status in ('queued', 'processing', 'posted', 'failed')),
  container_id text,                    -- Instagram upload container while processing
  media_id text,
  permalink text,
  posted_at timestamptz,
  attempts int not null default 0,
  last_error text,
  updated_at timestamptz not null default now()
);

alter table public.solitude_reels enable row level security; -- no policies: server (service role) only
revoke all on public.solitude_reels from anon, authenticated;
grant select, insert, update, delete on public.solitude_reels to service_role;

-- Gives the queued Reels consecutive posting times: 05:00, 09:00, 13:00, 17:00 UTC
-- (08:00, 12:00, 16:00, 20:00 EAT), starting after the last post and never in the past.
create or replace function public.solitude_replan() returns void
language sql security definer set search_path = public as $$
  with start as (
    select greatest(
      coalesce(date_trunc('hour', max(posted_at)) + interval '1 hour', '-infinity'::timestamptz),
      date_trunc('hour', now())
    ) as t
    from public.solitude_reels where status = 'posted'
  ), times as (
    select g as t, row_number() over (order by g) as n
    from start, generate_series(start.t, start.t + interval '120 days', interval '1 hour') as g
    where extract(hour from g at time zone 'utc')::int in (5, 9, 13, 17)
  ), q as (
    select slot, row_number() over (order by slot) as n
    from public.solitude_reels where status = 'queued'
  )
  update public.solitude_reels r set due_at = times.t
  from q join times using (n)
  where r.slot = q.slot;
$$;

revoke execute on function public.solitude_replan() from public, anon, authenticated;
grant execute on function public.solitude_replan() to service_role;
