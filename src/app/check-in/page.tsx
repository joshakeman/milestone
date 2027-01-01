import Link from "next/link";
import { GoalList } from "@/components/goal-list";
import { CheckInForm } from "@/components/check-in-form";
import { requireCampaign, getGoals, getOrders } from "@/lib/data";
import {
  checkStreaks,
  customGoalsForDate,
  evaluateOrders,
  goalToOrder,
  ordersForDate,
  shortDate,
  type Checkin,
} from "@/lib/domain";

export default async function CheckinPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { db, campaign, today } = await requireCampaign();
  const params = await searchParams;
  // Only the campaign's days so far can be checked in.
  const date =
    /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? "") &&
    params.date! >= campaign.start_date &&
    params.date! <= today
      ? params.date!
      : today;
  const [history, versions, goals] = await Promise.all([
    db
      .from("daily_check_ins")
      .select("*")
      .eq("campaign_id", campaign.id)
      .gte("local_date", campaign.start_date)
      .lte("local_date", date)
      .order("local_date", { ascending: false })
      .limit(400),
    getOrders(campaign.id, db),
    getGoals(campaign.id, db),
  ]);
  if (history.error) throw new Error(history.error.message);
  const checkins = (history.data ?? []) as Checkin[];
  const current = checkins.find((c) => c.local_date === date) ?? null;
  const streaks = checkStreaks(
    campaign.start_date,
    date,
    checkins,
    versions,
    goals,
  );
  const dayOrders = ordersForDate(versions, date, false, goals);
  const orders = evaluateOrders(current, dayOrders);
  return (
    <>
      <div className="hero">
        <div>
          <p className="eyebrow">Daily goals</p>
          <h1>DAILY CHECK-IN</h1>
          <p className="deck">
            Record what happened. Blank answers stay unrecorded.
          </p>
        </div>
        <div className="hero-target">
          <span className="eyebrow">Date</span>
          <strong>{shortDate(date)}</strong>
        </div>
      </div>
      <div className="grid two" style={{ marginTop: 24, alignItems: "start" }}>
        <div>
          <details className="date-switcher">
            <summary>
              Viewing {date === today ? "today" : shortDate(date)} · Change date
            </summary>
            <form method="get" className="date-switcher-form">
              <label className="field">
                <span>Choose a date</span>
                <input
                  type="date"
                  name="date"
                  min={campaign.start_date}
                  max={today}
                  defaultValue={date}
                />
              </label>
              <button className="button button-secondary">Open date</button>
            </form>
          </details>
          <CheckInForm
            // Keyed by date only: remounting on each revision would wipe the
            // "saved" confirmation. The hidden id/revision inputs stay current.
            key={date}
            date={date}
            current={current}
            goals={customGoalsForDate(goals, date).map(goalToOrder)}
            dropped={ordersForDate(versions, date, true)
              .filter((o) => !o.active)
              .map((o) => o.key)}
            streaks={streaks}
          />
        </div>
        <aside className="panel panel-dark">
          <p className="eyebrow">Goals for the day</p>
          <h2>
            {orders.filter((o) => o.status === "met").length} / {orders.length}{" "}
            complete
          </h2>
          <GoalList
            orders={orders}
            isToday={date === today}
            showStatus
            streaks={streaks}
          />
          <div className="rule" />
          <p className="subtle">
            Goals are scored from your entries. One missed goal doesn&apos;t
            erase the day.
          </p>
          <Link className="mini-link" href="/settings">
            Edit daily goals →
          </Link>
        </aside>
      </div>
    </>
  );
}
