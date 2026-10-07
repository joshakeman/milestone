import { syncRunsQuietly } from "@/lib/intervals";
import Link from "next/link";
import { getCurrentFiveK, requireCampaign } from "@/lib/data";
import { clockPace } from "@/lib/program";
import { M_PER_MILE, pace, shiftDate, shortDate } from "@/lib/domain";
import { ObjectiveNav } from "@/components/objective-nav";
import { RunForm } from "@/components/record-forms";
import { DeleteEntry } from "@/components/delete-entry";

export default async function RunningPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const { db, campaign, today } = await requireCampaign();
  const fiveKNow = await getCurrentFiveK(campaign.id, db);
  await syncRunsQuietly(db, campaign);
  const params = await searchParams;
  const [result, edited] = await Promise.all([
    db
      .from("runs")
      .select("*")
      .eq("campaign_id", campaign.id)
      .order("local_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
    params.edit
      ? db
          .from("runs")
          .select("*")
          .eq("campaign_id", campaign.id)
          .eq("id", params.edit)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (result.error || edited.error)
    throw new Error(result.error?.message ?? edited.error?.message);
  const runs = result.data ?? [];
  const eligible = runs.filter(
    (r) => r.local_date >= campaign.start_date && r.local_date <= today,
  );
  const miles = eligible.reduce(
    (sum, r) => sum + Number(r.distance_m) / M_PER_MILE,
    0,
  );
  const recent = eligible
    .filter((r) => r.local_date >= shiftDate(today, -6))
    .reduce((sum, r) => sum + Number(r.distance_m) / M_PER_MILE, 0);
  const fastest5k = eligible
    .filter((r) => r.benchmark === "5k")
    .sort((a, b) => a.duration_seconds - b.duration_seconds)[0];
  // Sub-25:00 over 5 km works out to about 8:03 per mile.
  const goalPerMile = 1500 / (5000 / M_PER_MILE);
  const bestPerMile = fastest5k
    ? fastest5k.duration_seconds / (Number(fastest5k.distance_m) / M_PER_MILE)
    : null;
  const clock = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
  return (
    <>
      <p className="eyebrow">Objectives / running</p>
      <h1>RUNNING REPORT</h1>
      <ObjectiveNav />
      {fiveKNow && (
        <div className="callout">
          <strong>Training paces</strong> follow your 5K of{" "}
          {clockPace(fiveKNow.fiveKSeconds)} ({clockPace(fiveKNow.perMile)}/mi,{" "}
          {fiveKNow.source}): easy about {clockPace(fiveKNow.perMile + 120)}/mi,
          tempo about {clockPace(fiveKNow.perMile + 30)}/mi. Log a faster 5K and
          every upcoming run, on HQ and your watch, speeds up to match.
        </div>
      )}
      <div className="grid three">
        <div className="panel panel-dark">
          <p className="eyebrow">Campaign mileage</p>
          <div className="stat-number">
            {miles.toFixed(1)}
            <span className="stat-unit">/ 500 mi</span>
          </div>
          <div className="progress">
            <span style={{ width: `${Math.min(100, miles / 5)}%` }} />
          </div>
          <p className="subtle">{recent.toFixed(1)} miles in the last 7 days</p>
        </div>
        <div className="panel">
          <p className="eyebrow">5K objective</p>
          <div className="stat-number">
            {fastest5k ? (
              `${Math.floor(fastest5k.duration_seconds / 60)}:${String(fastest5k.duration_seconds % 60).padStart(2, "0")}`
            ) : (
              <span className="stat-empty">—</span>
            )}
          </div>
          <p className="subtle">
            Target: under 25:00. Only explicitly logged 5K efforts count.
          </p>
        </div>
        <div className="panel">
          <p className="eyebrow">5K goal pace</p>
          <div className="stat-number">
            {clock(goalPerMile)}
            <span className="stat-unit">/mi</span>
          </div>
          <p className="subtle">
            {bestPerMile
              ? bestPerMile <= goalPerMile
                ? `Best 5K pace ${clock(bestPerMile)}/mi. Goal met.`
                : `Best 5K pace ${clock(bestPerMile)}/mi, ${Math.round(bestPerMile - goalPerMile)} s/mi to find.`
              : "Log a measured 5K to see the gap."}
          </p>
        </div>
      </div>
      <div className="grid two" style={{ marginTop: 30, alignItems: "start" }}>
        <div>
          <h2>{edited.data ? "EDIT RUN" : "LOG A RUN"}</h2>
          <RunForm
            key={
              edited.data ? `${edited.data.id}-${edited.data.revision}` : "new"
            }
            date={today}
            current={edited.data}
          />
        </div>
        <section>
          <h2>RUN HISTORY</h2>
          {runs.length ? (
            <ul className="log-list">
              {runs.map((run) => (
                <li key={run.id}>
                  <div>
                    <strong>
                      {(Number(run.distance_m) / M_PER_MILE).toFixed(2)} mi ·{" "}
                      {pace(run.duration_seconds, Number(run.distance_m))}
                    </strong>
                    <p>
                      {shortDate(run.local_date)} · {run.kind}
                      {run.benchmark
                        ? ` · ${run.benchmark.toUpperCase()} benchmark`
                        : ""}
                      {run.source === "strava"
                        ? " · Strava"
                        : run.source === "intervals"
                          ? " · Garmin"
                          : ""}
                    </p>
                    {run.notes && <p>{run.notes}</p>}
                    <Link
                      className="mini-link"
                      href={`/objectives/running?edit=${run.id}`}
                    >
                      Edit →
                    </Link>
                  </div>
                  <DeleteEntry table="runs" id={run.id} label="run" />
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              No runs logged yet. Your easy pace is a planning estimate.
            </div>
          )}
        </section>
      </div>
    </>
  );
}
