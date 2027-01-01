import Link from "next/link";
import { requireCampaign } from "@/lib/data";
import { shortDate, weightProjection, weightSituation } from "@/lib/domain";
import { ObjectiveNav } from "@/components/objective-nav";
import { WeightChart } from "@/components/weight-chart";

export default async function WeightPage() {
  const { db, campaign, today } = await requireCampaign();
  const result = await db
    .from("daily_check_ins")
    .select("local_date,weight_lb")
    .eq("campaign_id", campaign.id)
    .not("weight_lb", "is", null)
    .order("local_date", { ascending: false })
    .limit(120);
  if (result.error) throw new Error(result.error.message);
  const rows = result.data ?? [];
  const situation = weightSituation(
    rows,
    today,
    campaign.start_date,
    campaign.target_date,
  );
  const projection = weightProjection(rows, today, campaign.target_date);
  const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}`;
  return (
    <>
      <p className="eyebrow">Progress / weight</p>
      <h1>WEIGHT</h1>
      <ObjectiveNav />
      <div className="grid three">
        <div className="panel panel-dark">
          <p className="eyebrow">Latest weigh-in</p>
          <div className="stat-number">
            {situation.latest ? (
              Number(situation.latest.weight_lb).toFixed(1)
            ) : (
              <span className="stat-empty">—</span>
            )}
            <span className="stat-unit">lb</span>
          </div>
          <p className="subtle">
            {situation.latest
              ? shortDate(situation.latest.local_date)
              : "No weigh-ins yet"}
          </p>
        </div>
        <div className="panel">
          <p className="eyebrow">Seven-day mean</p>
          <div className="stat-number">
            {situation.mean?.toFixed(1) ?? (
              <span className="stat-empty">—</span>
            )}
            <span className="stat-unit">lb</span>
          </div>
          <p className="subtle">
            {situation.count} weigh-ins in the last 7 days
          </p>
        </div>
        <div className="panel panel-gold">
          <p className="eyebrow">Target / {shortDate(campaign.target_date)}</p>
          <div className="stat-number">
            180<span className="stat-unit">lb</span>
          </div>
          <p className="status-line">{situation.status}</p>
        </div>
      </div>
      <div className="section-head">
        <h2>PROJECTION</h2>
      </div>
      {projection.ready ? (
        <div className="grid three">
          <div className="panel">
            <p className="eyebrow">Current pace</p>
            <div className="stat-number">
              {signed(projection.perWeek)}
              <span className="stat-unit">lb/wk</span>
            </div>
            <p className="subtle">
              Need {signed(projection.neededPerWeek)} lb/wk to reach 180
            </p>
          </div>
          <div className="panel">
            <p className="eyebrow">
              At this pace on {shortDate(campaign.target_date)}
            </p>
            <div className="stat-number">
              {projection.atTarget.toFixed(1)}
              <span className="stat-unit">lb</span>
            </div>
            <p className="subtle">
              Trend weight today {projection.trendNow.toFixed(1)} lb
            </p>
          </div>
          <div className="panel panel-dark">
            <p className="eyebrow">180 lb arrives</p>
            <div className="stat-number" style={{ fontSize: "1.6rem" }}>
              {projection.goalDate ? (
                shortDate(projection.goalDate)
              ) : (
                <span className="stat-empty">—</span>
              )}
            </div>
            <p className="subtle">
              {projection.goalDate
                ? projection.goalDate <= campaign.target_date
                  ? "Ahead of the deadline at this pace"
                  : "After the deadline at this pace"
                : "Not on the current trend"}
            </p>
          </div>
        </div>
      ) : (
        <p className="empty">
          The projection starts once there are at least seven weigh-ins spread
          over ten days in the last four weeks ({projection.count} so far).
        </p>
      )}
      <div className="callout">
        The status compares your seven-day mean with the matching dates on a
        200-to-180 lb reference line. It needs at least three recent weigh-ins
        and allows a two-pound band. Daily fluctuations are normal.
      </div>
      <div className="section-head">
        <h2>WEIGHT TREND</h2>
      </div>
      <WeightChart
        rows={rows}
        today={today}
        start={campaign.start_date}
        target={campaign.target_date}
      />
      <div className="section-head">
        <h2>WEIGH-IN HISTORY</h2>
        <Link href="/check-in">Record weight →</Link>
      </div>
      {rows.length ? (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Weight</th>
                <th>Edit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.local_date}>
                  <td>{shortDate(row.local_date)}</td>
                  <td>{Number(row.weight_lb).toFixed(1)} lb</td>
                  <td>
                    <Link href={`/check-in?date=${row.local_date}`}>
                      Open check-in
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">
          No actual weigh-ins yet. The 200 lb starting point is a planning
          estimate.
        </p>
      )}
    </>
  );
}
