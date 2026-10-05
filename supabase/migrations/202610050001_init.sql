create extension if not exists pgcrypto;

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null default 'The Campaign',
  start_date date not null default '2026-01-05',
  target_date date not null default '2026-10-04',
  timezone text not null default 'America/New_York',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_campaign_dates check (target_date > start_date)
);

create table public.daily_check_ins (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  local_date date not null,
  weight_lb numeric(5,1) check (weight_lb between 50 and 1000),
  calories integer check (calories between 0 and 20000),
  protein_g numeric(5,1) check (protein_g between 0 and 1000),
  fiber_g numeric(5,1) check (fiber_g between 0 and 300),
  sweets boolean,
  soda boolean,
  reading boolean,
  training_status text check (training_status in ('completed','recovery','modified','missed')),
  notes text not null default '',
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, local_date)
);

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  local_date date not null,
  distance_m numeric(9,2) not null check (distance_m > 0 and distance_m < 1000000),
  duration_seconds integer not null check (duration_seconds > 0 and duration_seconds < 604800),
  kind text not null default 'easy' check (kind in ('easy','long','tempo','interval','race','other')),
  benchmark text check (benchmark in ('5k','10k')),
  notes text not null default '',
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.strength_entries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  local_date date not null,
  lift text not null check (lift in ('bench','ohp','squat','deadlift')),
  benchmark_lb numeric(6,1) not null check (benchmark_lb > 0 and benchmark_lb < 2000),
  basis text not null check (basis in ('estimated','tested')),
  notes text not null default '',
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  local_date date not null,
  kind text not null check (kind in ('lift','run','recovery')),
  title text not null,
  prescription text not null default '',
  outcome text check (outcome in ('completed','modified','missed')),
  actual_notes text not null default '',
  performed_exercises jsonb not null default '[]'::jsonb check (jsonb_typeof(performed_exercises) = 'array'),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.weekly_plan_entries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  weekday integer not null check (weekday between 0 and 6),
  kind text not null check (kind in ('lift','run','recovery')),
  title text not null,
  prescription text not null default '',
  effective_from date not null,
  effective_until date, -- exclusive end date
  created_at timestamptz not null default now(),
  check (effective_until is null or effective_until >= effective_from)
);

alter table public.training_sessions add column source_plan_id uuid references public.weekly_plan_entries(id) on delete set null;

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  local_date date not null,
  kind text not null check (kind in ('note','milestone')),
  body text not null check (length(body) between 1 and 3000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.daily_order_versions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  order_key text not null check (order_key in ('weight','training','calories','protein','fiber','sweets','soda','reading')),
  effective_from date not null,
  threshold numeric(8,1),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (campaign_id, order_key, effective_from)
);

create index daily_check_ins_date_idx on public.daily_check_ins(campaign_id, local_date desc);
create index runs_date_idx on public.runs(campaign_id, local_date desc);
create index strength_entries_date_idx on public.strength_entries(campaign_id, local_date desc);
create index training_sessions_date_idx on public.training_sessions(campaign_id, local_date desc);
create index weekly_plan_entries_date_idx on public.weekly_plan_entries(campaign_id, effective_from desc);
create index journal_entries_date_idx on public.journal_entries(campaign_id, local_date desc);

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger touch_campaigns before update on public.campaigns for each row execute function public.touch_updated_at();
create trigger touch_daily_check_ins before update on public.daily_check_ins for each row execute function public.touch_updated_at();
create trigger touch_runs before update on public.runs for each row execute function public.touch_updated_at();
create trigger touch_strength_entries before update on public.strength_entries for each row execute function public.touch_updated_at();
create trigger touch_training_sessions before update on public.training_sessions for each row execute function public.touch_updated_at();
create trigger touch_journal_entries before update on public.journal_entries for each row execute function public.touch_updated_at();

create function public.owns_campaign(candidate uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.campaigns where id = candidate and owner_id = (select auth.uid()))
$$;

alter table public.campaigns enable row level security;
create policy owner_campaign on public.campaigns for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

do $$ declare t text; begin
  foreach t in array array['daily_check_ins','runs','strength_entries','training_sessions','weekly_plan_entries','journal_entries','daily_order_versions'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('create policy owner_access on public.%I for all to authenticated using (public.owns_campaign(campaign_id)) with check (public.owns_campaign(campaign_id))',t);
  end loop;
end $$;
