import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireCampaign } from "@/lib/data";
import { connectWithCode, syncStrava } from "@/lib/strava";

export async function GET(request: Request) {
  const { db, campaign } = await requireCampaign();
  const params = new URL(request.url).searchParams;
  const store = await cookies();
  const expected = store.get("strava_state")?.value;
  store.delete({ name: "strava_state", path: "/strava" });
  const code = params.get("code");
  if (params.get("error") || !code) redirect("/settings?strava=cancelled");
  if (!expected || params.get("state") !== expected)
    redirect("/settings?strava=expired");
  if (!(params.get("scope") ?? "").includes("activity:read"))
    redirect("/settings?strava=scope");
  let outcome = "connected";
  try {
    await connectWithCode(db, campaign.id, code);
    await syncStrava(db, campaign, { force: true });
  } catch {
    outcome = "failed";
  }
  revalidatePath("/", "layout");
  redirect(`/settings?strava=${outcome}`);
}
