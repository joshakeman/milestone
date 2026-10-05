-- User-defined daily goals alongside the built-in Daily Orders.
-- goal_key stays the same across versions of a goal; check-in answers are
-- stored under it in daily_check_ins.custom, so editing a goal from a given
-- date keeps earlier days scored against the version that applied then.

create table public.daily_goals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  goal_key uuid not null,
  label text not null check (length(label) between 1 and 80),
  kind text not null check (kind in ('check','at_least','at_most')),
  target numeric(10,2),
  unit text not null default '' check (length(unit) <= 20),
  position integer not null default 0,
  effective_from date not null,
  effective_until date, -- exclusive
  created_at timestamptz not null default now(),
  check (effective_until is null or effective_until >= effective_from),
  check ((kind = 'check') = (target is null))
);
create index daily_goals_campaign_idx on public.daily_goals(campaign_id, goal_key, effective_from);

alter table public.daily_goals enable row level security;
create policy owner_access on public.daily_goals for all to authenticated
  using (public.owns_campaign(campaign_id)) with check (public.owns_campaign(campaign_id));

alter table public.daily_check_ins
  add column custom jsonb not null default '{}'::jsonb
    check (jsonb_typeof(custom) = 'object');
