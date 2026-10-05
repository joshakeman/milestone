import { signOut } from "@/app/actions";
import { OrdersForm } from "@/components/orders-form";
import { requireCampaign, getOrders } from "@/lib/data";
import { ordersForDate, shortDate } from "@/lib/domain";

export default async function SettingsPage() {
  const { db, campaign, today, user } = await requireCampaign();
  const versions = await getOrders(campaign.id, db);
  const active = ordersForDate(versions, today, true);
  return (
    <>
      <p className="eyebrow">Standing instructions</p>
      <h1>CAMPAIGN SETTINGS</h1>
      <div className="grid two" style={{ alignItems: "start" }}>
        <section>
          <h2>DAILY ORDERS</h2>
          <OrdersForm orders={active} />
        </section>
        <aside className="panel panel-dark">
          <p className="eyebrow">Campaign file</p>
          <h2>{campaign.name}</h2>
          <p>
            Start: {shortDate(campaign.start_date)}
            <br />
            Target: {shortDate(campaign.target_date)}
            <br />
            Timezone: {campaign.timezone}
          </p>
          <p className="subtle">Account: {user.email}</p>
          <p>
            <a className="button button-secondary" href="/export" download>
              Download all data
            </a>
          </p>
          <p className="subtle">
            A complete JSON copy of every record. Keep one somewhere safe now
            and then.
          </p>
          <form action={signOut}>
            <button className="button button-gold">Sign out</button>
          </form>
        </aside>
      </div>
    </>
  );
}
