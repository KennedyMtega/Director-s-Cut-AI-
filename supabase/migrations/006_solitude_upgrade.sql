-- Solitude Script upgrade: series (quotes / voice), a "held" status, TikTok + YouTube cross-posting state,
-- Instagram stats per Reel, a run log for the dashboard, and a small key/value table (followers per day).
-- Safe to re-run.

alter table public.solitude_reels add column if not exists series text not null default 'quotes';
alter table public.solitude_reels add column if not exists xpost jsonb;      -- Zernio (TikTok + YouTube) state
alter table public.solitude_reels add column if not exists stats jsonb;      -- Instagram numbers
alter table public.solitude_reels add column if not exists stats_at timestamptz;

alter table public.solitude_reels drop constraint if exists solitude_reels_status_check;
alter table public.solitude_reels add constraint solitude_reels_status_check
  check (status in ('queued', 'processing', 'posted', 'failed', 'held'));

-- Reels posted before cross-posting existed: their videos are already deleted.
update public.solitude_reels set xpost = '{"state":"skipped","error":"posted before cross-posting started"}'
where status = 'posted' and xpost is null;

create table if not exists public.solitude_runs (
  id bigserial primary key,
  at timestamptz not null default now(),
  mode text not null,
  ok boolean not null,
  note text
);
create index if not exists solitude_runs_at on public.solitude_runs (at desc);

create table if not exists public.solitude_state (
  key text primary key,
  value jsonb,
  updated_at timestamptz not null default now()
);

alter table public.solitude_runs enable row level security;
alter table public.solitude_state enable row level security;
revoke all on public.solitude_runs, public.solitude_state from anon, authenticated;
grant all on public.solitude_runs, public.solitude_state to service_role;
grant usage, select on sequence public.solitude_runs_id_seq to service_role;

-- Quote Reels keep the 08:00 / 12:00 / 16:00 / 20:00 EAT slots. Voice Reels keep the time they were given.
create or replace function public.solitude_replan() returns void
language sql security definer set search_path = public as $$
  with start as (
    select greatest(
      coalesce(date_trunc('hour', max(posted_at)) + interval '1 hour', '-infinity'::timestamptz),
      date_trunc('hour', now())
    ) as t
    from public.solitude_reels where status = 'posted' and series = 'quotes'
  ), times as (
    select g as t, row_number() over (order by g) as n
    from start, generate_series(start.t, start.t + interval '120 days', interval '1 hour') as g
    where extract(hour from g at time zone 'utc')::int in (5, 9, 13, 17)
  ), q as (
    select slot, row_number() over (order by slot) as n
    from public.solitude_reels where status = 'queued' and series = 'quotes'
  )
  update public.solitude_reels r set due_at = times.t
  from q join times using (n)
  where r.slot = q.slot;
$$;

revoke execute on function public.solitude_replan() from public, anon, authenticated;
grant execute on function public.solitude_replan() to service_role;
