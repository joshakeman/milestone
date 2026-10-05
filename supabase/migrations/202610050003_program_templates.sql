-- Training maxes and editable assistance templates for imported programs.
-- planned_workouts.slot names the template (e.g. "press") whose assistance
-- exercises are appended when the workout is shown or recorded.

alter table public.programs
  add column training_maxes jsonb not null default '{}'::jsonb
    check (jsonb_typeof(training_maxes) = 'object'),
  add column assistance jsonb not null default '{}'::jsonb
    check (jsonb_typeof(assistance) = 'object');

alter table public.planned_workouts
  add column slot text check (slot is null or length(slot) between 1 and 40);
