import Link from "next/link";
import { requireCampaign } from "@/lib/data";
import { shiftDate, shortDate } from "@/lib/domain";
import { SessionForm } from "@/components/record-forms";
import { WeeklyPlanForm } from "@/components/weekly-plan-form";
import { retireWeeklyPlan } from "@/app/actions";
import { DeleteEntry } from "@/components/delete-entry";

export default async function TrainingPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; edit?: string; plan?: string }>;
}) {
  const { db, campaign, today } = await requireCampaign();
  const params = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? "")
    ? params.date!
    : today;
  const [result, edited, plans] = await Promise.all([
    db
      .from("training_sessions")
      .select("*")
      .eq("campaign_id", campaign.id)
      .gte("local_date", shiftDate(date, -3))
      .lte("local_date", shiftDate(date, 10))
      .order("local_date")
      .order("created_at"),
    params.edit
      ? db
          .from("training_sessions")
          .select("*")
          .eq("campaign_id", campaign.id)
          .eq("id", params.edit)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    db
      .from("weekly_plan_entries")
      .select("*")
      .eq("campaign_id", campaign.id)
      .lte("effective_from", shiftDate(date, 10))
      .order("weekday"),
  ]);
  if (result.error || edited.error || plans.error)
    throw new Error(
      result.error?.message ?? edited.error?.message ?? plans.error?.message,
    );
  const sessions = result.data ?? [];
  const activePlans = (plans.data ?? []).filter(
    (p) => p.effective_until == null || p.effective_until > today,
  );
  const pickedPlan = activePlans.find((p) => p.id === params.plan);
  const upcoming = Array.from({ length: 7 }, (_, offset) =>
    shiftDate(date, offset),
  ).flatMap((day) =>
    activePlans
      .filter(
        (p) =>
          p.weekday === new Date(`${day}T00:00:00Z`).getUTCDay() &&
          p.effective_from <= day &&
          (!p.effective_until || p.effective_until > day),
      )
      .map((p) => ({ ...p, day })),
  );
  return (
    <>
      <p className="eyebrow">Operational schedule</p>
      <h1>TRAINING ORDERS</h1>
      <p className="deck">
        Plan the work, then record what actually happened. A run or lift can
        also be logged in its objective report.
      </p>
      <div className="button-row">
        <Link href="/objectives/running" className="button button-secondary">
          Log a run
        </Link>
        <Link href="/objectives/strength" className="button button-secondary">
          Record a strength mark
        </Link>
      </div>
      <div className="grid two" style={{ alignItems: "start", marginTop: 24 }}>
        <div>
          <form method="get" className="panel" style={{ marginBottom: 18 }}>
            <label className="field">
              <span>Plan around date</span>
              <input
                type="date"
                name="date"
                defaultValue={date}
                min={campaign.start_date}
              />
            </label>
            <div className="form-actions">
              <button className="button button-secondary">Open date</button>
            </div>
          </form>
          <h2>
            {edited.data
              ? "EDIT SESSION"
              : pickedPlan
                ? "RECORD PLANNED SESSION"
                : "ADD A SESSION"}
          </h2>
          <SessionForm
            key={
              edited.data
                ? `${edited.data.id}-${edited.data.revision}`
                : `${date}-${pickedPlan?.id ?? "new"}`
            }
            date={date}
            current={edited.data}
            template={pickedPlan}
            exercises={
              Array.isArray(edited.data?.performed_exercises)
                ? edited.data.performed_exercises
                : []
            }
          />
        </div>
        <section>
          <h2>NEXT SEVEN DAYS</h2>
          {upcoming.length ? (
            <ul className="log-list">
              {upcoming.map((p) => (
                <li key={`${p.id}-${p.day}`}>
                  <div>
                    <span className="eyebrow">
                      {shortDate(p.day)} · {p.kind}
                    </span>
                    <h3>{p.title}</h3>
                    <p>{p.prescription}</p>
                    <Link
                      className="mini-link"
                      href={`/training?date=${p.day}&plan=${p.id}`}
                    >
                      Record session →
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              No standing weekly orders yet. Add one below.
            </div>
          )}
          <h2 style={{ marginTop: 30 }}>RECORDED SESSIONS</h2>
          {sessions.length ? (
            <ul className="log-list">
              {sessions.map((s) => (
                <li key={s.id}>
                  <div>
                    <span className="eyebrow">
                      {shortDate(s.local_date)} · {s.kind}
                    </span>
                    <h3>{s.title}</h3>
                    <p>{s.prescription || "No prescription entered"}</p>
                    {Array.isArray(s.performed_exercises) &&
                      s.performed_exercises.map(
                        (
                          line: {
                            exercise: string;
                            sets: number;
                            reps: number;
                            weight_lb: number;
                          },
                          i: number,
                        ) => (
                          <p key={i}>
                            {line.exercise}: {line.sets} × {line.reps} @{" "}
                            {line.weight_lb} lb
                          </p>
                        ),
                      )}
                    {s.actual_notes && (
                      <p>
                        <strong>Actual:</strong> {s.actual_notes}
                      </p>
                    )}
                    <span
                      className={`stamp ${s.outcome === "completed" ? "stamp-good" : "stamp-neutral"}`}
                    >
                      {s.outcome ?? "planned"}
                    </span>
                    <p>
                      <Link
                        className="mini-link"
                        href={`/training?date=${s.local_date}&edit=${s.id}`}
                      >
                        Edit session →
                      </Link>
                    </p>
                  </div>
                  <DeleteEntry
                    table="training_sessions"
                    id={s.id}
                    label={s.title}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              No recorded sessions in this window yet.
            </div>
          )}
        </section>
      </div>
      <div className="section-head">
        <h2>STANDING WEEKLY ORDERS</h2>
      </div>
      <div className="grid two" style={{ alignItems: "start" }}>
        <WeeklyPlanForm />
        <div className="panel">
          {activePlans.length ? (
            <ul className="log-list">
              {activePlans.map((p) => (
                <li key={p.id}>
                  <div>
                    <strong>
                      {
                        [
                          "Sunday",
                          "Monday",
                          "Tuesday",
                          "Wednesday",
                          "Thursday",
                          "Friday",
                          "Saturday",
                        ][p.weekday]
                      }{" "}
                      · {p.title}
                    </strong>
                    <p>
                      {p.kind} · {p.prescription}
                    </p>
                  </div>
                  <form action={retireWeeklyPlan}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="button button-secondary">
                      End order
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">
              Build a repeatable week one session at a time.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
