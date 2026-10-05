-- "Partial" outcome for planned workouts that were started but fell short,
-- plus a one-time cleanup of runs imported twice (Strava and Intervals.icu
-- at the same moment) on Jan 5.

alter table public.training_sessions drop constraint if exists training_sessions_outcome_check;
alter table public.training_sessions add constraint training_sessions_outcome_check
  check (outcome in ('completed','partial','modified','missed'));

-- Strava copies of runs that also arrived from Intervals.icu.
delete from public.runs s
using public.runs i
where s.campaign_id = i.campaign_id
  and s.source = 'strava'
  and i.source = 'intervals'
  and s.local_date = i.local_date
  and abs(s.distance_m - i.distance_m) <= i.distance_m * 0.03;

-- Sessions the sync marked "completed" automatically; the next sync recreates
-- them with the planned-vs-actual result.
delete from public.training_sessions
where planned_workout_id is not null
  and actual_notes like '% from Garmin.';
update public.intervals_connections set last_pulled_at = null;

-- One recorded session per planned workout, so simultaneous syncs can't
-- record the same one twice. Manual sessions leave planned_workout_id null.
delete from public.training_sessions a
using public.training_sessions b
where a.planned_workout_id is not null
  and a.planned_workout_id = b.planned_workout_id
  and a.created_at > b.created_at;
alter table public.training_sessions
  add constraint training_sessions_planned_unique unique (planned_workout_id);
