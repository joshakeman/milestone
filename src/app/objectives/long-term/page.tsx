import { headers } from "next/headers";
import { getLongTermGoals, requireCampaign } from "@/lib/data";
import { amountText, longTermProgress, shortDate } from "@/lib/domain";
import { ObjectiveNav } from "@/components/objective-nav";
import { DeleteEntry } from "@/components/delete-entry";
import {
  LongTermEntryForm,
  LongTermGoalForm,
  RetireLongTermGoal,
} from "@/components/long-term-forms";
import { SessionSetup } from "@/components/session-setup";

function round(n: number) {
  return Number(n.toFixed(n >= 100 ? 0 : 1)).toLocaleString("en-US");
}

export default async function LongTermPage() {
  const { db, campaign, today } = await requireCampaign();
  const [goals, recent, key] = await Promise.all([
    getLongTermGoals(campaign.id, db),
    db
      .from("long_term_entries")
      .select("id,goal_id,local_date,amount,source,note")
      .eq("campaign_id", campaign.id)
      .order("local_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(40),
    db
      .from("ingest_tokens")
      .select("campaign_id")
      .eq("campaign_id", campaign.id)
      .maybeSingle(),
  ]);
  if (recent.error && recent.error.code !== "PGRST205")
    throw new Error(recent.error.message);
  const host = (await headers()).get("host") ?? "localhost:3000";
  const endpoint = `${host.startsWith("localhost") ? "http" : "https"}://${host}/api/progress`;
  return (
    <>
      <p className="eyebrow">Objectives / long-term</p>
      <h1>LONG-TERM GOALS</h1>
      <ObjectiveNav />
      {goals.map((goal) => {
        const p = longTermProgress(goal, goal.done, today);
        const entries = (recent.data ?? []).filter(
          (e) => e.goal_id === goal.id,
        );
        return (
          <section
            key={goal.id}
            className="long-term"
            aria-label={goal.name}
            style={{ marginBottom: 32 }}
          >
            <div className="grid two" style={{ alignItems: "start" }}>
              <div className="panel panel-dark">
                <p className="eyebrow">
                  {goal.name} · by {shortDate(goal.target_date)}
                </p>
                <div className="stat-number">
                  {round(p.done)}
                  <span className="stat-unit">
                    / {round(p.target)} {goal.unit}
                  </span>
                </div>
                <div className="progress">
                  <span style={{ width: `${p.percent}%` }} />
                </div>
                <p className="status-line">
                  {p.met
                    ? "Goal met."
                    : p.ahead >= 0
                      ? `${round(p.ahead)} ${goal.unit} ahead of pace`
                      : `${round(-p.ahead)} ${goal.unit} behind pace`}
                </p>
                <p className="subtle">
                  {p.met || p.perDayNeeded == null
                    ? `${p.daysLeft} days left.`
                    : `Needs ${round(p.perWeekNeeded!)} ${goal.unit} a week (${round(p.perDayNeeded)} a day) for the ${p.daysLeft} days left.`}
                  {p.projected != null && !p.met
                    ? ` At your pace so far: ${round(p.projected)} by ${shortDate(goal.target_date)}.`
                    : ""}
                </p>
                <details className="shortcut-steps">
                  <summary>Edit goal</summary>
                  <LongTermGoalForm
                    current={goal}
                    defaults={{
                      start_date: today,
                      target_date: campaign.target_date,
                    }}
                  />
                  <p className="subtle">
                    Shortcut name for this goal: <code>{goal.goal_key}</code>
                  </p>
                  <RetireLongTermGoal id={goal.id} name={goal.name} />
                </details>
              </div>
              <div>
                <h2>ADD TIME</h2>
                <LongTermEntryForm
                  goalId={goal.id}
                  unit={goal.unit}
                  today={today}
                />
              </div>
            </div>
            {entries.length > 0 && (
              <ul className="log-list" style={{ marginTop: 16 }}>
                {entries.map((e) => (
                  <li key={e.id}>
                    <div>
                      <strong>{amountText(Number(e.amount), goal.unit)}</strong>
                      <p>
                        {shortDate(e.local_date)}
                        {e.source === "shortcut" ? " · Shortcut" : ""}
                        {e.note ? ` · ${e.note}` : ""}
                      </p>
                    </div>
                    <DeleteEntry
                      table="long_term_entries"
                      id={e.id}
                      label="entry"
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {goals.length === 0 && (
        <div className="empty">
          No long-term goals yet. Add one below, like 500 hours worked by July
          4.
        </div>
      )}
      <details className="shortcut-steps" style={{ marginTop: 24 }}>
        <summary>Add a long-term goal</summary>
        <LongTermGoalForm
          defaults={{ start_date: today, target_date: campaign.target_date }}
        />
      </details>
      <SessionSetup
        endpoint={endpoint}
        hasKey={Boolean(key.data)}
        goalKey={goals.find((g) => g.unit === "hours")?.goal_key ?? "hours"}
      />
    </>
  );
}
