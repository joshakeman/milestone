import Link from "next/link";
import {
  disconnectIntervalsAction,
  disconnectStravaAction,
  signOut,
} from "@/app/actions";
import {
  IntervalsKeyForm,
  IntervalsSyncForm,
} from "@/components/intervals-forms";
import { getIntervals } from "@/lib/intervals";
import { HealthPanel } from "@/components/health-panel";
import { headers } from "next/headers";
import { StravaSyncForm } from "@/components/strava-sync-form";
import { getConnection, stravaConfigured } from "@/lib/strava";
import { isDemoSession } from "@/lib/demo";
import { requireCampaign, getGoals, getOrders } from "@/lib/data";
import {
  customGoalsForDate,
  goalLabel,
  ordersForDate,
  shortDate,
} from "@/lib/domain";
import { GoalsEditor, type EditableGoal } from "@/components/goals-editor";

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
  const demo = await isDemoSession();
  const [strava, intervals, healthKey] = await Promise.all([
    getConnection(db, campaign.id),
    getIntervals(db, campaign.id),
    db
      .from("ingest_tokens")
      .select("last_used_at")
      .eq("campaign_id", campaign.id)
      .maybeSingle(),
  ]);
  const host = (await headers()).get("host") ?? "localhost:3000";
  const endpoint = `${host.startsWith("localhost") ? "http" : "https"}://${host}/api/nutrition`;
  const when = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleString("en-US", {
          timeZone: campaign.timezone,
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "never";
  const [versions, allGoals] = await Promise.all([
    getOrders(campaign.id, db),
    getGoals(campaign.id, db),
  ]);
  const all: EditableGoal[] = [
    ...ordersForDate(versions, today, true).map((o) => ({
      key: o.key,
      builtin: true,
      name: o.name ?? o.label,
      label: o.label,
      kind: o.kind ?? ("check" as const),
      target: o.threshold,
      unit: o.unit ?? "",
      active: o.active,
    })),
    // Custom goals, including ratings that are tracked without a target.
    ...customGoalsForDate(allGoals, today).map((g) => ({
      key: g.goal_key,
      builtin: false,
      name: g.label,
      label: goalLabel(g),
      kind: g.kind,
      target: g.target == null ? null : Number(g.target),
      unit: g.unit,
      active: true,
    })),
  ];
  return (
    <>
      <p className="eyebrow">Standing instructions</p>
      <h1>CAMPAIGN SETTINGS</h1>
      <div className="grid two" style={{ alignItems: "start" }}>
        <section>
          <h2 id="goals">DAILY GOALS</h2>
          <GoalsEditor
            goals={all.filter((g) => g.active)}
            dropped={all.filter((g) => !g.active)}
          />
        </section>
        {demo ? (
          <section className="panel">
            <p className="eyebrow">Connections</p>
            <h2>INTEGRATIONS</h2>
            <p>
              Milestone can take nutrition and weight from an iPhone Shortcut,
              send planned runs to a Garmin watch through Intervals.icu, and
              import runs from Strava. They&apos;re turned off in the demo.
            </p>
          </section>
        ) : (
          <>
            <HealthPanel
              connected={Boolean(healthKey.data)}
              lastUsed={
                healthKey.data?.last_used_at
                  ? when(healthKey.data.last_used_at)
                  : null
              }
              endpoint={endpoint}
            />
            <section className="panel" id="intervals">
              <p className="eyebrow">Garmin via Intervals.icu</p>
              <h2>INTERVALS.ICU</h2>
              <p>
                Your planned runs go to Intervals.icu, which puts them on your
                Garmin calendar and watch. Runs your watch records come back
                into the Running log and mark that day&apos;s planned run done.
              </p>
              {intervals ? (
                <>
                  <p>
                    Connected
                    {intervals.athlete_name
                      ? ` as ${intervals.athlete_name}`
                      : ""}
                    . Plan last sent {when(intervals.last_pushed_at)}; runs last
                    checked {when(intervals.last_pulled_at)}. Runs are checked
                    automatically when you open HQ or Running.
                  </p>
                  <IntervalsSyncForm />
                  <details>
                    <summary>Replace key or disconnect</summary>
                    <IntervalsKeyForm replacing />
                    <form action={disconnectIntervalsAction}>
                      <button className="button button-secondary">
                        Disconnect Intervals.icu
                      </button>
                    </form>
                  </details>
                </>
              ) : (
                <IntervalsKeyForm replacing={false} />
              )}
            </section>
            <section className="panel" id="strava">
              <p className="eyebrow">Optional</p>
              <h2>STRAVA</h2>
              {stravaStatus && STRAVA_MESSAGES[stravaStatus] && (
                <p role="status">{STRAVA_MESSAGES[stravaStatus]}</p>
              )}
              {strava ? (
                <>
                  <p>
                    Connected
                    {strava.athlete_name ? ` as ${strava.athlete_name}` : ""}.
                    Runs sync automatically when you open HQ or Running.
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
                    Not needed when Intervals.icu is connected. Strava runs are
                    imported into the Running log; the same run arriving from
                    both is only counted once.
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
          </>
        )}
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
