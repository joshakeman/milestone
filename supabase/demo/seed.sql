-- Made-up sample data for the public demo, owned by demo@example.com.
--
-- Create that user first (Authentication → Users → Add user), then run this
-- file in the SQL Editor after the migrations. It:
--   1. makes the demo user read-only (see 202701010001_read_only_accounts.sql),
--   2. defines public.reset_demo_data(), which rebuilds about ten weeks of
--      history ending today, and runs it,
--   3. schedules that function daily with pg_cron, so the demo always looks
--      current. Without pg_cron, run `select public.reset_demo_data();` to
--      refresh it by hand.
-- Running the file again is safe.

create or replace function public.demo_noise(seed text) returns numeric
language sql immutable set search_path = '' as $$
  select (abs(hashtext(seed)) % 10000) / 10000.0
$$;

create or replace function public.reset_demo_data() returns void
language plpgsql security definer set search_path = '' as $$
declare
  demo uuid;
  zone constant text := 'America/New_York';
  today date := (now() at time zone zone)::date;
  -- A Monday nine to ten weeks back; the campaign runs 39 weeks from it.
  start date := today - 63 - (extract(isodow from today)::int - 1);
  target date := start + 273;
  cid uuid;
  d date;
  i int;
  w int;
  wk int;
  status text;
  steps constant uuid := '00000000-0000-4000-8000-000000000001';
  sleep constant uuid := '00000000-0000-4000-8000-000000000002';
  plan record;
  plans jsonb := '{}';
  miles numeric;
  pace int;
  kind text;
  bench int;
  squat int;
  ohp int;
  dead int;
begin
  select id into demo from auth.users where email = 'demo@example.com';
  if demo is null then
    raise exception 'Create the demo user demo@example.com in Authentication → Users first.';
  end if;
  insert into public.read_only_users (user_id) values (demo) on conflict do nothing;
  -- Sessions of the shared login outlive sign-outs; drop the idle ones.
  delete from auth.sessions
  where user_id = demo and coalesce(refreshed_at, updated_at, created_at) < now() - interval '3 days';

  -- Keep the campaign row (and its id), replace everything under it.
  insert into public.campaigns (owner_id, name, start_date, target_date, timezone)
  values (demo, 'Spring into shape', start, target, zone)
  on conflict (owner_id) do update
    set name = excluded.name, start_date = excluded.start_date,
        target_date = excluded.target_date, timezone = excluded.timezone
  returning id into cid;

  delete from public.daily_check_ins where campaign_id = cid;
  delete from public.runs where campaign_id = cid;
  delete from public.strength_entries where campaign_id = cid;
  delete from public.training_sessions where campaign_id = cid;
  delete from public.weekly_plan_entries where campaign_id = cid;
  delete from public.journal_entries where campaign_id = cid;
  delete from public.daily_order_versions where campaign_id = cid;
  delete from public.daily_goals where campaign_id = cid;
  delete from public.long_term_goals where campaign_id = cid;
  delete from public.programs where campaign_id = cid;
  delete from public.photos where campaign_id = cid;

  -- Built-in daily goals, as a new campaign gets them.
  insert into public.daily_order_versions (campaign_id, order_key, effective_from, threshold)
  values (cid, 'weight', start, null), (cid, 'training', start, null),
    (cid, 'calories', start, 2000), (cid, 'protein', start, 130),
    (cid, 'fiber', start, 30), (cid, 'sweets', start, null),
    (cid, 'soda', start, null), (cid, 'reading', start, null);

  insert into public.daily_goals (campaign_id, goal_key, label, kind, target, unit, position, effective_from)
  values (cid, steps, 'Steps', 'at_least', 8000, 'steps', 0, start),
    (cid, sleep, 'Sleep quality', 'rating', 7, '', 1, start);

  -- Standing week. weekday: 0 = Sunday.
  for plan in
    insert into public.weekly_plan_entries (campaign_id, weekday, kind, title, prescription, effective_from)
    values
      (cid, 1, 'lift', 'Upper body', 'Bench press 3×5 · Overhead press 3×8 · Rows 3×10', start),
      (cid, 2, 'run', 'Easy run', '3 to 4 miles at a conversational pace', start),
      (cid, 3, 'lift', 'Lower body', 'Squat 3×5 · Deadlift 1×5 · Walking lunges 2×10', start),
      (cid, 4, 'run', 'Tempo run', '1 mile warm-up, 2 miles at tempo, cool down', start),
      (cid, 5, 'recovery', 'Mobility', '20 minutes of stretching and an easy walk', start),
      (cid, 6, 'run', 'Long run', 'Easy pace; add a quarter mile each week', start),
      (cid, 0, 'recovery', 'Rest day', 'Walk and foam roll', start)
    returning id, weekday
  loop
    plans := plans || jsonb_build_object(plan.weekday::text, plan.id);
  end loop;

  for i in 0 .. today - start loop
    d := start + i;
    w := extract(dow from d)::int;
    wk := i / 7;
    -- A few days off the record, but never in the last week.
    continue when d < today - 7 and public.demo_noise('skip' || i) < 0.06;

    status := case
      when w in (0, 5) then 'recovery'
      when public.demo_noise('miss' || i) < 0.07 then 'missed'
      when public.demo_noise('miss' || i) < 0.14 then 'modified'
      else 'completed' end;

    if d = today then
      -- Today is half done: a weigh-in and nothing else yet.
      insert into public.daily_check_ins (campaign_id, local_date, weight_lb, wellbeing)
      values (cid, d, round(201.4 - 0.11 * i + (public.demo_noise('wt' || i) - 0.5) * 2.2, 1), 7);
      exit;
    end if;

    insert into public.daily_check_ins
      (campaign_id, local_date, weight_lb, calories, protein_g, fiber_g,
       sweets, soda, reading, training_status, wellbeing, custom, notes)
    values (
      cid, d,
      case when public.demo_noise('noweigh' || i) < 0.08 then null
        else round(201.4 - 0.11 * i + (public.demo_noise('wt' || i) - 0.5) * 2.2, 1) end,
      1600 + round(public.demo_noise('cal' || i) * 480)::int,
      round(122 + public.demo_noise('pro' || i) * 36, 1),
      round(26 + public.demo_noise('fib' || i) * 12, 1),
      public.demo_noise('sw' || i) < 0.14,
      public.demo_noise('so' || i) < 0.10,
      public.demo_noise('rd' || i) > 0.22,
      status,
      least(10, 5 + floor(public.demo_noise('wb' || i) * 4 + i / 35.0))::int,
      jsonb_build_object(
        steps::text, 6000 + round(public.demo_noise('st' || i) * 6000)::int,
        sleep::text, 6 + floor(public.demo_noise('sl' || i) * 4)::int),
      case
        when public.demo_noise('note' || i) < 0.10 then 'Slept badly, kept it light.'
        when public.demo_noise('note' || i) < 0.18 then 'Meal prepped for the week.'
        when public.demo_noise('note' || i) < 0.24 then 'Busy day at work, walked at lunch.'
        else '' end);

    -- Training for the day, recorded against the standing week.
    bench := 135 + wk * 2;
    ohp := 85 + wk;
    squat := 185 + wk * 4;
    dead := 225 + wk * 5;
    if w = 1 then
      insert into public.training_sessions
        (campaign_id, local_date, kind, title, prescription, outcome, actual_notes, performed_exercises, source_plan_id)
      values (cid, d, 'lift', 'Upper body', 'Bench press 3×5 · Overhead press 3×8 · Rows 3×10', status,
        case status when 'modified' then 'Cut the rows short.' when 'missed' then 'Skipped, worked late.' else '' end,
        case when status = 'missed' then '[]'::jsonb else jsonb_build_array(
          jsonb_build_object('exercise', 'Bench press', 'sets', 3, 'reps', 5, 'weight_lb', bench),
          jsonb_build_object('exercise', 'Overhead press', 'sets', 3, 'reps', 8, 'weight_lb', ohp - 15),
          jsonb_build_object('exercise', 'Dumbbell row', 'sets', case when status = 'modified' then 2 else 3 end, 'reps', 10, 'weight_lb', 50)) end,
        (plans ->> '1')::uuid);
    elsif w = 3 then
      insert into public.training_sessions
        (campaign_id, local_date, kind, title, prescription, outcome, actual_notes, performed_exercises, source_plan_id)
      values (cid, d, 'lift', 'Lower body', 'Squat 3×5 · Deadlift 1×5 · Walking lunges 2×10', status,
        case status when 'modified' then 'Knee felt tight, skipped lunges.' when 'missed' then 'Missed it.' else '' end,
        case when status = 'missed' then '[]'::jsonb else jsonb_build_array(
          jsonb_build_object('exercise', 'Squat', 'sets', 3, 'reps', 5, 'weight_lb', squat - 20),
          jsonb_build_object('exercise', 'Deadlift', 'sets', 1, 'reps', 5, 'weight_lb', dead - 20)) end,
        (plans ->> '3')::uuid);
    elsif w in (2, 4, 6) then
      kind := case w when 2 then 'easy' when 4 then case when wk % 2 = 0 then 'tempo' else 'interval' end else 'long' end;
      miles := case w when 2 then 3 + least(wk, 4) * 0.25 when 4 then 4 else 5 + wk * 0.25 end;
      pace := case kind when 'easy' then 630 when 'long' then 650 else 555 end
        - wk * 3 + round(public.demo_noise('pace' || i) * 20)::int;
      if status = 'modified' then miles := miles - 1; end if;
      if status <> 'missed' then
        if w = 6 and wk in (3, 8) then
          -- 5K time trials replace the long run.
          insert into public.runs (campaign_id, local_date, distance_m, duration_seconds, kind, benchmark, notes)
          values (cid, d, 5000, case wk when 3 then 1608 else 1541 end, 'race', '5k',
            case wk when 3 then 'First 5K time trial.' else 'Negative splits, felt strong.' end);
        else
          insert into public.runs (campaign_id, local_date, distance_m, duration_seconds, kind)
          values (cid, d, round(miles * 1609.344, 2), round(miles * pace)::int, kind);
        end if;
      end if;
      insert into public.training_sessions
        (campaign_id, local_date, kind, title, prescription, outcome, actual_notes, source_plan_id)
      values (cid, d, 'run',
        case w when 2 then 'Easy run' when 4 then 'Tempo run' else 'Long run' end,
        case w when 2 then '3 to 4 miles at a conversational pace'
          when 4 then '1 mile warm-up, 2 miles at tempo, cool down'
          else 'Easy pace; add a quarter mile each week' end,
        status,
        case when status = 'missed' then 'Rained out.'
          when w = 6 and wk in (3, 8) then '5K time trial instead.'
          else round(miles, 2) || ' mi' end,
        (plans ->> w::text)::uuid);
    else
      insert into public.training_sessions
        (campaign_id, local_date, kind, title, prescription, outcome, source_plan_id)
      values (cid, d, 'recovery', case w when 5 then 'Mobility' else 'Rest day' end,
        case w when 5 then '20 minutes of stretching and an easy walk' else 'Walk and foam roll' end,
        'completed', (plans ->> w::text)::uuid);
    end if;
  end loop;

  -- Strength benchmarks: tested in week one, estimated in week four,
  -- tested again in week eight.
  insert into public.strength_entries (campaign_id, local_date, lift, benchmark_lb, basis, notes)
  select cid, start + v.day, v.lift, v.lb, v.basis, v.note
  from (values
    (0, 'bench', 135, 'tested', 'Starting point.'), (2, 'squat', 185, 'tested', 'Starting point.'),
    (2, 'deadlift', 225, 'tested', 'Starting point.'), (0, 'ohp', 85, 'tested', 'Starting point.'),
    (28, 'bench', 145, 'estimated', ''), (28, 'ohp', 90, 'estimated', ''),
    (30, 'squat', 205, 'estimated', ''), (30, 'deadlift', 245, 'estimated', ''),
    (56, 'bench', 150, 'tested', 'Clean triple, one left in the tank.'), (56, 'ohp', 95, 'tested', ''),
    (58, 'squat', 215, 'tested', ''), (58, 'deadlift', 260, 'tested', 'New best.')
  ) as v(day, lift, lb, basis, note)
  where start + v.day < today;

  insert into public.journal_entries (campaign_id, local_date, kind, body)
  select cid, start + v.day, v.kind, v.body
  from (values
    (0, 'milestone', 'Day one. Weighed in at 201 and wrote down the goals: 180 lb, a sub-25 5K and 500 miles.'),
    (6, 'note', 'First week done. Protein is the hard one; adding Greek yogurt at breakfast.'),
    (26, 'milestone', 'First 5K time trial: 26:48.'),
    (33, 'note', 'Swapped soda for sparkling water. Two weeks without it.'),
    (44, 'milestone', 'Down 5 lb since the start.'),
    (50, 'note', 'Long runs are getting easier. Trying a slower first mile.'),
    (61, 'milestone', '5K in 25:41, over a minute faster. Sub-25 looks possible.')
  ) as v(day, kind, body)
  where start + v.day < today;

  -- A long-term goal built up by hand-entered hours.
  with goal as (
    insert into public.long_term_goals (campaign_id, goal_key, name, unit, target, start_date, target_date)
    values (cid, 'hours', 'Hours studied', 'hours', 300, start, target)
    returning id
  )
  insert into public.long_term_entries (campaign_id, goal_id, local_date, amount, note)
  select cid, goal.id, day::date,
    1 + round(public.demo_noise('hrs' || (day::date - start)) * 8) / 4,
    case when public.demo_noise('hn' || (day::date - start)) < 0.15 then 'Finished a course module.' else '' end
  from goal, generate_series(start, today - 1, interval '1 day') day
  where extract(isodow from day) <= 5 and public.demo_noise('hs' || (day::date - start)) > 0.15;
end $$;

revoke all on function public.reset_demo_data() from public, anon, authenticated;
revoke all on function public.demo_noise(text) from public, anon, authenticated;

select public.reset_demo_data();

-- Refresh the demo every day at 09:00 UTC, if pg_cron is available.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('refresh-demo-data', '0 9 * * *', 'select public.reset_demo_data()');
exception when others then
  raise notice 'pg_cron is not available (%). Run select public.reset_demo_data(); to refresh the demo.', sqlerrm;
end $$;
