import Link from "next/link";
import { ObjectiveNav } from "@/components/objective-nav";
import { WellbeingChart } from "@/components/wellbeing-chart";
import { getGoals, requireCampaign } from "@/lib/data";
import { ratingSeries, shiftDate, type Checkin } from "@/lib/domain";

export default async function RatingsPage() {
  const { db, campaign, today } = await requireCampaign();
  const [result, goals] = await Promise.all([
    db
      .from("daily_check_ins")
      .select("local_date,wellbeing,custom")
      .eq("campaign_id", campaign.id)
      .gte("local_date", campaign.start_date)
      .lte("local_date", today)
      .order("local_date"),
    getGoals(campaign.id, db),
  ]);
  if (result.error) throw new Error(result.error.message);
  const rows = (result.data ?? []) as Array<
    Pick<Checkin, "local_date" | "wellbeing" | "custom">
  >;
  // Well-being first, then each rating goal (latest name, all its versions).
  const ratingGoals = new Map<string, string>();
  for (const g of goals.filter((g) => g.kind === "rating"))
    ratingGoals.set(g.goal_key, g.label);
  const scales = [
    {
      key: "wellbeing",
      label: "Well-being",
      values: rows.map((r) => ({
        local_date: r.local_date,
        value: r.wellbeing,
      })),
    },
    ...[...ratingGoals].map(([key, label]) => ({
      key,
      label,
      values: rows.map((r) => {
        const v = r.custom?.[key];
        return {
          local_date: r.local_date,
          value: typeof v === "number" ? v : null,
        };
      }),
    })),
  ];
  // At least two weeks wide so a new campaign doesn't get a cramped chart.
  const end = [today, shiftDate(campaign.start_date, 13)].sort().at(-1)!;
  return (
    <>
      <p className="eyebrow">Objective / how the days feel</p>
      <h1>RATINGS</h1>
      <ObjectiveNav />
      <p className="deck">
        Your 1–10 scores over time. Add more scales, like productivity or sleep
        quality, in <Link href="/settings#goals">Settings → Daily goals</Link>{" "}
        as a “1–10 rating”.
      </p>
      {scales.map((scale) => {
        const points = ratingSeries(scale.values, campaign.start_date, end).map(
          (p) => (p.date > today ? { ...p, value: null, average: null } : p),
        );
        const scored = scale.values.filter((v) => v.value != null);
        const todayPoint = points.find((p) => p.date === today);
        const last7 = todayPoint?.average ?? null;
        const prior =
          points.find((p) => p.date === shiftDate(today, -7))?.average ?? null;
        const overall = scored.length
          ? scored.reduce((sum, v) => sum + Number(v.value), 0) / scored.length
          : null;
        return (
          <section
            key={scale.key}
            className="rating-section"
            id={`rating-${scale.key}`}
          >
            <div className="section-head">
              <h2>{scale.label.toUpperCase()}</h2>
              <Link href="/check-in">
                {todayPoint?.value
                  ? `Today ${todayPoint.value}/10`
                  : "Score today"}{" "}
                →
              </Link>
            </div>
            <div className="streak-stats">
              <div>
                <strong>{last7 == null ? "–" : last7.toFixed(1)}</strong>
                <span>
                  Last 7 days
                  {last7 != null && prior != null
                    ? ` · ${last7 >= prior ? "up" : "down"} ${Math.abs(last7 - prior).toFixed(1)}`
                    : ""}
                </span>
              </div>
              <div>
                <strong>{overall == null ? "–" : overall.toFixed(1)}</strong>
                <span>Campaign average</span>
              </div>
              <div>
                <strong>{scored.length}</strong>
                <span>
                  {scored.length === 1 ? "Day scored" : "Days scored"}
                </span>
              </div>
            </div>
            <div className="panel">
              <WellbeingChart points={points} />
            </div>
          </section>
        );
      })}
    </>
  );
}
