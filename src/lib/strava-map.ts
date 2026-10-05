// Maps Strava activities onto campaign runs. Pure so it can be unit tested.

export type StravaActivity = {
  id: number;
  name: string;
  sport_type?: string;
  type?: string;
  start_date_local: string;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  workout_type?: number | null;
};

const RUN_TYPES = new Set(["Run", "TrailRun", "VirtualRun"]);

export function activityToRun(activity: StravaActivity, campaignStart: string) {
  if (!RUN_TYPES.has(activity.sport_type ?? activity.type ?? "")) return null;
  const local_date = activity.start_date_local.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(local_date) || local_date < campaignStart)
    return null;
  const distance_m = Math.round(activity.distance * 100) / 100;
  const duration_seconds = Math.round(
    activity.moving_time || activity.elapsed_time,
  );
  if (!(distance_m > 0 && distance_m < 1_000_000)) return null;
  if (!(duration_seconds > 0 && duration_seconds < 604_800)) return null;
  // Strava run workout types: 1 race, 2 long run, 3 workout.
  const kind =
    activity.workout_type === 1
      ? "race"
      : activity.workout_type === 2
        ? "long"
        : activity.workout_type === 3
          ? "tempo"
          : "easy";
  const benchmark =
    kind === "race" && distance_m >= 4990 && distance_m <= 5300 ? "5k" : null;
  return {
    local_date,
    distance_m,
    duration_seconds,
    kind,
    benchmark,
    notes: `${activity.name.trim().slice(0, 200)} (from Strava)`,
    source: "strava",
    external_id: String(activity.id),
  };
}
