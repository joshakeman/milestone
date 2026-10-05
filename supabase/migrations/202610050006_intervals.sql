-- Intervals.icu connection: the app pushes planned runs there (it forwards
-- them to Garmin) and pulls completed runs back. One per campaign, so only
-- the account that saved a key is synced.

create table public.intervals_connections (
  campaign_id uuid primary key references public.campaigns(id) on delete cascade,
  api_key text not null check (length(api_key) between 10 and 200),
  athlete_name text not null default '',
  last_pulled_at timestamptz,
  last_pushed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.intervals_connections enable row level security;
create policy owner_access on public.intervals_connections for all to authenticated
  using (public.owns_campaign(campaign_id)) with check (public.owns_campaign(campaign_id));

alter table public.runs drop constraint if exists runs_source_check;
alter table public.runs add constraint runs_source_check
  check (source in ('manual','strava','intervals'));
