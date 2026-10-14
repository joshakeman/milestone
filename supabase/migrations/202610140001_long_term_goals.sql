-- Long-term cumulative goals (e.g. 500 hours worked by October 4): a target
-- amount reached by adding entries, typed by hand or sent by an iPhone/Mac
-- Shortcut with the same personal key as nutrition (ingest_tokens).

create table public.long_term_goals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  goal_key text not null check (goal_key ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name text not null check (length(name) between 1 and 80),
  unit text not null check (length(unit) between 1 and 20),
  target numeric not null check (target > 0),
  start_date date not null,
  target_date date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  revision integer not null default 0,
  check (target_date > start_date),
  unique (campaign_id, goal_key)
);
alter table public.long_term_goals enable row level security;
create policy owner_access on public.long_term_goals for all to authenticated
  using (public.owns_campaign(campaign_id)) with check (public.owns_campaign(campaign_id));

create table public.long_term_entries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  goal_id uuid not null references public.long_term_goals(id) on delete cascade,
  local_date date not null,
  amount numeric not null check (amount > 0 and amount < 100000),
  source text not null default 'manual' check (source in ('manual','shortcut')),
  external_id text check (length(external_id) <= 200),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (goal_id, external_id)
);
create index long_term_entries_goal_date on public.long_term_entries (goal_id, local_date);
alter table public.long_term_entries enable row level security;
create policy owner_access on public.long_term_entries for all to authenticated
  using (public.owns_campaign(campaign_id)) with check (public.owns_campaign(campaign_id));

-- Starting goal for every campaign: 500 hours worked from today to the
-- campaign's target date.
insert into public.long_term_goals (campaign_id, goal_key, name, unit, target, start_date, target_date)
select id, 'hours', 'Hours worked', 'hours', 500,
  least((now() at time zone 'America/New_York')::date, target_date - 1), target_date
from public.campaigns
on conflict (campaign_id, goal_key) do nothing;

-- Called by /api/progress with the anon key. A resend with the same
-- external id (e.g. a timer session's start time) replaces that entry, so
-- the same session synced to two devices counts once.
create function public.ingest_long_term(
  p_token text,
  p_goal_key text,
  p_date date,
  p_amount numeric,
  p_external_id text,
  p_note text
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  target record;
begin
  select g.id, g.campaign_id, g.start_date, g.target_date into target
  from public.ingest_tokens t
  join public.long_term_goals g on g.campaign_id = t.campaign_id
  where t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and g.goal_key = p_goal_key and g.active;
  if not found then
    if not exists (
      select 1 from public.ingest_tokens
      where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    ) then
      raise exception 'invalid key' using errcode = '28000';
    end if;
    raise exception 'no active goal "%"', p_goal_key using errcode = 'P0002';
  end if;
  if p_date is null or p_date < target.start_date or p_date > target.target_date then
    raise exception 'date outside the goal' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount >= 100000 then
    raise exception 'amount out of range' using errcode = '22023';
  end if;

  if p_external_id is null or p_external_id = '' then
    insert into public.long_term_entries (campaign_id, goal_id, local_date, amount, source, note)
    values (target.campaign_id, target.id, p_date, p_amount, 'shortcut', left(coalesce(p_note, ''), 500));
  else
    insert into public.long_term_entries as e
      (campaign_id, goal_id, local_date, amount, source, external_id, note)
    values (target.campaign_id, target.id, p_date, p_amount, 'shortcut',
      left(p_external_id, 200), left(coalesce(p_note, ''), 500))
    on conflict (goal_id, external_id) do update set
      local_date = excluded.local_date,
      amount = excluded.amount,
      note = excluded.note;
  end if;
  update public.ingest_tokens set last_used_at = now() where campaign_id = target.campaign_id;
  return json_build_object('ok', true, 'date', p_date);
end $$;

revoke all on function public.ingest_long_term(text, text, date, numeric, text, text) from public;
grant execute on function public.ingest_long_term(text, text, date, numeric, text, text) to anon, authenticated;
