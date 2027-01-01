// Intervals.icu sync, server only. The app pushes upcoming planned runs to
// Intervals.icu (which forwards them to Garmin) and pulls completed runs back.
import { createClient } from "@/lib/supabase/server";
import { shiftDate, todayInZone } from "@/lib/domain";
import {
  activityToRun,
  EVENT_PREFIX,
  gradeRun,
  isDuplicate,
  LEGACY_EVENT_PREFIX,
  workoutToEvent,
  type IntervalsActivity,
} from "@/lib/intervals-map";
import type { RunTarget } from "@/lib/program";
import { getCurrentFiveK } from "@/lib/data";

type Db = Awaited<ReturnType<typeof createClient>>;
type Campaign = { id: string; start_date: string; timezone: string };
const API = "https://intervals.icu/api/v1/athlete/0";
const PULL_EVERY_MS = 15 * 60 * 1000;

// Intervals.icu allows about 10 requests a second; on 429 wait as told
// (briefly) and try again.
async function call(
  apiKey: string,
  path: string,
  init: RequestInit = {},
  attempt = 0,
): Promise<unknown> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Basic ${Buffer.from(`API_KEY:${apiKey}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
  }).catch(() => {
    throw new Error("Couldn't reach Intervals.icu. Try again in a minute.");
  });
  if (response.status === 429 && attempt < 3) {
    const wait = Math.min(5, Number(response.headers.get("retry-after")) || 1);
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
    return call(apiKey, path, init, attempt + 1);
  }
  if (response.status === 401 || response.status === 403)
    throw new Error("Intervals.icu rejected the API key.");
  if (response.status === 429)
    throw new Error(
      "Intervals.icu is busy (rate limited). Try Sync now in a minute.",
    );
  if (!response.ok)
    throw new Error(`Intervals.icu request failed (${response.status}).`);
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

export async function getIntervals(db: Db, campaignId: string) {
  const { data, error } = await db
    .from("intervals_connections")
    .select("*")
    .eq("campaign_id", campaignId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as {
    api_key: string;
    athlete_name: string;
    last_pulled_at: string | null;
    last_pushed_at: string | null;
  } | null;
}

export async function connectIntervals(
  db: Db,
  campaignId: string,
  apiKey: string,
) {
  const athlete = (await call(apiKey, "")) as { name?: string };
  const result = await db.from("intervals_connections").upsert({
    campaign_id: campaignId,
    api_key: apiKey,
    athlete_name: athlete.name ?? "",
    last_pulled_at: null,
  });
  if (result.error) throw new Error(result.error.message);
}

export async function disconnectIntervals(db: Db, campaignId: string) {
  const result = await db
    .from("intervals_connections")
    .delete()
    .eq("campaign_id", campaignId);
  if (result.error) throw new Error(result.error.message);
}

// Intervals.icu drops pace targets from workouts it sends to Garmin unless
// the Run threshold pace is set, so keep it in step with the current 5K
// (threshold is roughly 5K pace + 6%).
async function setThresholdPace(apiKey: string, fiveKPerMile: number) {
  const settings = (await call(apiKey, "/sport-settings")) as Array<{
    id: number;
    types?: string[];
    threshold_pace?: number | null;
  }>;
  const run = settings.find((s) => s.types?.includes("Run"));
  if (!run) return;
  const metresPerSecond =
    Math.round((1609.344 / (fiveKPerMile * 1.06)) * 10000) / 10000;
  if (
    run.threshold_pace &&
    Math.abs(run.threshold_pace - metresPerSecond) < 0.005
  )
    return;
  await call(apiKey, `/sport-settings/${run.id}`, {
    method: "PUT",
    body: JSON.stringify({ threshold_pace: metresPerSecond }),
  });
}

// Makes Intervals.icu's upcoming workouts match the app's planned runs:
// upserts each by workout id and removes ones the app no longer plans.
export async function pushPlannedRuns(db: Db, campaign: Campaign) {
  const connection = await getIntervals(db, campaign.id);
  if (!connection) return null;
  const today = todayInZone(campaign.timezone);
  const planned = await db
    .from("planned_workouts")
    .select("id,local_date,title,prescription,run_target")
    .eq("campaign_id", campaign.id)
    .eq("kind", "run")
    .gte("local_date", today)
    .order("local_date");
  if (planned.error) throw new Error(planned.error.message);
  const fiveK = await getCurrentFiveK(campaign.id, db);
  const events = (planned.data ?? []).map((w) =>
    workoutToEvent(
      { ...w, run_target: w.run_target as RunTarget | null },
      fiveK?.perMile ?? null,
    ),
  );
  if (fiveK) await setThresholdPace(connection.api_key, fiveK.perMile);
  // Intervals.icu only re-sends a workout to Garmin when the event is
  // recreated, so changed workouts are deleted and created again rather than
  // updated in place. Unchanged ones are left alone.
  const existing = (await call(
    connection.api_key,
    `/events?oldest=${today}&newest=${shiftDate(today, 400)}&category=WORKOUT`,
  )) as Array<{
    id: number;
    external_id?: string | null;
    name?: string;
    description?: string;
    start_date_local?: string;
  }>;
  const ours = existing.filter(
    (e) =>
      e.external_id?.startsWith(EVENT_PREFIX) ||
      e.external_id?.startsWith(LEGACY_EVENT_PREFIX),
  );
  const byId = new Map(ours.map((e) => [e.external_id!, e]));
  const unchanged = new Set(
    events
      .filter((e) => {
        const current = byId.get(e.external_id);
        return (
          current &&
          current.name === e.name &&
          (current.description ?? "") === e.description &&
          current.start_date_local?.slice(0, 10) ===
            e.start_date_local.slice(0, 10)
        );
      })
      .map((e) => e.external_id),
  );
  const toDelete = ours.filter((e) => !unchanged.has(e.external_id!));
  const toCreate = events.filter((e) => !unchanged.has(e.external_id));
  if (toDelete.length)
    await call(connection.api_key, "/events/bulk-delete", {
      method: "PUT",
      body: JSON.stringify(toDelete.map((e) => ({ id: e.id }))),
    });
  if (toCreate.length)
    await call(connection.api_key, "/events/bulk", {
      method: "POST",
      body: JSON.stringify(toCreate),
    });
  const wanted = new Set(events.map((e) => e.external_id));
  const stale = toDelete.filter((e) => !wanted.has(e.external_id!));
  await db
    .from("intervals_connections")
    .update({ last_pushed_at: new Date().toISOString() })
    .eq("campaign_id", campaign.id);
  return {
    pushed: events.length,
    resent: toCreate.length,
    removed: stale.length,
  };
}

// Imports completed runs since the last pull (3-day overlap) and marks the
// day's planned run as done when one is waiting.
export async function pullRuns(
  db: Db,
  campaign: Campaign,
  options: { force?: boolean } = {},
) {
  const connection = await getIntervals(db, campaign.id);
  if (!connection) return null;
  if (
    !options.force &&
    connection.last_pulled_at &&
    Date.now() - Date.parse(connection.last_pulled_at) < PULL_EVERY_MS
  )
    return null;
  const today = todayInZone(campaign.timezone);
  const since = connection.last_pulled_at
    ? shiftDate(connection.last_pulled_at.slice(0, 10), -3)
    : campaign.start_date;
  const oldest = since > campaign.start_date ? since : campaign.start_date;
  const activities = (await call(
    connection.api_key,
    `/activities?oldest=${oldest}&newest=${today}`,
  )) as IntervalsActivity[];
  const existing = await db
    .from("runs")
    .select("local_date,distance_m,external_id")
    .eq("campaign_id", campaign.id)
    .gte("local_date", oldest);
  if (existing.error) throw new Error(existing.error.message);
  const known = new Set((existing.data ?? []).map((r) => r.external_id));
  const fresh = [];
  for (const activity of activities) {
    const run = activityToRun(activity, campaign.start_date);
    if (!run || known.has(run.external_id)) continue;
    if (isDuplicate(run, [...(existing.data ?? []), ...fresh])) continue;
    fresh.push(run);
  }
  if (fresh.length) {
    const inserted = await db.from("runs").upsert(
      fresh.map((run) => ({
        ...run,
        id: crypto.randomUUID(),
        campaign_id: campaign.id,
      })),
      { onConflict: "campaign_id,external_id", ignoreDuplicates: true },
    );
    if (inserted.error) throw new Error(inserted.error.message);
  }
  const newFiveK = await gradePlannedRuns(db, campaign.id, oldest);
  // A new measured 5K changes every upcoming pace, so re-send the plan.
  if (newFiveK) await pushPlannedRuns(db, campaign);
  await db
    .from("intervals_connections")
    .update({ last_pulled_at: new Date().toISOString() })
    .eq("campaign_id", campaign.id);
  return { added: fresh.length };
}

// For each day since `oldest` with Garmin runs and a planned run that has no
// recorded session yet, records the session as completed or partial.
async function gradePlannedRuns(
  db: Db,
  campaignId: string,
  oldest: string,
): Promise<boolean> {
  const [runs, planned, sessions] = await Promise.all([
    db
      .from("runs")
      .select("id,local_date,distance_m,duration_seconds,benchmark")
      .eq("campaign_id", campaignId)
      .eq("source", "intervals")
      .gte("local_date", oldest),
    db
      .from("planned_workouts")
      .select("id,local_date,title,prescription,position,run_target")
      .eq("campaign_id", campaignId)
      .eq("kind", "run")
      .gte("local_date", oldest)
      .order("position"),
    db
      .from("training_sessions")
      .select("planned_workout_id")
      .eq("campaign_id", campaignId)
      .gte("local_date", oldest),
  ]);
  if (runs.error || planned.error || sessions.error) return false;
  const done = new Set((sessions.data ?? []).map((s) => s.planned_workout_id));
  const byDate = new Map<
    string,
    { distance_m: number; duration_seconds: number }
  >();
  for (const run of runs.data ?? []) {
    const day = byDate.get(run.local_date) ?? {
      distance_m: 0,
      duration_seconds: 0,
    };
    day.distance_m += Number(run.distance_m);
    day.duration_seconds += run.duration_seconds;
    byDate.set(run.local_date, day);
  }
  const rows = [];
  for (const [date, actual] of byDate) {
    const workout = (planned.data ?? []).find(
      (w) => w.local_date === date && !done.has(w.id),
    );
    if (!workout) continue;
    const grade = gradeRun(workout.run_target as RunTarget | null, actual);
    rows.push({
      id: crypto.randomUUID(),
      campaign_id: campaignId,
      local_date: date,
      kind: "run",
      title: workout.title,
      prescription: workout.prescription,
      outcome: grade.outcome,
      actual_notes: grade.note,
      planned_workout_id: workout.id,
    });
  }
  if (rows.length)
    await db.from("training_sessions").upsert(rows, {
      onConflict: "planned_workout_id",
      ignoreDuplicates: true,
    });

  // A planned 5K race or time trial run at 4.9 km or more becomes a measured
  // 5K, which resets the paces in the running plan.
  let newFiveK = false;
  for (const row of rows) {
    const workout = (planned.data ?? []).find(
      (w) => w.id === row.planned_workout_id,
    );
    const target = workout?.run_target as RunTarget | null;
    if (target?.type !== "race") continue;
    const longest = (runs.data ?? [])
      .filter((r) => r.local_date === row.local_date)
      .sort((a, b) => Number(b.distance_m) - Number(a.distance_m))[0];
    if (!longest || longest.benchmark || Number(longest.distance_m) < 4900)
      continue;
    const marked = await db
      .from("runs")
      .update({ benchmark: "5k", kind: "race" })
      .eq("id", longest.id)
      .is("benchmark", null);
    if (!marked.error) newFiveK = true;
  }
  return newFiveK;
}

// Background pull on page views; never breaks the page.
export async function pullRunsQuietly(db: Db, campaign: Campaign) {
  try {
    return await pullRuns(db, campaign);
  } catch {
    return null;
  }
}

// Page-view sync: Intervals.icu when connected (it already has Garmin runs),
// otherwise Strava. One source at a time so a run can't arrive twice at once.
export async function syncRunsQuietly(db: Db, campaign: Campaign) {
  try {
    if (await getIntervals(db, campaign.id))
      return await pullRuns(db, campaign);
    const { syncStravaQuietly } = await import("@/lib/strava");
    return await syncStravaQuietly(db, campaign);
  } catch {
    return null;
  }
}
