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
};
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
  }>,
  date: string,
  includeInactive = false,
): Order[] {
  return DEFAULT_ORDERS.map((order) => {
    const version = versions
      .filter((v) => v.order_key === order.key && v.effective_from <= date)
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0];
    const threshold = version?.threshold ?? order.threshold;
    const label =
      order.key === "calories"
        ? `Calories at or below ${threshold?.toLocaleString()}`
        : order.key === "protein"
          ? `Protein at least ${threshold} g`
          : order.key === "fiber"
            ? `Fiber at least ${threshold} g`
            : order.label;
    return {
      key: order.key,
      label,
      threshold,
      active: version?.active ?? order.active,
    };
  }).filter((order) => includeInactive || order.active);
}

export function evaluateOrders(checkin: Checkin | null, orders: Order[]) {
  return orders.map((order) => {
    if (!checkin) return { ...order, status: "unrecorded" as const };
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
    }
    return {
      ...order,
      status:
        value == null
          ? ("unrecorded" as const)
          : value
            ? ("met" as const)
            : ("missed" as const),
    };
  });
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
