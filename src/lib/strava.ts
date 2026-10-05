// Strava OAuth and run sync. Server only: uses the client secret and the
// stored tokens, which never reach the browser.
import { createClient } from "@/lib/supabase/server";
import { activityToRun, type StravaActivity } from "@/lib/strava-map";
import { isDuplicate } from "@/lib/intervals-map";

type Db = Awaited<ReturnType<typeof createClient>>;
const API = "https://www.strava.com/api/v3";
const SYNC_EVERY_MS = 15 * 60 * 1000;

export function stravaConfigured() {
  return Boolean(
    process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET,
  );
}

export function authorizeUrl(origin: string, state: string) {
  const url = new URL("https://www.strava.com/oauth/authorize");
  url.searchParams.set("client_id", process.env.STRAVA_CLIENT_ID!);
  url.searchParams.set("redirect_uri", `${origin}/strava/callback`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("approval_prompt", "auto");
  url.searchParams.set("scope", "activity:read_all");
  url.searchParams.set("state", state);
  return url.toString();
}

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  athlete?: { id: number; firstname?: string; lastname?: string };
};

async function tokenRequest(params: Record<string, string>) {
  const response = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.STRAVA_CLIENT_ID!,
      client_secret: process.env.STRAVA_CLIENT_SECRET!,
      ...params,
    }),
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(`Strava sign-in failed (${response.status}).`);
  return (await response.json()) as TokenResponse;
}

export async function connectWithCode(
  db: Db,
  campaignId: string,
  code: string,
) {
  const token = await tokenRequest({ code, grant_type: "authorization_code" });
  if (!token.athlete) throw new Error("Strava didn't return an athlete.");
  const result = await db.from("strava_connections").upsert({
    campaign_id: campaignId,
    athlete_id: token.athlete.id,
    athlete_name: [token.athlete.firstname, token.athlete.lastname]
      .filter(Boolean)
      .join(" "),
    access_token: token.access_token,
    refresh_token: token.refresh_token,
    expires_at: new Date(token.expires_at * 1000).toISOString(),
    last_synced_at: null,
  });
  if (result.error) throw new Error(result.error.message);
}

type Connection = {
  campaign_id: string;
  access_token: string;
  refresh_token: string;
  expires_at: string;
  last_synced_at: string | null;
};

async function freshToken(db: Db, connection: Connection) {
  if (Date.parse(connection.expires_at) - Date.now() > 120_000)
    return connection.access_token;
  const token = await tokenRequest({
    grant_type: "refresh_token",
    refresh_token: connection.refresh_token,
  });
  const result = await db
    .from("strava_connections")
    .update({
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      expires_at: new Date(token.expires_at * 1000).toISOString(),
    })
    .eq("campaign_id", connection.campaign_id);
  if (result.error) throw new Error(result.error.message);
  return token.access_token;
}

export async function getConnection(db: Db, campaignId: string) {
  const { data, error } = await db
    .from("strava_connections")
    .select("*")
    .eq("campaign_id", campaignId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as (Connection & { athlete_name: string }) | null;
}

// Imports new Strava runs since the last sync (with a 3-day overlap so late
// uploads are caught). Existing runs are never overwritten, so edits stick.
export async function syncStrava(
  db: Db,
  campaign: { id: string; start_date: string },
  options: { force?: boolean } = {},
) {
  const connection = await getConnection(db, campaign.id);
  if (!connection || !stravaConfigured()) return null;
  if (
    !options.force &&
    connection.last_synced_at &&
    Date.now() - Date.parse(connection.last_synced_at) < SYNC_EVERY_MS
  )
    return null;
  const token = await freshToken(db, connection);
  const startEpoch =
    Date.parse(`${campaign.start_date}T00:00:00Z`) / 1000 - 86400;
  const lastEpoch = connection.last_synced_at
    ? Date.parse(connection.last_synced_at) / 1000 - 3 * 86400
    : startEpoch;
  const after = Math.floor(Math.max(startEpoch, lastEpoch));
  const runs = [];
  for (let page = 1; page <= 5; page++) {
    const response = await fetch(
      `${API}/athlete/activities?after=${after}&per_page=100&page=${page}`,
      { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
    );
    if (response.status === 401)
      throw new Error("Strava access was revoked. Connect Strava again.");
    if (!response.ok)
      throw new Error(`Strava sync failed (${response.status}).`);
    const activities = (await response.json()) as StravaActivity[];
    for (const activity of activities) {
      const run = activityToRun(activity, campaign.start_date);
      if (run)
        runs.push({
          ...run,
          id: crypto.randomUUID(),
          campaign_id: campaign.id,
        });
    }
    if (activities.length < 100) break;
  }
  const existing = await db
    .from("runs")
    .select("local_date,distance_m,external_id")
    .eq("campaign_id", campaign.id)
    .gte("local_date", campaign.start_date);
  if (existing.error) throw new Error(existing.error.message);
  const known = new Set((existing.data ?? []).map((r) => r.external_id));
  const fresh: typeof runs = [];
  for (const run of runs)
    if (
      !known.has(run.external_id) &&
      !isDuplicate(run, [...(existing.data ?? []), ...fresh])
    )
      fresh.push(run);
  runs.splice(0, runs.length, ...fresh);
  let added = 0;
  if (runs.length) {
    const result = await db
      .from("runs")
      .upsert(runs, {
        onConflict: "campaign_id,external_id",
        ignoreDuplicates: true,
      })
      .select("id");
    if (result.error) throw new Error(result.error.message);
    added = result.data?.length ?? 0;
  }
  await db
    .from("strava_connections")
    .update({ last_synced_at: new Date().toISOString() })
    .eq("campaign_id", campaign.id);
  return { added, seen: runs.length };
}

// Background sync on page views; never breaks the page.
export async function syncStravaQuietly(
  db: Db,
  campaign: { id: string; start_date: string },
) {
  try {
    return await syncStrava(db, campaign);
  } catch {
    return null;
  }
}

export async function disconnectStrava(db: Db, campaignId: string) {
  const connection = await getConnection(db, campaignId);
  if (!connection) return;
  try {
    await fetch("https://www.strava.com/oauth/deauthorize", {
      method: "POST",
      headers: { Authorization: `Bearer ${connection.access_token}` },
      cache: "no-store",
    });
  } catch {
    // Removing our copy of the tokens is what matters.
  }
  const result = await db
    .from("strava_connections")
    .delete()
    .eq("campaign_id", campaignId);
  if (result.error) throw new Error(result.error.message);
}
