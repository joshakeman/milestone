-- Strava connection (one per campaign) and de-duplication for imported runs.

create table public.strava_connections (
  campaign_id uuid primary key references public.campaigns(id) on delete cascade,
  athlete_id bigint not null,
  athlete_name text not null default '',
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.strava_connections enable row level security;
create policy owner_access on public.strava_connections for all to authenticated
  using (public.owns_campaign(campaign_id)) with check (public.owns_campaign(campaign_id));

alter table public.runs
  add column source text not null default 'manual' check (source in ('manual','strava')),
  add column external_id text;
-- Manual runs leave external_id null; nulls never conflict.
alter table public.runs add constraint runs_external_unique unique (campaign_id, external_id);
