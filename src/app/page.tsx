import { syncRunsQuietly } from "@/lib/intervals";
import Link from "next/link";
import { GoalList } from "@/components/goal-list";
import {
  requireCampaign,
  getMaxes,
  getCurrentFiveK,
  getGoals,
  getLongTermGoals,
  getOrders,
  maxesByLift,
  workoutContext,
} from "@/lib/data";
import { resolvePaceTokens, workoutTargets } from "@/lib/program";
import { WorkoutTargets } from "@/components/workout-targets";
import {
  daysBetween,
  evaluateOrders,
  LIFTS,
  M_PER_MILE,
  ordersForDate,
  shiftDate,
  shortDate,
  weightSituation,
  outcomeStamp,
  campaignDays,
  checkStreaks,
  streakStats,
  wellbeingSeries,
  longTermProgress,
} from "@/lib/domain";
import { CampaignGrid } from "@/components/campaign-grid";

export default async function Home() {
  const { db, campaign, today } = await requireCampaign();
  await syncRunsQuietly(db, campaign);
  const [
    checkins,
    runs,
    lifts,
    sessions,
    weekly,
    versions,
    programmed,
    maxes,
    goals,
    fiveK,
    longTerm,
  ] = await Promise.all([
    db
      .from("daily_check_ins")
      .select("*")
      .eq("campaign_id", campaign.id)
      .gte("local_date", campaign.start_date)
      .order("local_date", { ascending: false })
      .limit(400),
    db
      .from("runs")
      .select("*")
      .eq("campaign_id", campaign.id)
      .gte("local_date", campaign.start_date)
      .lte("local_date", today)
      .order("local_date", { ascending: false })
      .limit(1000),
    db
      .from("strength_entries")
      .select("*")
      .eq("campaign_id", campaign.id)
      .order("local_date", { ascending: false })
      .limit(100),
    db
      .from("training_sessions")
      .select("*")
      .eq("campaign_id", campaign.id)
      .eq("local_date", today),
    db
      .from("weekly_plan_entries")
      .select("*")
      .eq("campaign_id", campaign.id)
      .eq("weekday", new Date(`${today}T00:00:00Z`).getUTCDay())
      .lte("effective_from", today),
    getOrders(campaign.id, db),
    db
      .from("planned_workouts")
      .select("*, programs(training_maxes,assistance)")
      .eq("campaign_id", campaign.id)
      .eq("local_date", today)
      .order("position"),
    getMaxes(campaign.id, db),
    getGoals(campaign.id, db),
    getCurrentFiveK(campaign.id, db),
    getLongTermGoals(campaign.id, db),
  ]);
  const currentMaxes = maxesByLift(maxes);
  for (const result of [checkins, runs, lifts, sessions, weekly, programmed])
    if (result.error) throw new Error(result.error.message);
  // Planned workouts from the last three days that haven't been recorded.
  const recentPlanned = await db
    .from("planned_workouts")
    .select("id,local_date,title,kind")
    .eq("campaign_id", campaign.id)
    .gte("local_date", shiftDate(today, -3))
    .lt("local_date", today)
    .in("kind", ["lift", "run"])
    .order("local_date");
  const recentIds = (recentPlanned.data ?? []).map((w) => w.id);
  const doneIds = new Set(
    recentIds.length
      ? (
          (
            await db
              .from("training_sessions")
              .select("planned_workout_id")
              .eq("campaign_id", campaign.id)
              .in("planned_workout_id", recentIds)
          ).data ?? []
        ).map((s) => s.planned_workout_id)
      : [],
  );
  // Optional runs aren't worth nagging about.
  const missed = (recentPlanned.data ?? []).filter(
    (w) => !doneIds.has(w.id) && !/^optional/i.test(w.title),
  );
  const todayCheckin =
    checkins.data?.find((c) => c.local_date === today) ?? null;
  const orders = evaluateOrders(
    todayCheckin,
    ordersForDate(versions, today, false, goals),
  );
  const days = campaignDays(
    campaign.start_date,
    campaign.target_date,
    today,
    checkins.data ?? [],
    versions,
    goals,
  );
  const streak = streakStats(days, today);
  const goalStreaks = checkStreaks(
    campaign.start_date,
    today,
    checkins.data ?? [],
    versions,
    goals,
  );
  const feeling =
    wellbeingSeries(checkins.data ?? [], shiftDate(today, -6), today).at(-1)
      ?.average ?? null;
  const weight = weightSituation(
    checkins.data ?? [],
    today,
    campaign.start_date,
    campaign.target_date,
  );
  const miles = (runs.data ?? []).reduce(
    (total, run) => total + Number(run.distance_m) / M_PER_MILE,
    0,
  );
  const recent = (runs.data ?? [])
    .filter((run) => run.local_date >= shiftDate(today, -6))
    .reduce((total, run) => total + Number(run.distance_m) / M_PER_MILE, 0);
  const remaining = Math.max(0, daysBetween(today, campaign.target_date));
  const plannedToday = (weekly.data ?? []).filter(
    (p) =>
      (!p.effective_until || p.effective_until > today) &&
      !(sessions.data ?? []).some((s) => s.source_plan_id === p.id),
  );
  return (
    <>
      <div className="hero">
        <div>
          <p className="eyebrow">Situation report / {shortDate(today)}</p>
          <h1>
            THE CAMPAIGN
            <br />
            CONTINUES.
          </h1>
          <p className="deck">
            One day at a time. Keep the larger objective in view.
          </p>
          <Link className="button button-gold hero-action" href="/check-in">
            {todayCheckin
              ? "Update today's check-in"
              : "Report today's check-in"}
          </Link>
        </div>
        <div className="hero-target">
          <span className="eyebrow">Target date</span>
          <strong>04 OCT 2026</strong>
          <span className="stamp stamp-neutral">{remaining} DAYS REMAIN</span>
        </div>
      </div>
      <div className="grid two today-grid">
        <section>
          <div className="section-head">
            <h2>TODAY&apos;S TRAINING</h2>
            <Link href="/training">Open schedule →</Link>
          </div>
          {missed.length > 0 && (
            <div className="catch-up">
              <p className="eyebrow">Not recorded yet</p>
              <ul>
                {missed.map((w) => (
                  <li key={w.id}>
                    <span>
                      {new Date(`${w.local_date}T12:00:00Z`).toLocaleDateString(
                        "en-US",
                        {
                          weekday: "short",
                          timeZone: "UTC",
                        },
                      )}
                      : {w.title}
                    </span>
                    <Link
                      className="mini-link"
                      href={`/training?date=${w.local_date}&workout=${w.id}#session-form`}
                    >
                      Record →
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="subtle">
                Did it late? Record it and set the date you actually did it.
              </p>
            </div>
          )}
          <div className="panel">
            {sessions.data?.length ||
            plannedToday.length ||
            programmed.data?.length ? (
              <ul className="log-list">
                {programmed.data?.map((w) => {
                  const done = sessions.data?.find(
                    (s) => s.planned_workout_id === w.id,
                  );
                  return (
                    <li key={w.id} className="todays-workout">
                      <div>
                        <span className="eyebrow">
                          Today&apos;s workout · week {w.week}
                        </span>
                        <strong>{w.title}</strong>
                        {workoutTargets(w, workoutContext(w, currentMaxes))
                          .length ? (
                          <WorkoutTargets
                            targets={workoutTargets(
                              w,
                              workoutContext(w, currentMaxes),
                            )}
                          />
                        ) : (
                          <p>
                            {resolvePaceTokens(
                              w.prescription,
                              fiveK?.perMile ?? null,
                            )}
                          </p>
                        )}
                        {done?.actual_notes && (
                          <p className="workout-result">
                            <strong>Done:</strong> {done.actual_notes}
                          </p>
                        )}
                      </div>
                      {done ? (
                        <span className={outcomeStamp(done.outcome)}>
                          {done.outcome ?? "planned"}
                        </span>
                      ) : (
                        <Link
                          className="button button-gold"
                          href={`/training?date=${today}&workout=${w.id}#session-form`}
                        >
                          Record
                        </Link>
                      )}
                    </li>
                  );
                })}
                {sessions.data
                  ?.filter(
                    (s) =>
                      !s.planned_workout_id ||
                      !programmed.data?.some(
                        (w) => w.id === s.planned_workout_id,
                      ),
                  )
                  .map((s) => (
                    <li key={s.id}>
                      <div>
                        <strong>{s.title}</strong>
                        <p>
                          {s.kind.toUpperCase()} ·{" "}
                          {s.prescription || "No prescription entered"}
                        </p>
                      </div>
                      <span className={outcomeStamp(s.outcome)}>
                        {s.outcome ?? "planned"}
                      </span>
                    </li>
                  ))}
                {plannedToday.map((p) => (
                  <li key={p.id}>
                    <div>
                      <strong>{p.title}</strong>
                      <p>
                        {p.kind.toUpperCase()} ·{" "}
                        {p.prescription || "Standing weekly order"}
                      </p>
                    </div>
                    <Link
                      className="mini-link"
                      href={`/training?date=${today}&plan=${p.id}`}
                    >
                      Record →
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty">
                No training sessions planned today. Add a lifting, running, or
                recovery order.
              </div>
            )}
            <div style={{ marginTop: 20 }}>
              <Link className="button button-secondary" href="/training">
                Plan training
              </Link>
            </div>
          </div>
        </section>
        <section>
          <div className="section-head">
            <h2>DAILY GOALS</h2>
            <Link href="/check-in">Open check-in →</Link>
          </div>
          <div className="panel">
            <p className="eyebrow">
              {orders.filter((o) => o.status === "met").length} of{" "}
              {orders.length} complete ·{" "}
              {orders.filter((o) => o.status === "unrecorded").length}{" "}
              unrecorded
            </p>
            <GoalList orders={orders} isToday streaks={goalStreaks} />
          </div>
        </section>
      </div>
      <section style={{ marginTop: 32 }}>
        <div className="section-head">
          <h2>CAMPAIGN GRID</h2>
          <Link href="/objectives/streaks">Goal by goal →</Link>
        </div>
        <div className="panel">
          <div className="streak-stats">
            <div>
              <strong>{streak.current}</strong>
              <span>Day streak</span>
            </div>
            <div>
              <strong>{streak.best}</strong>
              <span>Best streak</span>
            </div>
            <div>
              <strong>{streak.perfect}</strong>
              <span>Perfect days</span>
            </div>
            <div>
              <strong>
                {streak.average == null
                  ? "–"
                  : `${Math.round(streak.average * 100)}%`}
              </strong>
              <span>Average day</span>
            </div>
            <div>
              <strong>
                <Link href="/objectives/ratings" className="plain-link">
                  {feeling == null ? "–" : feeling.toFixed(1)}
                </Link>
              </strong>
              <span>Well-being, 7 days</span>
            </div>
          </div>
          <CampaignGrid days={days} today={today} />
          <p className="subtle" style={{ marginTop: 8 }}>
            A streak counts days where you hit at least 75% of your goals. Tap a
            day to open its check-in.
          </p>
        </div>
      </section>
      <div className="grid three" style={{ marginTop: 32 }}>
        <section className="panel panel-dark">
          <p className="eyebrow">Current position / weight</p>
          <div>
            <span className="stat-number">
              {weight.latest ? (
                Number(weight.latest.weight_lb).toFixed(1)
              ) : (
                <span className="stat-empty">—</span>
              )}
            </span>
            <span className="stat-unit">lb</span>
          </div>
          <div className="rule" />
          <p className="status-line">{weight.status}</p>
          <p className="subtle">
            {weight.mean != null
              ? `7-day mean ${weight.mean.toFixed(1)} lb from ${weight.count} entries`
              : "Actual weigh-ins will establish your trend."}
          </p>
          <Link href="/objectives/weight" className="mini-link">
            Weight intelligence →
          </Link>
        </section>
        <section className="panel panel-gold">
          <p className="eyebrow">Running / 500-mile objective</p>
          <div>
            <span className="stat-number">{miles.toFixed(1)}</span>
            <span className="stat-unit">miles</span>
          </div>
          <div className="progress">
            <span style={{ width: `${Math.min(100, miles / 5)}%` }} />
          </div>
          <p className="subtle">{recent.toFixed(1)} miles in the last 7 days</p>
          <Link href="/objectives/running" className="mini-link">
            Running report →
          </Link>
        </section>
        <section className="panel panel-gold">
          <p className="eyebrow">Strength / four objectives</p>
          <div className="stat-number">
            {
              LIFTS.filter((lift) =>
                (lifts.data ?? []).some(
                  (entry) =>
                    entry.lift === lift.key &&
                    Number(entry.benchmark_lb) >= lift.target,
                ),
              ).length
            }
            <span className="stat-unit">/ 4 at target</span>
          </div>
          <div className="rule" />
          <p className="subtle">Bench · overhead press · squat · deadlift</p>
          <Link href="/objectives/strength" className="mini-link">
            Strength report →
          </Link>
        </section>
      </div>
      {longTerm.length > 0 && (
        <div className="grid three" style={{ marginTop: 24 }}>
          {longTerm.map((goal) => {
            const p = longTermProgress(goal, goal.done, today);
            return (
              <section key={goal.id} className="panel panel-gold">
                <p className="eyebrow">
                  {goal.name} / {Number(goal.target).toLocaleString("en-US")}{" "}
                  {goal.unit}
                </p>
                <div>
                  <span className="stat-number">
                    {Number(p.done.toFixed(1)).toLocaleString("en-US")}
                  </span>
                  <span className="stat-unit">{goal.unit}</span>
                </div>
                <div className="progress">
                  <span style={{ width: `${p.percent}%` }} />
                </div>
                <p className="subtle">
                  {p.met
                    ? "Goal met."
                    : `${Math.abs(p.ahead).toFixed(1)} ${p.ahead >= 0 ? "ahead of" : "behind"} pace${p.perWeekNeeded != null ? ` · ${p.perWeekNeeded.toFixed(1)} a week to finish` : ""}`}
                </p>
                <Link href="/objectives/long-term" className="mini-link">
                  Long-term goals →
                </Link>
              </section>
            );
          })}
        </div>
      )}
      <div className="callout">
        <strong>Campaign objective:</strong> 180 lb · 500 miles · sub-25 5K ·
        lift targets by October 4, 2026.
      </div>
    </>
  );
}
