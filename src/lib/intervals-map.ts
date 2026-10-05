// Converts between campaign records and Intervals.icu. Pure for testing.
import type { RunTarget } from "./program.ts";

export const EVENT_PREFIX = "chq-";
export const LEGACY_EVENT_PREFIX = "campaign-hq-run-"; // from the old push script

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

function fallbackSteps(run: RunTarget) {
  const amount =
    run.distance_miles != null
      ? `${run.distance_miles}mi`
      : `${run.minutes ?? 30}m`;
  if (!run.pace) return `- ${run.type} ${amount}`;
  const [m, s] = run.pace.split(":").map(Number);
  const pace = m * 60 + s;
  return `- ${run.type} ${amount} ${clock(pace + 60)}/mi-${clock(pace - 30)}/mi Pace`;
}

export function workoutToEvent(workout: {
  id: string;
  local_date: string;
  title: string;
  prescription: string;
  run_target: RunTarget | null;
}) {
  const run = workout.run_target;
  const steps = run ? (run.steps ?? fallbackSteps(run)) : "";
  return {
    category: "WORKOUT",
    type: "Run",
    start_date_local: `${workout.local_date}T00:00:00`,
    name: workout.title,
    description: [workout.prescription, steps].filter(Boolean).join("\n\n"),
    external_id: `${EVENT_PREFIX}${workout.id}`,
  };
}

export type IntervalsActivity = {
  id: string | number;
  type?: string;
  start_date_local?: string;
  distance?: number | null;
  moving_time?: number | null;
  elapsed_time?: number | null;
  name?: string | null;
};
const RUNS = new Set(["Run", "TrailRun", "VirtualRun"]);

export function activityToRun(
  activity: IntervalsActivity,
  campaignStart: string,
) {
  if (!RUNS.has(activity.type ?? "")) return null;
  const local_date = (activity.start_date_local ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(local_date) || local_date < campaignStart)
    return null;
  const distance_m = Math.round(Number(activity.distance ?? 0) * 100) / 100;
  const duration_seconds = Math.round(
    Number(activity.moving_time || activity.elapsed_time || 0),
  );
  if (!(distance_m > 0 && distance_m < 1_000_000)) return null;
  if (!(duration_seconds > 0 && duration_seconds < 604_800)) return null;
  return {
    local_date,
    distance_m,
    duration_seconds,
    kind: "easy",
    benchmark: null,
    notes: `${(activity.name ?? "Run").trim().slice(0, 200)} (from Garmin)`,
    source: "intervals",
    external_id: `icu-${activity.id}`,
  };
}

// Treats runs on the same day within 3% distance as the same run, so a run
// that also arrived through Strava or was typed in isn't counted twice.
export function isDuplicate(
  run: { local_date: string; distance_m: number },
  existing: Array<{ local_date: string; distance_m: number | string }>,
) {
  return existing.some(
    (e) =>
      e.local_date === run.local_date &&
      Math.abs(Number(e.distance_m) - run.distance_m) <= run.distance_m * 0.03,
  );
}
