import Link from "next/link";
import { ObjectiveNav } from "@/components/objective-nav";
import { getGoals, getOrders, requireCampaign } from "@/lib/data";
import {
  goalHistory,
  scoreColor,
  shiftDate,
  shortDate,
  type Checkin,
} from "@/lib/domain";

const STATUS_COLOR: Record<string, string> = {
  met: scoreColor(1),
  missed: scoreColor(0),
};

export default async function StreaksPage() {
  const { db, campaign, today } = await requireCampaign();
  const [checkins, versions, goals] = await Promise.all([
    db
      .from("daily_check_ins")
      .select("*")
      .eq("campaign_id", campaign.id)
      .gte("local_date", campaign.start_date)
      .lte("local_date", today),
    getOrders(campaign.id, db),
    getGoals(campaign.id, db),
  ]);
  if (checkins.error) throw new Error(checkins.error.message);
  const history = goalHistory(
    campaign.start_date,
    today,
    (checkins.data ?? []) as Checkin[],
    versions,
    goals,
  );
  const from = [campaign.start_date, shiftDate(today, -55)].sort().at(-1)!;
  const dates: string[] = [];
  for (let d = from; d <= today; d = shiftDate(d, 1)) dates.push(d);
  const pct = (n: number | null) =>
    n == null ? "–" : `${Math.round(n * 100)}%`;
  const ranked = [...history].sort(
    (a, b) => (a.overall ?? 2) - (b.overall ?? 2),
  );
  return (
    <>
      <p className="eyebrow">Objective / consistency</p>
      <h1>GOAL STREAKS</h1>
      <ObjectiveNav />
      <p className="deck">
        Each goal, day by day, weakest first. Green is met, red is missed, grey
        is not recorded. Showing{" "}
        {dates.length === 56 ? "the last 8 weeks" : `since ${shortDate(from)}`}.
      </p>
      <div className="panel goal-strips">
        {ranked.map((row) => (
          <div className="goal-strip" key={row.key}>
            <div className="goal-strip-head">
              <strong>{row.label}</strong>
              <span>
                {pct(row.overall)} overall · {pct(row.week)} last 7 days
              </span>
            </div>
            <div className="goal-strip-cells">
              {dates.map((date) => {
                const status = row.days.get(date);
                return (
                  <span
                    key={date}
                    className={`cell ${status ? (status === "unrecorded" ? "cell-empty" : "") : "cell-future"}`}
                    style={
                      status && STATUS_COLOR[status]
                        ? { background: STATUS_COLOR[status] }
                        : undefined
                    }
                    title={`${shortDate(date)}: ${status ?? "not a goal then"}`}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="subtle">
        Change your goals in <Link href="/settings#goals">Settings</Link>.
      </p>
    </>
  );
}
