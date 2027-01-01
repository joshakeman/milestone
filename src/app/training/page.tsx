import Link from "next/link";
import {
  requireCampaign,
  getMaxes,
  maxesByLift,
  workoutContext,
  getCurrentFiveK,
} from "@/lib/data";
import { outcomeStamp, shiftDate, shortDate } from "@/lib/domain";
import { SessionForm } from "@/components/record-forms";
import { WeeklyPlanForm } from "@/components/weekly-plan-form";
import { retireWeeklyPlan } from "@/app/actions";
import { DeleteEntry } from "@/components/delete-entry";
import {
  livePrescription,
  prescriptionNotes,
  workoutTargets,
} from "@/lib/program";
import { WorkoutTargets } from "@/components/workout-targets";
import { WriteButton } from "@/components/demo-lock";

const TABS = [
  ["week", "Week"],
  ["record", "Record"],
  ["schedule", "Schedule"],
  ["history", "History"],
] as const;
type Tab = (typeof TABS)[number][0];

type PlannedRow = {
  targets: unknown;
  slot?: string | null;
  programs?: unknown;
};
function targetsToExercises(
  workout: PlannedRow,
  maxes: Record<string, number>,
) {
  return workoutTargets(workout, workoutContext(workout, maxes)).map((t) => ({
    exercise: t.exercise,
    sets: t.sets,
    reps: t.reps,
    weight_lb: t.weight_lb ?? 0,
  }));
}

export default async function TrainingPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string;
    edit?: string;
    plan?: string;
    workout?: string;
    editPlan?: string;
    tab?: string;
  }>;
}) {
  const { db, campaign, today } = await requireCampaign();
  const params = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? "")
    ? params.date!
    : today;
  const [result, edited, plans, programmed, maxes, fiveK] = await Promise.all([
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
    db
      .from("planned_workouts")
      .select("*, programs(training_maxes,assistance)")
      .eq("campaign_id", campaign.id)
      .gte("local_date", date)
      .lte("local_date", shiftDate(date, 6))
      .order("local_date")
      .order("position"),
    getMaxes(campaign.id, db).then(maxesByLift),
    getCurrentFiveK(campaign.id, db),
  ]);
  const pacePerMile = fiveK?.perMile ?? null;
  if (result.error || edited.error || plans.error || programmed.error)
    throw new Error(
      result.error?.message ??
        edited.error?.message ??
        plans.error?.message ??
        programmed.error?.message,
    );
  let pickedWorkout =
    (programmed.data ?? []).find((w) => w.id === params.workout) ?? null;
  if (params.workout && !pickedWorkout) {
    const lookup = await db
      .from("planned_workouts")
      .select("*, programs(training_maxes,assistance)")
      .eq("campaign_id", campaign.id)
      .eq("id", params.workout)
      .maybeSingle();
    pickedWorkout = lookup.data ?? null;
  }
  const sessions = result.data ?? [];
  const activePlans = (plans.data ?? []).filter(
    (p) => p.effective_until == null || p.effective_until > date,
  );
  const pickedPlan = activePlans.find((p) => p.id === params.plan);
  const editedPlan = activePlans.find((p) => p.id === params.editPlan);
  const upcoming = Array.from({ length: 7 }, (_, offset) => {
    const day = shiftDate(date, offset);
    return {
      day,
      planned: activePlans.filter(
        (p) =>
          p.weekday === new Date(`${day}T00:00:00Z`).getUTCDay() &&
          p.effective_from <= day &&
          (!p.effective_until || p.effective_until > day),
      ),
      recorded: sessions.filter((s) => s.local_date === day),
      workouts: (programmed.data ?? []).filter((w) => w.local_date === day),
    };
  });
  // One view at a time, so the page stays short on a phone. Links that edit
  // or record something open the view they need.
  const tab: Tab = TABS.some(([key]) => key === params.tab)
    ? (params.tab as Tab)
    : params.edit || params.plan || params.workout
      ? "record"
      : params.editPlan
        ? "schedule"
        : "week";
  const tabHref = (key: Tab) =>
    `/training?${new URLSearchParams({ ...(params.date ? { date } : {}), tab: key })}`;
  return (
    <>
      <p className="eyebrow">Schedule</p>
      <h1>TRAINING</h1>
      <p className="deck">See the week, then record the work.</p>
      <details className="date-switcher">
        <summary>Week starting {shortDate(date)} · Change date</summary>
        <form method="get" className="date-switcher-form">
          <label className="field">
            <span>Plan around date</span>
            <input
              type="date"
              name="date"
              defaultValue={date}
              min={campaign.start_date}
            />
          </label>
          <button className="button button-secondary">Open date</button>
        </form>
      </details>
      <nav className="tabs tabs-four" aria-label="Training">
        {TABS.map(([key, label]) => (
          <Link
            key={key}
            href={tabHref(key)}
            aria-current={tab === key ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tab === "week" &&
        activePlans.length === 0 &&
        !programmed.data?.length && (
          <div className="callout">
            Nothing scheduled this week.{" "}
            <Link href="/training/program">Import a training program →</Link> or{" "}
            <Link href={tabHref("schedule")}>add a weekly workout</Link>.
          </div>
        )}
      {tab === "week" && (
        <>
          <div className="section-head">
            <h2>NEXT SEVEN DAYS</h2>
            <span>
              <Link href="/training/program">Programs</Link>
            </span>
          </div>
          <div className="training-week">
            {upcoming.map(({ day, planned, recorded, workouts }) => (
              <section
                className={`training-day panel ${planned.length || recorded.length || workouts.length ? "" : "training-day-empty"}`}
                key={day}
              >
                <div className="training-day-head">
                  <div>
                    <span className="eyebrow">
                      {new Date(`${day}T00:00:00Z`).toLocaleDateString(
                        "en-US",
                        {
                          weekday: "long",
                          timeZone: "UTC",
                        },
                      )}
                    </span>
                    <h3>{shortDate(day)}</h3>
                  </div>
                  <Link
                    className="mini-link"
                    href={`/training?date=${day}&tab=record`}
                  >
                    + Add session
                  </Link>
                </div>
                {planned.length === 0 &&
                  recorded.length === 0 &&
                  workouts.length === 0 && (
                    <p className="subtle">No session planned or recorded.</p>
                  )}
                {planned.map((p) => {
                  const matching = recorded.find(
                    (s) => s.source_plan_id === p.id,
                  );
                  return (
                    <div className="training-day-entry" key={p.id}>
                      <strong>{p.title}</strong>
                      <span className="stamp stamp-neutral">
                        {matching?.outcome ?? "planned"}
                      </span>
                      <p>
                        {p.kind.toUpperCase()} ·{" "}
                        {p.prescription || "From your weekly schedule"}
                      </p>
                      <Link
                        className="mini-link"
                        href={
                          matching
                            ? `/training?date=${day}&edit=${matching.id}`
                            : `/training?date=${day}&plan=${p.id}`
                        }
                      >
                        {matching ? "Edit record →" : "Record session →"}
                      </Link>
                    </div>
                  );
                })}
                {workouts.map((w) => {
                  // Done on another day still counts for the planned workout.
                  const matching = sessions.find(
                    (s) => s.planned_workout_id === w.id,
                  );
                  return (
                    <div className="training-day-entry" key={w.id}>
                      <strong>{w.title}</strong>
                      <span className={outcomeStamp(matching?.outcome)}>
                        {matching?.outcome ?? `week ${w.week}`}
                      </span>
                      {workoutTargets(w, workoutContext(w, maxes)).length ? (
                        <>
                          <WorkoutTargets
                            targets={workoutTargets(
                              w,
                              workoutContext(w, maxes),
                            )}
                          />
                          {prescriptionNotes(w) && (
                            <p className="subtle">{prescriptionNotes(w)}</p>
                          )}
                        </>
                      ) : (
                        <p>
                          {w.kind.toUpperCase()} ·{" "}
                          {livePrescription(
                            w,
                            workoutContext(w, maxes, pacePerMile),
                          )}
                        </p>
                      )}
                      <Link
                        className="mini-link"
                        href={
                          matching
                            ? `/training?date=${day}&edit=${matching.id}`
                            : `/training?date=${day}&workout=${w.id}`
                        }
                      >
                        {matching ? "Edit record →" : "Record workout →"}
                      </Link>
                    </div>
                  );
                })}
                {recorded
                  .filter(
                    (s) =>
                      (!s.source_plan_id ||
                        !planned.some((p) => p.id === s.source_plan_id)) &&
                      (!s.planned_workout_id ||
                        !workouts.some((w) => w.id === s.planned_workout_id)),
                  )
                  .map((s) => (
                    <div className="training-day-entry" key={s.id}>
                      <strong>{s.title}</strong>
                      <span className={outcomeStamp(s.outcome)}>
                        {s.outcome ?? "planned"}
                      </span>
                      <p>
                        {s.kind.toUpperCase()} ·{" "}
                        {s.prescription || "Added session"}
                      </p>
                      <Link
                        className="mini-link"
                        href={`/training?date=${day}&edit=${s.id}`}
                      >
                        Edit record →
                      </Link>
                    </div>
                  ))}
              </section>
            ))}
          </div>
        </>
      )}
      {tab === "schedule" && (
        <>
          <div className="section-head" id="weekly-orders">
            <h2>WEEKLY SCHEDULE</h2>
          </div>
          <div className="grid two" style={{ alignItems: "start" }}>
            <WeeklyPlanForm key={editedPlan?.id ?? "new"} plan={editedPlan} />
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
                      <div className="row-actions">
                        <Link
                          className="button button-secondary"
                          href={`/training?editPlan=${p.id}`}
                        >
                          Edit
                        </Link>
                        <form action={retireWeeklyPlan}>
                          <input type="hidden" name="id" value={p.id} />
                          <WriteButton className="button button-secondary">
                            Remove
                          </WriteButton>
                        </form>
                      </div>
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
      )}
      {tab === "record" && (
        <>
          <div className="section-head" id="session-form">
            <h2>
              {edited.data
                ? "EDIT SESSION"
                : pickedPlan || pickedWorkout
                  ? "RECORD PLANNED SESSION"
                  : "ADD A SESSION"}
            </h2>
          </div>
          <div className="grid two" style={{ alignItems: "start" }}>
            <div>
              <p className="subtle">
                Planned work is the intention. Outcome and performed exercises
                record what happened. Log run distance and time on the Running
                page.
              </p>
              <SessionForm
                key={
                  edited.data
                    ? `${edited.data.id}-${edited.data.revision}`
                    : `${date}-${pickedPlan?.id ?? pickedWorkout?.id ?? "new"}`
                }
                date={pickedWorkout?.local_date ?? date}
                current={edited.data}
                template={pickedPlan}
                today={today}
                workout={
                  pickedWorkout && {
                    ...pickedWorkout,
                    prescription: livePrescription(
                      pickedWorkout,
                      workoutContext(pickedWorkout, maxes, pacePerMile),
                    ),
                  }
                }
                exercises={
                  Array.isArray(edited.data?.performed_exercises)
                    ? edited.data.performed_exercises
                    : pickedWorkout
                      ? targetsToExercises(pickedWorkout, maxes)
                      : []
                }
              />
            </div>
            <div className="panel">
              <p className="eyebrow">Other records</p>
              <p className="subtle">
                A session records the plan and outcome. A run record counts
                toward mileage; a strength mark updates its benchmark.
              </p>
              <div className="button-row">
                <Link
                  href="/objectives/running"
                  className="button button-secondary"
                >
                  Log a run
                </Link>
                <Link
                  href="/objectives/strength"
                  className="button button-secondary"
                >
                  Record a strength mark
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
      {tab === "history" && (
        <>
          <div className="section-head">
            <h2>RECORDED SESSIONS</h2>
            <span className="subtle">
              {shortDate(shiftDate(date, -3))} to{" "}
              {shortDate(shiftDate(date, 10))}
            </span>
          </div>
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
                    <span className={outcomeStamp(s.outcome)}>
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
        </>
      )}
    </>
  );
}
