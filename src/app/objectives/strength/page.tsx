import Link from "next/link";
import { requireCampaign } from "@/lib/data";
import { LIFTS, shortDate } from "@/lib/domain";
import { ObjectiveNav } from "@/components/objective-nav";
import { StrengthForm } from "@/components/record-forms";
import { DeleteEntry } from "@/components/delete-entry";

export default async function StrengthPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const { db, campaign, today } = await requireCampaign();
  const params = await searchParams;
  const [result, edited] = await Promise.all([
    db
      .from("strength_entries")
      .select("*")
      .eq("campaign_id", campaign.id)
      .order("local_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
    params.edit
      ? db
          .from("strength_entries")
          .select("*")
          .eq("campaign_id", campaign.id)
          .eq("id", params.edit)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (result.error || edited.error)
    throw new Error(result.error?.message ?? edited.error?.message);
  const entries = result.data ?? [];
  return (
    <>
      <p className="eyebrow">Objectives / strength</p>
      <h1>STRENGTH REPORT</h1>
      <ObjectiveNav />
      <div className="grid four">
        {LIFTS.map((lift) => {
          const matches = entries.filter((e) => e.lift === lift.key);
          const best = matches.reduce<(typeof matches)[number] | null>(
            (b, e) =>
              !b || Number(e.benchmark_lb) > Number(b.benchmark_lb) ? e : b,
            null,
          );
          const latest = matches[0];
          return (
            <div className="panel" key={lift.key}>
              <p className="eyebrow">{lift.name}</p>
              <div className="stat-number">
                {best ? (
                  Number(best.benchmark_lb).toFixed(0)
                ) : (
                  <span className="stat-estimate">{lift.baseline}</span>
                )}
                <span className="stat-unit">
                  {best ? "lb best" : "lb estimate"}
                </span>
              </div>
              <div className="progress">
                <span
                  style={{
                    width: `${best ? Math.min(100, Math.max(0, ((Number(best.benchmark_lb) - lift.baseline) / (lift.target - lift.baseline)) * 100)) : 0}%`,
                  }}
                />
              </div>
              <p className="subtle">
                Planning estimate {lift.baseline} → target {lift.target} lb
              </p>
              <p className="subtle">
                {latest
                  ? `Latest ${Number(latest.benchmark_lb).toFixed(0)} lb · ${latest.basis} · ${shortDate(latest.local_date)}`
                  : "No actual benchmark yet"}
              </p>
            </div>
          );
        })}
      </div>
      <div className="grid two" style={{ marginTop: 30, alignItems: "start" }}>
        <div>
          <h2>{edited.data ? "EDIT BENCHMARK" : "RECORD BENCHMARK"}</h2>
          <p className="deck">
            Regular sets and reps belong in Training. Record an estimated or
            tested one-rep maximum here when it is useful.
          </p>
          <StrengthForm
            key={
              edited.data ? `${edited.data.id}-${edited.data.revision}` : "new"
            }
            date={today}
            current={edited.data}
          />
        </div>
        <section>
          <h2>BENCHMARK HISTORY</h2>
          {entries.length ? (
            <ul className="log-list">
              {entries.map((e) => (
                <li key={e.id}>
                  <div>
                    <strong>
                      {LIFTS.find((l) => l.key === e.lift)?.name}:{" "}
                      {Number(e.benchmark_lb).toFixed(0)} lb
                    </strong>
                    <p>
                      {shortDate(e.local_date)} · {e.basis}
                      {e.notes ? ` · ${e.notes}` : ""}
                    </p>
                    <Link
                      className="mini-link"
                      href={`/objectives/strength?edit=${e.id}`}
                    >
                      Edit →
                    </Link>
                  </div>
                  <DeleteEntry
                    table="strength_entries"
                    id={e.id}
                    label={`${e.lift} benchmark`}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              The lift baselines are planning estimates, not logged results.
            </div>
          )}
        </section>
      </div>
    </>
  );
}
