-- Daily subjective well-being, 1 (worst) to 10 (best). Recorded on the
-- check-in and charted over time; it is a measure, not a goal.
alter table public.daily_check_ins
  add column wellbeing smallint check (wellbeing between 1 and 10);
