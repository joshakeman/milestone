import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireCampaign } from "@/lib/data";
import { authorizeUrl, stravaConfigured } from "@/lib/strava";

// Starts Strava sign-in. The state cookie ties the callback to this browser.
export async function GET(request: Request) {
  await requireCampaign();
  if (!stravaConfigured()) redirect("/settings?strava=unconfigured");
  const state = crypto.randomUUID();
  (await cookies()).set("strava_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
    path: "/strava",
  });
  redirect(authorizeUrl(new URL(request.url).origin, state));
}
