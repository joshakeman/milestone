import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient, isConfigured } from "@/lib/supabase/server";
import { DEFAULT_ORDERS, START, TARGET, ZONE, todayInZone } from "@/lib/domain";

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
    .select("order_key,effective_from,threshold,active")
    .eq("campaign_id", campaignId);
  if (error) throw new Error(error.message);
  return data ?? [];
}
