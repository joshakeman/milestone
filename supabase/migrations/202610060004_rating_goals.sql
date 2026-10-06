-- 1–10 rating goals. A rating with a target (met at or above it) counts
-- toward the day's score; without one it is tracked and charted only.

-- Replace the kind and target checks (their names were auto-generated).
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.daily_goals'::regclass
      and contype = 'c'
      and (pg_get_constraintdef(oid) like '%kind%' )
  loop
    execute format('alter table public.daily_goals drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.daily_goals add constraint daily_goals_kind_check
  check (kind in ('check','at_least','at_most','rating'));
alter table public.daily_goals add constraint daily_goals_target_check
  check (
    (kind = 'check' and target is null)
    or (kind in ('at_least','at_most') and target is not null)
    or (kind = 'rating' and (target is null or target between 1 and 10))
  );
