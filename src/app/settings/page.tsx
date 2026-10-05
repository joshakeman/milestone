import Link from "next/link";
import { disconnectStravaAction, signOut } from "@/app/actions";
import { StravaSyncForm } from "@/components/strava-sync-form";
import { getConnection, stravaConfigured } from "@/lib/strava";
import { OrdersForm } from "@/components/orders-form";
import { requireCampaign, getOrders } from "@/lib/data";
import { ordersForDate, shortDate } from "@/lib/domain";

const STRAVA_MESSAGES: Record<string, string> = {
  connected:
    "Strava connected. Your runs since the campaign start are imported.",
  cancelled: "Strava connection cancelled.",
  expired: "That Strava sign-in expired. Try connecting again.",
  scope:
    "Strava needs permission to read your activities. Try again and leave that box ticked.",
  failed: "Strava connection failed. Try again.",
  unconfigured: "Strava keys aren't set up on the server yet.",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ strava?: string }>;
}) {
  const { db, campaign, today, user } = await requireCampaign();
  const { strava: stravaStatus } = await searchParams;
  const strava = await getConnection(db, campaign.id);
  const versions = await getOrders(campaign.id, db);
  const active = ordersForDate(versions, today, true);
  return (
    <>
      <p className="eyebrow">Standing instructions</p>
      <h1>CAMPAIGN SETTINGS</h1>
      <div className="grid two" style={{ alignItems: "start" }}>
        <section>
          <h2>DAILY ORDERS</h2>
          <OrdersForm orders={active} />
        </section>
        <section className="panel" id="strava">
          <p className="eyebrow">Garmin via Strava</p>
          <h2>STRAVA</h2>
          {stravaStatus && STRAVA_MESSAGES[stravaStatus] && (
            <p role="status">{STRAVA_MESSAGES[stravaStatus]}</p>
          )}
          {strava ? (
            <>
              <p>
                Connected
                {strava.athlete_name ? ` as ${strava.athlete_name}` : ""}. Runs
                sync automatically when you open HQ or Running.
                {strava.last_synced_at &&
                  ` Last synced ${new Date(strava.last_synced_at).toLocaleString("en-US", { timeZone: campaign.timezone, dateStyle: "medium", timeStyle: "short" })}.`}
              </p>
              <StravaSyncForm />
              <form action={disconnectStravaAction}>
                <button className="button button-secondary">
                  Disconnect Strava
                </button>
              </form>
            </>
          ) : stravaConfigured() ? (
            <>
              <p>
                Runs your Garmin sends to Strava are imported into the Running
                log and count toward 500 miles. Imported runs can be edited like
                any other.
              </p>
              <Link
                className="button button-gold"
                href="/strava/connect"
                prefetch={false}
              >
                Connect Strava
              </Link>
            </>
          ) : (
            <p className="subtle">
              Add STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET to the server
              environment to enable Strava.
            </p>
          )}
        </section>
        <aside className="panel panel-dark">
          <p className="eyebrow">Campaign file</p>
          <h2>{campaign.name}</h2>
          <p>
            Start: {shortDate(campaign.start_date)}
            <br />
            Target: {shortDate(campaign.target_date)}
            <br />
            Timezone: {campaign.timezone}
          </p>
          <p className="subtle">Account: {user.email}</p>
          <p>
            <a className="button button-secondary" href="/export" download>
              Download all data
            </a>
          </p>
          <p className="subtle">
            A complete JSON copy of every record. Keep one somewhere safe now
            and then.
          </p>
          <form action={signOut}>
            <button className="button button-gold">Sign out</button>
          </form>
        </aside>
      </div>
    </>
  );
}
