import { requireCampaign } from "@/lib/data";

const TABLES = [
  "daily_check_ins",
  "runs",
  "strength_entries",
  "training_sessions",
  "weekly_plan_entries",
  "journal_entries",
  "daily_order_versions",
] as const;

// Full copy of the signed-in owner's campaign, read through their own session
// so row-level security still applies.
export async function GET() {
  const { db, campaign, today } = await requireCampaign();
  const results = await Promise.all(
    TABLES.map((table) =>
      db
        .from(table)
        .select("*")
        .eq("campaign_id", campaign.id)
        .order("created_at"),
    ),
  );
  const failed = results.find((result) => result.error);
  if (failed?.error)
    return Response.json({ error: failed.error.message }, { status: 500 });
  const body = {
    format: "campaign-hq-export",
    version: 1,
    exported_at: new Date().toISOString(),
    campaign,
    tables: Object.fromEntries(
      TABLES.map((table, index) => [table, results[index].data ?? []]),
    ),
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="campaign-hq-${today}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
