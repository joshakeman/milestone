-- The iPhone Shortcut can also send body weight (lb). Automatic values are
-- now tracked per field (auto_fields), so a weight typed in the morning and
-- calories sent that night each keep their own rule: sent values may be
-- refreshed by later sends, typed values are never replaced.

alter table public.daily_check_ins
  add column auto_fields text[] not null default '{}';
update public.daily_check_ins
  set auto_fields = array['calories','protein_g','fiber_g']
  where nutrition_auto;

drop function if exists public.ingest_nutrition(text, date, integer, numeric, numeric);

create function public.ingest_nutrition(
  p_token text,
  p_date date,
  p_calories integer,
  p_protein numeric,
  p_fiber numeric,
  p_weight numeric default null
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  target record;
  current_row public.daily_check_ins;
  autos text[];
  v_cal integer;
  v_pro numeric;
  v_fib numeric;
  v_wt numeric;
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
     or (p_fiber is not null and (p_fiber < 0 or p_fiber > 300))
     or (p_weight is not null and (p_weight < 50 or p_weight > 1000)) then
    raise exception 'value out of range' using errcode = '22023';
  end if;

  insert into public.daily_check_ins (campaign_id, local_date)
  values (target.campaign_id, p_date)
  on conflict (campaign_id, local_date) do nothing;
  select * into current_row from public.daily_check_ins
  where campaign_id = target.campaign_id and local_date = p_date
  for update;
  autos := current_row.auto_fields;
  v_cal := current_row.calories;
  v_pro := current_row.protein_g;
  v_fib := current_row.fiber_g;
  v_wt := current_row.weight_lb;

  -- A field takes the sent value if it is empty or was itself sent.
  if p_calories is not null and (v_cal is null or 'calories' = any(autos)) then
    v_cal := p_calories; autos := array_append(array_remove(autos, 'calories'), 'calories');
  end if;
  if p_protein is not null and (v_pro is null or 'protein_g' = any(autos)) then
    v_pro := round(p_protein, 1); autos := array_append(array_remove(autos, 'protein_g'), 'protein_g');
  end if;
  if p_fiber is not null and (v_fib is null or 'fiber_g' = any(autos)) then
    v_fib := round(p_fiber, 1); autos := array_append(array_remove(autos, 'fiber_g'), 'fiber_g');
  end if;
  if p_weight is not null and (v_wt is null or 'weight_lb' = any(autos)) then
    v_wt := round(p_weight, 1); autos := array_append(array_remove(autos, 'weight_lb'), 'weight_lb');
  end if;

  update public.daily_check_ins set
    calories = v_cal, protein_g = v_pro, fiber_g = v_fib, weight_lb = v_wt,
    auto_fields = autos,
    nutrition_auto = cardinality(autos) > 0,
    revision = revision + 1
  where id = current_row.id;
  update public.ingest_tokens set last_used_at = now() where campaign_id = target.campaign_id;
  return json_build_object('ok', true, 'date', p_date);
end $$;

revoke all on function public.ingest_nutrition(text, date, integer, numeric, numeric, numeric) from public;
grant execute on function public.ingest_nutrition(text, date, integer, numeric, numeric, numeric) to anon, authenticated;
