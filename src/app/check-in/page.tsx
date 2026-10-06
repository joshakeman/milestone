import Link from "next/link";
import { CheckInForm } from "@/components/check-in-form";
import { requireCampaign, getGoals, getOrders } from "@/lib/data";
import { evaluateOrders, ordersForDate, shortDate } from "@/lib/domain";

export default async function CheckinPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { db, campaign, today } = await requireCampaign();
  const params = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? "")
    ? params.date!
    : today;
  const [checkinResult, versions, goals] = await Promise.all([
    db
      .from("daily_check_ins")
      .select("*")
      .eq("campaign_id", campaign.id)
      .eq("local_date", date)
      .maybeSingle(),
    getOrders(campaign.id, db),
    getGoals(campaign.id, db),
  ]);
  if (checkinResult.error) throw new Error(checkinResult.error.message);
  const current = checkinResult.data;
  const dayOrders = ordersForDate(versions, date, false, goals);
  const orders = evaluateOrders(current, dayOrders);
  return (
    <>
      <div className="hero">
        <div>
          <p className="eyebrow">Daily goals / field entry</p>
          <h1>DAILY CHECK-IN</h1>
          <p className="deck">
            Record what happened. Blank answers stay unrecorded.
          </p>
        </div>
        <div className="hero-target">
          <span className="eyebrow">For the record</span>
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
            goals={dayOrders.filter((o) => o.custom)}
            dropped={ordersForDate(versions, date, true)
              .filter((o) => !o.active)
              .map((o) => o.key)}
          />
        </div>
        <aside className="panel panel-dark">
          <p className="eyebrow">Goals for the day</p>
          <h2>
            {orders.filter((o) => o.status === "met").length} / {orders.length}{" "}
            complete
          </h2>
          <ul className="orders">
            {orders.map((order) => (
              <li key={order.key}>
                <span className={`order-mark order-${order.status}`}>
                  {order.status === "met"
                    ? "✓"
                    : order.status === "missed"
                      ? "×"
                      : "·"}
                </span>
                <span className="order-label">
                  {order.label}
                  <small style={{ display: "block", opacity: 0.7 }}>
                    {order.status}
                  </small>
                </span>
                {order.actual && (
                  <span className="order-actual">
                    {order.actual}
                    {order.fromHealth && (
                      <span className="order-source" title="From Apple Health">
                        {" "}
                        · Health
                      </span>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="rule" />
          <p className="subtle">
            Orders are calculated from your entries. One missed order does not
            erase the day.
          </p>
          <Link className="mini-link" href="/settings">
            Adjust standing orders →
          </Link>
        </aside>
      </div>
    </>
  );
}
