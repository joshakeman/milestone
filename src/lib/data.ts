import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient, isConfigured } from "@/lib/supabase/server";
import {
  DEFAULT_ORDERS,
  LIFTS,
  type Goal,
  type LongTermGoal,
  shiftDate,
  ZONE,
  todayInZone,
} from "@/lib/domain";
import { fiveKPacePerMile, parseClock, type LiftTarget } from "@/lib/program";

export async function requireCampaign() {
  await connection();
  if (!isConfigured()) redirect("/setup");
  const db = await createClient();
  const {
    data: { user },
    error: authError,
  } = await db.auth.getUser();
  if (authError || !user) redirect("/login");
  const campaignLookup = await db
    .from("campaigns")
    .select("*")
    .eq("owner_id", user.id)
    .maybeSingle();
  if (campaignLookup.error) throw new Error(campaignLookup.error.message);
  let campaign = campaignLookup.data;
  if (!campaign) {
    // A new account's campaign starts today and runs 39 weeks.
    const start = todayInZone(ZONE);
    const created = await db
      .from("campaigns")
      .insert({
        owner_id: user.id,
        name: "My campaign",
        start_date: start,
        target_date: shiftDate(start, 273),
        timezone: ZONE,
      })
      .select("*")
      .single();
    if (created.error) {
      const retry = await db
        .from("campaigns")
        .select("*")
        .eq("owner_id", user.id)
        .single();
      if (retry.error) throw new Error(created.error.message);
      campaign = retry.data;
    } else campaign = created.data;
    if (campaign)
      await db.from("daily_order_versions").upsert(
        DEFAULT_ORDERS.map((o) => ({
          campaign_id: campaign!.id,
          order_key: o.key,
          effective_from: campaign!.start_date,
          threshold: o.threshold,
          active: true,
        })),
        {
          onConflict: "campaign_id,order_key,effective_from",
          ignoreDuplicates: true,
        },
      );
  }
  if (!campaign) throw new Error("Campaign could not be created.");
  return { db, campaign, user, today: todayInZone(campaign.timezone) };
}

export async function getOrders(
  campaignId: string,
  db: Awaited<ReturnType<typeof createClient>>,
) {
  const { data, error } = await db
    .from("daily_order_versions")
    .select("order_key,effective_from,threshold,active,label")
    .eq("campaign_id", campaignId);
  if (error) throw new Error(error.message);
  return data ?? [];
}

// Latest recorded benchmark per lift, falling back to the plan's estimate.
// Program percentages are taken from these.
export async function getMaxes(
  campaignId: string,
  db: Awaited<ReturnType<typeof createClient>>,
) {
  const { data, error } = await db
    .from("strength_entries")
    .select("lift,benchmark_lb,basis,local_date")
    .eq("campaign_id", campaignId)
    .order("local_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return LIFTS.map((lift) => {
    const latest = data?.find((row) => row.lift === lift.key);
    return {
      key: lift.key,
      name: lift.name,
      value: latest ? Number(latest.benchmark_lb) : lift.baseline,
      source: latest ? `${latest.basis} ${latest.local_date}` : "plan estimate",
    };
  });
}
export function maxesByLift(maxes: Awaited<ReturnType<typeof getMaxes>>) {
  return Object.fromEntries(maxes.map((m) => [m.key, m.value]));
}

// Resolution context for a planned workout fetched with its program embedded
// (select "*, programs(training_maxes,assistance)").
export function workoutContext(
  workout: { programs?: unknown },
  maxes: Record<string, number>,
  fiveKPerMile: number | null = null,
) {
  const program = (workout.programs ?? {}) as {
    training_maxes?: Record<string, number>;
    assistance?: Record<string, LiftTarget[]>;
  };
  return {
    maxes,
    trainingMaxes: program.training_maxes ?? {},
    assistance: program.assistance ?? {},
    fiveKPerMile,
  };
}

// Every version of the custom daily goals; callers pick by date.
export async function getGoals(
  campaignId: string,
  db: Awaited<ReturnType<typeof createClient>>,
) {
  const { data, error } = await db
    .from("daily_goals")
    .select(
      "goal_key,label,kind,target,unit,position,effective_from,effective_until",
    )
    .eq("campaign_id", campaignId)
    .order("position");
  if (error) throw new Error(error.message);
  return (data ?? []) as Goal[];
}

// The 5K that sets running paces: the latest run logged as a measured 5K,
// otherwise the baseline in an active running program.
export async function getCurrentFiveK(
  campaignId: string,
  db: Awaited<ReturnType<typeof createClient>>,
) {
  const [latest, programs] = await Promise.all([
    db
      .from("runs")
      .select("local_date,distance_m,duration_seconds")
      .eq("campaign_id", campaignId)
      .eq("benchmark", "5k")
      .order("local_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("programs")
      .select("baseline:source->>baseline_5k")
      .eq("campaign_id", campaignId)
      .is("archived_at", null),
  ]);
  if (latest.data) {
    const miles = Number(latest.data.distance_m) / 1609.344;
    const perMile = latest.data.duration_seconds / miles;
    return {
      perMile,
      fiveKSeconds: perMile * (5000 / 1609.344),
      source: `measured ${latest.data.local_date}`,
    };
  }
  for (const p of (programs.data ?? []) as Array<{ baseline: string | null }>) {
    const seconds = parseClock(p.baseline);
    if (seconds)
      return {
        perMile: fiveKPacePerMile(seconds),
        fiveKSeconds: seconds,
        source: "program baseline",
      };
  }
  return null;
}

// Active long-term goals with the total logged between each goal's start
// and target dates.
export async function getLongTermGoals(
  campaignId: string,
  db: Awaited<ReturnType<typeof createClient>>,
) {
  const goals = await db
    .from("long_term_goals")
    .select("id,goal_key,name,unit,target,start_date,target_date,revision")
    .eq("campaign_id", campaignId)
    .eq("active", true)
    .order("created_at");
  // Before the long-term migration is applied, show nothing instead of failing.
  if (goals.error?.code === "PGRST205" || goals.error?.code === "42P01")
    return [];
  if (goals.error) throw new Error(goals.error.message);
  // Timer sessions add up to thousands of rows, past Supabase's 1,000-row
  // page, so read every page.
  const entries: Array<{
    goal_id: string;
    local_date: string;
    amount: number;
  }> = [];
  for (let from = 0; ; from += 1000) {
    const page = await db
      .from("long_term_entries")
      .select("goal_id,local_date,amount")
      .eq("campaign_id", campaignId)
      .order("id")
      .range(from, from + 999);
    if (page.error) throw new Error(page.error.message);
    entries.push(...(page.data ?? []));
    if ((page.data ?? []).length < 1000) break;
  }
  return (goals.data ?? []).map((goal) => ({
    ...(goal as LongTermGoal & { revision: number }),
    target: Number(goal.target),
    done: entries
      .filter(
        (e) =>
          e.goal_id === goal.id &&
          e.local_date >= goal.start_date &&
          e.local_date <= goal.target_date,
      )
      .reduce((sum, e) => sum + Number(e.amount), 0),
  }));
}
