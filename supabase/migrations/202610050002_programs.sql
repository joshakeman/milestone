-- Imported training programs: a named program and its dated workouts.
-- See docs/PROGRAM_FORMAT.md for the import file format.

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  description text not null default '',
  start_date date not null,
  source jsonb not null,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.planned_workouts (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  program_id uuid not null references public.programs(id) on delete cascade,
  local_date date not null,
  week integer not null check (week between 1 and 104),
  position integer not null default 0,
  kind text not null check (kind in ('lift','run','recovery')),
  title text not null check (length(title) between 1 and 100),
  prescription text not null default '',
  targets jsonb not null default '[]'::jsonb check (jsonb_typeof(targets) = 'array'),
  run_target jsonb,
  created_at timestamptz not null default now()
);

create index programs_campaign_idx on public.programs(campaign_id, created_at desc);
create index planned_workouts_date_idx on public.planned_workouts(campaign_id, local_date);
create index planned_workouts_program_idx on public.planned_workouts(program_id);

alter table public.training_sessions
  add column planned_workout_id uuid references public.planned_workouts(id) on delete set null;
create index training_sessions_planned_idx on public.training_sessions(planned_workout_id);

do $$ declare t text; begin
  foreach t in array array['programs','planned_workouts'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('create policy owner_access on public.%I for all to authenticated using (public.owns_campaign(campaign_id)) with check (public.owns_campaign(campaign_id))',t);
  end loop;
end $$;
