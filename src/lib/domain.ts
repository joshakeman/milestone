export const START = "2026-01-05";
export const TARGET = "2026-10-04";
export const ZONE = "America/New_York";
export const LIFTS = [
  { key: "bench", name: "Bench press", baseline: 135, target: 185 },
  { key: "ohp", name: "Overhead press", baseline: 85, target: 115 },
  { key: "squat", name: "Squat", baseline: 185, target: 275 },
  { key: "deadlift", name: "Deadlift", baseline: 225, target: 315 },
] as const;
export const M_PER_MILE = 1609.344;

export type Checkin = {
  id?: string;
  local_date: string;
  weight_lb: number | null;
  calories: number | null;
  protein_g: number | null;
  fiber_g: number | null;
  sweets: boolean | null;
  soda: boolean | null;
  reading: boolean | null;
  training_status: string | null;
  notes: string;
  revision?: number;
  custom?: Record<string, boolean | number | null> | null;
  wellbeing?: number | null;
  nutrition_auto?: boolean;
  auto_fields?: string[] | null;
};

export function todayInZone(timezone = ZONE) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (name: string) => parts.find((p) => p.type === name)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function daysBetween(start: string, end: string) {
  return Math.round(
    (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
      86400000,
  );
}

export function shiftDate(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000)
    .toISOString()
    .slice(0, 10);
}

export function shortDate(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

export type Order = {
  key: string;
  label: string;
  threshold: number | null;
  active: boolean;
  // Custom goals only: yes/no, or a number compared with the threshold.
  kind?: GoalKind;
  unit?: string;
  custom?: boolean;
  // Editable base name ("Protein"); label adds the target.
  name?: string;
  builtin?: boolean;
};

// How each built-in goal is measured, for renaming and re-targeting.
export const BUILTIN_GOALS: Record<
  string,
  { name: string; kind: GoalKind; unit: string }
> = {
  weight: { name: "Weight logged", kind: "check", unit: "" },
  training: {
    name: "Training / recovery plan followed",
    kind: "check",
    unit: "",
  },
  calories: { name: "Calories", kind: "at_most", unit: "" },
  protein: { name: "Protein", kind: "at_least", unit: "g" },
  fiber: { name: "Fiber", kind: "at_least", unit: "g" },
  sweets: { name: "No sweets", kind: "check", unit: "" },
  soda: { name: "No soda", kind: "check", unit: "" },
  reading: { name: "Reading done", kind: "check", unit: "" },
};
export type GoalKind = "check" | "at_least" | "at_most" | "rating";
export type Goal = {
  goal_key: string;
  label: string;
  kind: GoalKind;
  target: number | string | null;
  unit: string;
  position: number;
  effective_from: string;
  effective_until: string | null;
};

export function goalLabel(
  goal: Pick<Goal, "label" | "kind" | "target" | "unit">,
) {
  if (goal.kind === "rating")
    return goal.target == null
      ? `${goal.label} (1–10)`
      : `${goal.label} at least ${Number(goal.target)}/10`;
  if (goal.kind === "check" || goal.target == null) return goal.label;
  const amount = `${Number(goal.target).toLocaleString()}${goal.unit ? ` ${goal.unit}` : ""}`;
  return `${goal.label} ${goal.kind === "at_least" ? "at least" : "at most"} ${amount}`;
}

const activeOn = (g: Goal, date: string) =>
  g.effective_from <= date && (!g.effective_until || g.effective_until > date);

// Every custom goal in force on a date, including ratings without a target
// (tracked but not scored). Used for the check-in form and saving answers.
export function customGoalsForDate(goals: Goal[], date: string) {
  return goals
    .filter((g) => activeOn(g, date))
    .sort((a, b) => a.position - b.position);
}

// Custom goals that count toward the day's score. A rating only counts when
// it has a target.
export function goalsForDate(goals: Goal[], date: string): Order[] {
  return customGoalsForDate(goals, date)
    .filter((g) => g.kind !== "rating" || g.target != null)
    .map(goalToOrder);
}

export function goalToOrder(g: Goal): Order {
  return {
    key: g.goal_key,
    label: goalLabel(g),
    name: g.label,
    threshold: g.target == null ? null : Number(g.target),
    active: true,
    kind: g.kind,
    unit: g.unit,
    custom: true,
  };
}
export const DEFAULT_ORDERS: Order[] = [
  { key: "weight", label: "Weight logged", threshold: null, active: true },
  {
    key: "training",
    label: "Training / recovery plan followed",
    threshold: null,
    active: true,
  },
  {
    key: "calories",
    label: "Calories at or below 2,000",
    threshold: 2000,
    active: true,
  },
  {
    key: "protein",
    label: "Protein at least 130 g",
    threshold: 130,
    active: true,
  },
  { key: "fiber", label: "Fiber at least 30 g", threshold: 30, active: true },
  { key: "sweets", label: "No sweets", threshold: null, active: true },
  { key: "soda", label: "No soda", threshold: null, active: true },
  { key: "reading", label: "Reading done", threshold: null, active: true },
];

export function ordersForDate(
  versions: Array<{
    order_key: string;
    effective_from: string;
    threshold: number | null;
    active: boolean;
    label?: string | null;
  }>,
  date: string,
  includeInactive = false,
  goals: Goal[] = [],
): Order[] {
  return [
    ...builtinOrdersForDate(versions, date, includeInactive),
    ...goalsForDate(goals, date),
  ];
}

function builtinOrdersForDate(
  versions: Array<{
    order_key: string;
    effective_from: string;
    threshold: number | null;
    active: boolean;
    label?: string | null;
  }>,
  date: string,
  includeInactive: boolean,
): Order[] {
  return DEFAULT_ORDERS.map((order) => {
    const version = versions
      .filter((v) => v.order_key === order.key && v.effective_from <= date)
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0];
    const threshold =
      version?.threshold != null ? Number(version.threshold) : order.threshold;
    const spec = BUILTIN_GOALS[order.key];
    const name = version?.label ?? spec.name;
    const label = version?.label
      ? goalLabel({
          label: name,
          kind: spec.kind,
          target: threshold,
          unit: spec.unit,
        })
      : order.key === "calories"
        ? `Calories at or below ${threshold?.toLocaleString()}`
        : order.key === "protein"
          ? `Protein at least ${threshold} g`
          : order.key === "fiber"
            ? `Fiber at least ${threshold} g`
            : order.label;
    return {
      key: order.key,
      label,
      name,
      threshold,
      active: version?.active ?? order.active,
      kind: spec.kind,
      unit: spec.unit,
      builtin: true,
    };
  }).filter((order) => includeInactive || order.active);
}

export function evaluateOrders(checkin: Checkin | null, orders: Order[]) {
  return orders.map((order) => {
    if (!checkin)
      return {
        ...order,
        status: "unrecorded" as const,
        actual: null,
        fromHealth: false,
      };
    const c = checkin;
    let value: boolean | null = null;
    switch (order.key) {
      case "weight":
        value = c.weight_lb == null ? null : true;
        break;
      case "training":
        value =
          c.training_status == null
            ? null
            : ["completed", "recovery", "modified"].includes(c.training_status);
        break;
      case "calories":
        value =
          c.calories == null ? null : c.calories <= (order.threshold ?? 2000);
        break;
      case "protein":
        value =
          c.protein_g == null ? null : c.protein_g >= (order.threshold ?? 130);
        break;
      case "fiber":
        value = c.fiber_g == null ? null : c.fiber_g >= (order.threshold ?? 30);
        break;
      case "sweets":
        value = c.sweets == null ? null : !c.sweets;
        break;
      case "soda":
        value = c.soda == null ? null : !c.soda;
        break;
      case "reading":
        value = c.reading;
        break;
      default: {
        const answer = c.custom?.[order.key];
        if (answer == null) value = null;
        else if (order.kind === "check") value = answer === true;
        else if (order.kind === "rating" && typeof answer === "number")
          value = order.threshold == null ? null : answer >= order.threshold;
        else if (typeof answer === "number" && order.threshold != null)
          value =
            order.kind === "at_most"
              ? answer <= order.threshold
              : answer >= order.threshold;
      }
    }
    return {
      ...order,
      status:
        value == null
          ? ("unrecorded" as const)
          : value
            ? ("met" as const)
            : ("missed" as const),
      actual: recordedValue(checkin, order),
      fromHealth: Boolean(
        checkin?.auto_fields?.includes(FIELD_FOR_ORDER[order.key] ?? ""),
      ),
    };
  });
}

const FIELD_FOR_ORDER: Record<string, string> = {
  weight: "weight_lb",
  calories: "calories",
  protein: "protein_g",
  fiber: "fiber_g",
};

// The number behind a goal, for display next to it ("1,850", "150 g").
export function recordedValue(checkin: Checkin | null, order: Order) {
  if (!checkin) return null;
  const n = (v: number | string | null | undefined, unit = "") =>
    v == null ? null : `${Number(v).toLocaleString()}${unit ? ` ${unit}` : ""}`;
  switch (order.key) {
    case "weight":
      return n(checkin.weight_lb, "lb");
    case "calories":
      return n(checkin.calories, "kcal");
    case "protein":
      return n(checkin.protein_g, "g");
    case "fiber":
      return n(checkin.fiber_g, "g");
    default: {
      const answer = checkin.custom?.[order.key];
      if (typeof answer !== "number") return null;
      return order.kind === "rating" ? `${answer}/10` : n(answer, order.unit);
    }
  }
}

export function weightSituation(
  rows: Array<{ local_date: string; weight_lb: number | null }>,
  today: string,
  start = START,
  target = TARGET,
) {
  const actual = rows
    .filter(
      (r): r is { local_date: string; weight_lb: number } =>
        r.weight_lb != null,
    )
    .sort((a, b) => a.local_date.localeCompare(b.local_date));
  const latest = actual.at(-1) ?? null;
  const samples = actual.filter(
    (r) => r.local_date >= shiftDate(today, -6) && r.local_date <= today,
  );
  if (!latest)
    return {
      latest: null,
      mean: null,
      count: 0,
      status: "No weigh-ins yet",
      reference: null,
    };
  const mean = samples.length
    ? samples.reduce((sum, r) => sum + r.weight_lb, 0) / samples.length
    : null;
  if (daysBetween(latest.local_date, today) > 3)
    return {
      latest,
      mean,
      count: samples.length,
      status: "Update weigh-in",
      reference: null,
    };
  if (samples.length < 3 || mean == null)
    return {
      latest,
      mean,
      count: samples.length,
      status: "Establishing trend",
      reference: null,
    };
  const total = daysBetween(start, target);
  const ref =
    samples.reduce(
      (sum, r) =>
        sum +
        200 -
        20 * Math.min(1, Math.max(0, daysBetween(start, r.local_date) / total)),
      0,
    ) / samples.length;
  const delta = mean - ref;
  return {
    latest,
    mean,
    count: samples.length,
    status:
      delta > 2
        ? "Above reference"
        : delta < -2
          ? "Ahead of reference"
          : "Near planned course",
    reference: ref,
  };
}

export function pace(seconds: number, meters: number) {
  const secondsPerMile = Math.round(seconds / (meters / M_PER_MILE));
  const minutes = Math.floor(secondsPerMile / 60);
  return `${minutes}:${String(secondsPerMile % 60).padStart(2, "0")}/mi`;
}

// Least-squares trend over the last four weeks of weigh-ins, extended to the
// target date. Needs enough spread that one heavy day can't swing it.
export function weightProjection(
  rows: Array<{ local_date: string; weight_lb: number | null }>,
  today: string,
  target = TARGET,
  goal = 180,
) {
  const from = shiftDate(today, -27);
  const points = rows
    .filter(
      (r): r is { local_date: string; weight_lb: number } =>
        r.weight_lb != null && r.local_date >= from && r.local_date <= today,
    )
    .map((r) => ({
      x: daysBetween(from, r.local_date),
      y: Number(r.weight_lb),
    }));
  const span = points.length
    ? Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x))
    : 0;
  if (points.length < 7 || span < 10)
    return { ready: false as const, count: points.length, span };
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  const slope =
    points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) /
    points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  const now = my + slope * (daysBetween(from, today) - mx);
  const atTarget = now + slope * daysBetween(today, target);
  const goalDate =
    slope < 0 && now > goal
      ? shiftDate(today, Math.ceil((goal - now) / slope))
      : null;
  return {
    ready: true as const,
    count: n,
    span,
    perWeek: slope * 7,
    trendNow: now,
    atTarget,
    goalDate,
    neededPerWeek: ((goal - now) / Math.max(1, daysBetween(today, target))) * 7,
  };
}

// Stamp style for a training session outcome.
export function outcomeStamp(outcome: string | null | undefined) {
  return outcome === "completed"
    ? "stamp stamp-good"
    : outcome === "partial"
      ? "stamp stamp-partial"
      : outcome === "missed"
        ? "stamp stamp-warn"
        : "stamp stamp-neutral";
}

// Share of the day's active goals that were met. Unrecorded goals count as
// not met; a day with no check-in at all has no score.
export function dayScore(evaluated: Array<{ status: string }>) {
  const total = evaluated.length;
  const met = evaluated.filter((o) => o.status === "met").length;
  return { met, total, score: total ? met / total : null };
}

// Red (0) through yellow (0.5) to green (1).
export function scoreColor(score: number) {
  const clamped = Math.min(1, Math.max(0, score));
  const hue = Math.round(4 + clamped * 116);
  const lightness = Math.round(46 - clamped * 10);
  return `hsl(${hue} 62% ${lightness}%)`;
}

export const GOOD_DAY = 0.75;

// Streaks of good days (75% or more). Today only breaks the current streak
// once it has a check-in; until then the streak runs through yesterday.
export function streakStats(
  days: Array<{ date: string; score: number | null }>,
  today: string,
) {
  const past = days
    .filter((d) => d.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  let best = 0;
  let run = 0;
  for (const d of past) {
    run = d.score != null && d.score >= GOOD_DAY ? run + 1 : 0;
    best = Math.max(best, run);
  }
  let current = 0;
  for (let i = past.length - 1; i >= 0; i--) {
    const d = past[i];
    // Today is still in progress: it adds to the streak once it's good
    // enough, but can't break it before the day is over.
    if (d.date === today && (d.score == null || d.score < GOOD_DAY)) continue;
    if (d.score != null && d.score >= GOOD_DAY) current++;
    else break;
  }
  const scored = past.filter((d) => d.score != null);
  return {
    current,
    best,
    perfect: scored.filter((d) => d.score === 1).length,
    reported: scored.length,
    average: scored.length
      ? scored.reduce((sum, d) => sum + d.score!, 0) / scored.length
      : null,
  };
}

// One entry per campaign day for the grid: score from that day's check-in
// against the goals that applied that day.
export function campaignDays(
  start: string,
  end: string,
  today: string,
  checkins: Checkin[],
  versions: Parameters<typeof ordersForDate>[0],
  goals: Goal[],
) {
  const byDate = new Map(checkins.map((c) => [c.local_date, c]));
  const days = [];
  for (let date = start; date <= end; date = shiftDate(date, 1)) {
    const checkin = byDate.get(date) ?? null;
    const future = date > today;
    const result =
      checkin && !future
        ? dayScore(
            evaluateOrders(
              checkin,
              ordersForDate(versions, date, false, goals),
            ),
          )
        : { met: 0, total: 0, score: null };
    days.push({ date, future, ...result });
  }
  return days;
}
export type CampaignDay = ReturnType<typeof campaignDays>[number];

// Per-goal record for the Streaks page: each day's status for every goal
// that applied, plus hit rates over the campaign and the last seven days.
export function goalHistory(
  start: string,
  today: string,
  checkins: Checkin[],
  versions: Parameters<typeof ordersForDate>[0],
  goals: Goal[],
) {
  const byDate = new Map(checkins.map((c) => [c.local_date, c]));
  const rows = new Map<
    string,
    { key: string; label: string; days: Map<string, string> }
  >();
  for (let date = start; date <= today; date = shiftDate(date, 1)) {
    const evaluated = evaluateOrders(
      byDate.get(date) ?? null,
      ordersForDate(versions, date, false, goals),
    );
    for (const order of evaluated) {
      const row = rows.get(order.key) ?? {
        key: order.key,
        label: order.label,
        days: new Map(),
      };
      row.label = order.label;
      row.days.set(date, order.status);
      rows.set(order.key, row);
    }
  }
  const weekAgo = shiftDate(today, -6);
  return [...rows.values()].map((row) => {
    const rate = (from: string) => {
      const counted = [...row.days].filter(
        ([date, status]) =>
          date >= from && (date < today || status !== "unrecorded"),
      );
      const met = counted.filter(([, status]) => status === "met").length;
      return counted.length ? met / counted.length : null;
    };
    return {
      key: row.key,
      label: row.label,
      days: row.days,
      overall: rate(start),
      week: rate(weekAgo),
    };
  });
}

// Current run of consecutive met days for each yes/no goal in force on
// `date`, counting back from it. An unanswered `date` doesn't break the run
// (the day isn't over); any earlier day that isn't met ends it.
export function checkStreaks(
  start: string,
  date: string,
  checkins: Checkin[],
  versions: Parameters<typeof ordersForDate>[0],
  goals: Goal[],
) {
  const byDate = new Map(checkins.map((c) => [c.local_date, c]));
  const streaks: Record<string, number> = {};
  const open = new Set(
    ordersForDate(versions, date, false, goals)
      .filter((o) => o.kind === "check")
      .map((o) => o.key),
  );
  for (const key of open) streaks[key] = 0;
  for (let d = date; d >= start && open.size; d = shiftDate(d, -1)) {
    const evaluated = evaluateOrders(
      byDate.get(d) ?? null,
      ordersForDate(versions, d, false, goals),
    );
    for (const key of [...open]) {
      const status = evaluated.find((o) => o.key === key)?.status;
      if (status === "met") streaks[key]++;
      else if (!(d === date && status === "unrecorded")) open.delete(key);
    }
  }
  return streaks;
}

// Daily well-being scores with a trailing 7-day mean over the days that
// have a score.
export function wellbeingSeries(
  rows: Array<{ local_date: string; wellbeing?: number | null }>,
  start: string,
  end: string,
) {
  return ratingSeries(
    rows.map((r) => ({ local_date: r.local_date, value: r.wellbeing })),
    start,
    end,
  );
}

// Daily 1–10 values with a trailing 7-day mean over the days that have one.
export function ratingSeries(
  rows: Array<{ local_date: string; value?: number | null }>,
  start: string,
  end: string,
) {
  const byDate = new Map(
    rows
      .filter((r) => r.value != null)
      .map((r) => [r.local_date, Number(r.value)]),
  );
  const points = [];
  for (let date = start; date <= end; date = shiftDate(date, 1)) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      const v = byDate.get(shiftDate(date, -i));
      if (v != null) week.push(v);
    }
    points.push({
      date,
      value: byDate.get(date) ?? null,
      average: week.length
        ? week.reduce((a, b) => a + b, 0) / week.length
        : null,
    });
  }
  return points;
}

export type LongTermGoal = {
  id: string;
  goal_key: string;
  name: string;
  unit: string;
  target: number;
  start_date: string;
  target_date: string;
};

// Where a cumulative goal stands against a straight-line pace from its start
// date to its target date. Days count inclusively, so on the start date one
// day's share is already expected.
export function longTermProgress(
  goal: Pick<LongTermGoal, "target" | "start_date" | "target_date">,
  done: number,
  today: string,
) {
  const target = Number(goal.target);
  const totalDays = daysBetween(goal.start_date, goal.target_date) + 1;
  const clamped =
    today < goal.start_date
      ? goal.start_date
      : today > goal.target_date
        ? goal.target_date
        : today;
  const elapsed =
    today < goal.start_date ? 0 : daysBetween(goal.start_date, clamped) + 1;
  const daysLeft = today > goal.target_date ? 0 : totalDays - elapsed + 1;
  const expected = (target * elapsed) / totalDays;
  const remaining = Math.max(0, target - done);
  const perDay = daysLeft > 0 ? remaining / daysLeft : null;
  return {
    done,
    target,
    percent: Math.min(100, (done / target) * 100),
    expected,
    ahead: done - expected,
    remaining,
    daysLeft,
    perDayNeeded: perDay,
    perWeekNeeded: perDay == null ? null : perDay * 7,
    projected: elapsed > 0 ? (done / elapsed) * totalDays : null,
    met: done >= target,
  };
}

// "1h 25m" for hour goals, "12.5 pages" otherwise.
export function amountText(amount: number, unit: string) {
  if (unit === "hours") {
    const minutes = Math.round(amount * 60);
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
  }
  return `${Number(amount.toFixed(2)).toLocaleString("en-US")} ${unit}`;
}
