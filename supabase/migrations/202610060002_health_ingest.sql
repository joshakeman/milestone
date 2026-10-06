-- Daily nutrition sent from an iPhone Shortcut (Apple Health totals, e.g.
-- from MyFitnessPal). The Shortcut authenticates with a personal key; only
-- its SHA-256 hash is stored. Values sent this way are marked automatic and
-- may be replaced by later sends; values the user typed are only filled in
-- where empty.

create table public.ingest_tokens (
  campaign_id uuid primary key references public.campaigns(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.ingest_tokens enable row level security;
create policy owner_access on public.ingest_tokens for all to authenticated
  using (public.owns_campaign(campaign_id)) with check (public.owns_campaign(campaign_id));

alter table public.daily_check_ins
  add column nutrition_auto boolean not null default false;

create function public.ingest_nutrition(
  p_token text,
  p_date date,
  p_calories integer,
  p_protein numeric,
  p_fiber numeric
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  target record;
begin
  select t.campaign_id, c.start_date, c.target_date into target
  from public.ingest_tokens t
  join public.campaigns c on c.id = t.campaign_id
  where t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found then
    raise exception 'invalid key' using errcode = '28000';
  end if;
  if p_date is null or p_date < target.start_date or p_date > target.target_date then
    raise exception 'date outside the campaign' using errcode = '22023';
  end if;
  if (p_calories is not null and (p_calories < 0 or p_calories > 20000))
     or (p_protein is not null and (p_protein < 0 or p_protein > 1000))
     or (p_fiber is not null and (p_fiber < 0 or p_fiber > 300)) then
    raise exception 'value out of range' using errcode = '22023';
  end if;

  insert into public.daily_check_ins as d
    (campaign_id, local_date, calories, protein_g, fiber_g, nutrition_auto)
  values
    (target.campaign_id, p_date, p_calories, round(p_protein, 1), round(p_fiber, 1), true)
  on conflict (campaign_id, local_date) do update set
    calories = case when d.nutrition_auto or d.calories is null
      then coalesce(excluded.calories, d.calories) else d.calories end,
    protein_g = case when d.nutrition_auto or d.protein_g is null
      then coalesce(excluded.protein_g, d.protein_g) else d.protein_g end,
    fiber_g = case when d.nutrition_auto or d.fiber_g is null
      then coalesce(excluded.fiber_g, d.fiber_g) else d.fiber_g end,
    nutrition_auto = d.nutrition_auto
      or (d.calories is null and d.protein_g is null and d.fiber_g is null),
    revision = d.revision + 1;
  update public.ingest_tokens set last_used_at = now() where campaign_id = target.campaign_id;
  return json_build_object('ok', true, 'date', p_date);
end $$;

revoke all on function public.ingest_nutrition(text, date, integer, numeric, numeric) from public;
grant execute on function public.ingest_nutrition(text, date, integer, numeric, numeric) to anon, authenticated;
