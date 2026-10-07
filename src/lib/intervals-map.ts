// Converts between campaign records and Intervals.icu. Pure for testing.
import { resolvePaceTokens, type RunTarget } from "./program.ts";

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
  if (run.pace.startsWith("{")) return `- ${run.type} ${amount}`;
  const [m, s] = run.pace.split(":").map(Number);
  const pace = m * 60 + s;
  return `- ${run.type} ${amount} ${clock(pace + 60)}/mi-${clock(pace - 30)}/mi Pace`;
}

export function workoutToEvent(
  workout: {
    id: string;
    local_date: string;
    title: string;
    prescription: string;
    run_target: RunTarget | null;
  },
  fiveKPerMile: number | null = null,
) {
  const run = workout.run_target;
  const steps = resolvePaceTokens(
    run ? (run.steps ?? fallbackSteps(run)) : "",
    fiveKPerMile,
  );
  const prescription = resolvePaceTokens(workout.prescription, fiveKPerMile);
  return {
    category: "WORKOUT",
    type: "Run",
    start_date_local: `${workout.local_date}T00:00:00`,
    name: workout.title,
    description: [prescription, steps].filter(Boolean).join("\n\n"),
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

const MILE = 1609.344;

// Grades the day's running against the planned run: 95% or more of the
// planned distance (or time, for time-based runs) is completed; less is
// partial, with the shortfall in the note.
export function gradeRun(
  planned: RunTarget | null,
  actual: { distance_m: number; duration_seconds: number },
) {
  const miles = actual.distance_m / MILE;
  const perMile = actual.duration_seconds / miles;
  const pace = `${Math.floor(perMile / 60)}:${String(Math.round(perMile % 60)).padStart(2, "0")}/mi`;
  const summary = `${miles.toFixed(2)} mi at ${pace}`;
  let ratio: number | null = null;
  let plan = "";
  if (planned?.distance_miles) {
    ratio = miles / planned.distance_miles;
    plan = `${planned.distance_miles} mi planned`;
  } else if (planned?.minutes) {
    ratio = actual.duration_seconds / 60 / planned.minutes;
    plan = `${planned.minutes} min planned`;
  }
  if (ratio == null || ratio >= 0.95)
    return {
      outcome: "completed" as const,
      ratio,
      note: `${summary}, from Garmin.`,
    };
  return {
    outcome: "partial" as const,
    ratio,
    note: `${summary} of ${plan} (${Math.round(ratio * 100)}%), from Garmin.`,
  };
}
