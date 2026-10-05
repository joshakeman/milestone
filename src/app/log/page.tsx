import Link from "next/link";
import { requireCampaign } from "@/lib/data";
import { M_PER_MILE, shortDate } from "@/lib/domain";
import { JournalForm } from "@/components/record-forms";
import { DeleteEntry } from "@/components/delete-entry";

type Item = {
  id: string;
  date: string;
  title: string;
  description: string;
  type: string;
  table?: string;
  link?: string;
  created_at: string;
};
export default async function LogPage() {
  const { db, campaign, today } = await requireCampaign();
  const [checkins, runs, strength, sessions, journal] = await Promise.all([
    db
      .from("daily_check_ins")
      .select("*")
      .eq("campaign_id", campaign.id)
      .order("local_date", { ascending: false })
      .limit(100),
    db
      .from("runs")
      .select("*")
      .eq("campaign_id", campaign.id)
      .order("local_date", { ascending: false })
      .limit(100),
    db
      .from("strength_entries")
      .select("*")
      .eq("campaign_id", campaign.id)
      .order("local_date", { ascending: false })
      .limit(100),
    db
      .from("training_sessions")
      .select("*")
      .eq("campaign_id", campaign.id)
      .order("local_date", { ascending: false })
      .limit(100),
    db
      .from("journal_entries")
      .select("*")
      .eq("campaign_id", campaign.id)
      .order("local_date", { ascending: false })
      .limit(100),
  ]);
  for (const result of [checkins, runs, strength, sessions, journal])
    if (result.error) throw new Error(result.error.message);
  const items: Item[] = [
    ...(checkins.data ?? []).map((c) => ({
      id: c.id,
      date: c.local_date,
      created_at: c.created_at,
      type: "CHECK-IN",
      title: "Daily report",
      description: [c.weight_lb != null ? `${c.weight_lb} lb` : "", c.notes]
        .filter(Boolean)
        .join(" · "),
      link: `/check-in?date=${c.local_date}`,
    })),
    ...(runs.data ?? []).map((r) => ({
      id: r.id,
      date: r.local_date,
      created_at: r.created_at,
      type: "RUN",
      title: `${(Number(r.distance_m) / M_PER_MILE).toFixed(2)} miles`,
      description: r.notes || r.kind,
      link: `/objectives/running?edit=${r.id}`,
      table: "runs",
    })),
    ...(strength.data ?? []).map((s) => ({
      id: s.id,
      date: s.local_date,
      created_at: s.created_at,
      type: "STRENGTH",
      title: `${s.lift.toUpperCase()} · ${s.benchmark_lb} lb`,
      description: `${s.basis} ${s.notes ?? ""}`.trim(),
      link: `/objectives/strength?edit=${s.id}`,
      table: "strength_entries",
    })),
    ...(sessions.data ?? []).map((s) => ({
      id: s.id,
      date: s.local_date,
      created_at: s.created_at,
      type: "TRAINING",
      title: s.title,
      description:
        `${s.outcome ?? "planned"} · ${s.actual_notes || s.prescription}`.trim(),
      link: `/training?date=${s.local_date}&edit=${s.id}`,
      table: "training_sessions",
    })),
    ...(journal.data ?? []).map((j) => ({
      id: j.id,
      date: j.local_date,
      created_at: j.created_at,
      type: j.kind.toUpperCase(),
      title: j.kind === "milestone" ? "Milestone" : "Field note",
      description: j.body,
      table: "journal_entries",
    })),
  ]
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.created_at.localeCompare(a.created_at),
    )
    .slice(0, 150);
  return (
    <>
      <p className="eyebrow">Campaign archive</p>
      <h1>CAMPAIGN LOG</h1>
      <p className="deck">
        The record of check-ins, training, benchmarks, runs, milestones, and
        observations.
      </p>
      <div className="grid two" style={{ alignItems: "start" }}>
        <div>
          <h2>ADD A FIELD NOTE</h2>
          <JournalForm date={today} />
        </div>
        <section>
          <h2>CHRONOLOGICAL RECORD</h2>
          {items.length ? (
            <ul className="log-list">
              {items.map((item) => (
                <li key={`${item.type}-${item.id}`}>
                  <div>
                    <span className="eyebrow">
                      {shortDate(item.date)} · {item.type}
                    </span>
                    <h3>{item.title}</h3>
                    {item.description && <p>{item.description}</p>}
                    {item.link && (
                      <Link className="mini-link" href={item.link}>
                        Open →
                      </Link>
                    )}
                  </div>
                  {item.table && (
                    <DeleteEntry
                      table={item.table}
                      id={item.id}
                      label={`${item.type.toLowerCase()} entry`}
                    />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              The campaign log is waiting for its first entry.
            </div>
          )}
        </section>
      </div>
    </>
  );
}
