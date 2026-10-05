import Link from "next/link";
import { requireCampaign } from "@/lib/data";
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
  const tenK = eligible.find((r) => r.benchmark === "10k" && r.kind === "race");
  return (
    <>
      <p className="eyebrow">Objectives / running</p>
      <h1>RUNNING REPORT</h1>
      <ObjectiveNav />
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
            {fastest5k
              ? `${Math.floor(fastest5k.duration_seconds / 60)}:${String(fastest5k.duration_seconds % 60).padStart(2, "0")}`
              : "—"}
          </div>
          <p className="subtle">
            Target: under 25:00. Only explicitly logged 5K efforts count.
          </p>
        </div>
        <div className="panel">
          <p className="eyebrow">10K race</p>
          <div className="stat-number">{tenK ? "DONE" : "OPEN"}</div>
          <p className="subtle">
            {tenK ? shortDate(tenK.local_date) : "Record a completed 10K race."}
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
