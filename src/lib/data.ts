import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient, isConfigured } from "@/lib/supabase/server";
import {
  DEFAULT_ORDERS,
  LIFTS,
  type Goal,
  START,
  TARGET,
  ZONE,
  todayInZone,
} from "@/lib/domain";
import type { LiftTarget } from "@/lib/program";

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
    const created = await db
      .from("campaigns")
      .insert({
        owner_id: user.id,
        name: "The Campaign",
        start_date: START,
        target_date: TARGET,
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
          effective_from: START,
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
) {
  const program = (workout.programs ?? {}) as {
    training_maxes?: Record<string, number>;
    assistance?: Record<string, LiftTarget[]>;
  };
  return {
    maxes,
    trainingMaxes: program.training_maxes ?? {},
    assistance: program.assistance ?? {},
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
