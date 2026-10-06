import Link from "next/link";
import { ObjectiveNav } from "@/components/objective-nav";
import { WellbeingChart } from "@/components/wellbeing-chart";
import { requireCampaign } from "@/lib/data";
import { shiftDate, shortDate, wellbeingSeries } from "@/lib/domain";

export default async function WellbeingPage() {
  const { db, campaign, today } = await requireCampaign();
  const result = await db
    .from("daily_check_ins")
    .select("local_date,wellbeing")
    .eq("campaign_id", campaign.id)
    .gte("local_date", campaign.start_date)
    .lte("local_date", today)
    .not("wellbeing", "is", null)
    .order("local_date");
  if (result.error) throw new Error(result.error.message);
  const rows = result.data ?? [];
  // Show at least two weeks so a new campaign doesn't get a cramped chart.
  const end = [today, shiftDate(campaign.start_date, 13)].sort().at(-1)!;
  // Nothing is drawn after today; the extra days only set the chart width.
  const points = wellbeingSeries(rows, campaign.start_date, end).map((p) =>
    p.date > today ? { ...p, value: null, average: null } : p,
  );
  const todayPoint = points.find((p) => p.date === today);
  const last7 = todayPoint?.average ?? null;
  const prior =
    points.find((p) => p.date === shiftDate(today, -7))?.average ?? null;
  const overall = rows.length
    ? rows.reduce((sum, r) => sum + Number(r.wellbeing), 0) / rows.length
    : null;
  return (
    <>
      <p className="eyebrow">Objective / how you feel</p>
      <h1>WELL-BEING</h1>
      <ObjectiveNav />
      <div className="grid three">
        <div className="panel panel-dark">
          <p className="eyebrow">Last 7 days</p>
          <div className="stat-number">
            {last7 == null ? (
              <span className="stat-empty">—</span>
            ) : (
              last7.toFixed(1)
            )}
            <span className="stat-unit">/ 10</span>
          </div>
          <p className="subtle">
            {last7 != null && prior != null
              ? `${last7 >= prior ? "Up" : "Down"} ${Math.abs(last7 - prior).toFixed(1)} on the week before`
              : "Average of the days you scored"}
          </p>
        </div>
        <div className="panel">
          <p className="eyebrow">Campaign average</p>
          <div className="stat-number">
            {overall == null ? (
              <span className="stat-empty">—</span>
            ) : (
              overall.toFixed(1)
            )}
            <span className="stat-unit">/ 10</span>
          </div>
          <p className="subtle">
            {rows.length} {rows.length === 1 ? "day" : "days"} scored
          </p>
        </div>
        <div className="panel">
          <p className="eyebrow">Today</p>
          <div className="stat-number">
            {todayPoint?.value ?? <span className="stat-empty">—</span>}
            <span className="stat-unit">/ 10</span>
          </div>
          <p className="subtle">
            <Link href="/check-in">
              {todayPoint?.value ? "Change it" : "Score today"} →
            </Link>
          </p>
        </div>
      </div>
      <div className="section-head">
        <h2>OVER TIME</h2>
      </div>
      <div className="panel">
        <WellbeingChart points={points} />
      </div>
      {rows.length > 0 && (
        <>
          <div className="section-head">
            <h2>RECENT SCORES</h2>
          </div>
          <ul className="log-list">
            {[...rows]
              .reverse()
              .slice(0, 14)
              .map((r) => (
                <li key={r.local_date}>
                  <div className="score-row">
                    <Link href={`/check-in?date=${r.local_date}`}>
                      {shortDate(r.local_date)}
                    </Link>
                    <strong>{r.wellbeing} / 10</strong>
                  </div>
                </li>
              ))}
          </ul>
        </>
      )}
    </>
  );
}
