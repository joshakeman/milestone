import assert from "node:assert/strict";
import test from "node:test";
import {
  checkStreaks,
  dayScore,
  evaluateOrders,
  goalHistory,
  goalLabel,
  ordersForDate,
  scoreColor,
  streakStats,
  shiftDate,
  wellbeingSeries,
  type Checkin,
  type Goal,
} from "../src/lib/domain.ts";

const water: Goal = {
  goal_key: "w",
  label: "Water",
  kind: "at_least",
  target: 100,
  unit: "oz",
  position: 0,
  effective_from: "2026-01-05",
  effective_until: null,
};
const stretch: Goal = {
  goal_key: "s",
  label: "Stretched",
  kind: "check",
  target: null,
  unit: "",
  position: 1,
  effective_from: "2026-01-10",
  effective_until: "2026-01-20",
};
const base: Checkin = {
  local_date: "2026-01-12",
  weight_lb: null,
  calories: null,
  protein_g: null,
  fiber_g: null,
  sweets: null,
  soda: null,
  reading: null,
  training_status: null,
  notes: "",
};

test("custom goals join the day's orders only while they apply", () => {
  assert.equal(goalLabel(water), "Water at least 100 oz");
  const keys = (date: string) =>
    ordersForDate([], date, false, [water, stretch]).map((o) => o.key);
  assert.deepEqual(keys("2026-01-06").slice(-1), ["w"]);
  assert.deepEqual(keys("2026-01-12").slice(-2), ["w", "s"]);
  assert.deepEqual(keys("2026-01-20").slice(-1), ["w"]);
});

test("custom answers are scored like the built-in orders", () => {
  const orders = ordersForDate([], "2026-01-12", false, [
    water,
    stretch,
  ]).filter((o) => o.custom);
  const status = (custom: Checkin["custom"]) =>
    evaluateOrders({ ...base, custom }, orders).map((o) => o.status);
  assert.deepEqual(status({ w: 120, s: true }), ["met", "met"]);
  assert.deepEqual(status({ w: 80, s: false }), ["missed", "missed"]);
  assert.deepEqual(status({}), ["unrecorded", "unrecorded"]);
  const atMost = ordersForDate([], "2026-01-12", false, [
    { ...water, kind: "at_most", target: 2, label: "Coffee", unit: "cups" },
  ]).filter((o) => o.custom);
  assert.deepEqual(
    evaluateOrders({ ...base, custom: { w: 1 } }, atMost).map((o) => o.status),
    ["met"],
  );
});

test("a day's score counts unrecorded goals as not met", () => {
  assert.deepEqual(
    dayScore([
      { status: "met" },
      { status: "missed" },
      { status: "unrecorded" },
      { status: "met" },
    ]),
    { met: 2, total: 4, score: 0.5 },
  );
  assert.equal(dayScore([]).score, null);
});

test("colours run red to yellow to green", () => {
  assert.equal(scoreColor(0), "hsl(4 62% 46%)");
  assert.equal(scoreColor(1), "hsl(120 62% 36%)");
  assert.equal(scoreColor(0.5), "hsl(62 62% 41%)");
});

test("streaks count good days and let today stay open", () => {
  const today = "2026-01-10";
  const scores = [1, 0.8, 0.5, 0.9, 1, 0.75, null];
  const days = scores.map((score, i) => ({
    date: shiftDate("2026-01-04", i),
    score,
  }));
  // Jan 4..9 scored, Jan 10 (today) not yet.
  const stats = streakStats(days, today);
  assert.equal(stats.current, 3);
  assert.equal(stats.best, 3);
  assert.equal(stats.perfect, 2);
  assert.equal(stats.reported, 6);
  // A partly done today neither breaks the streak nor adds to it yet.
  const partial = streakStats(
    [...days.slice(0, -1), { date: today, score: 0.2 }],
    today,
  );
  assert.equal(partial.current, 3);
  const good = streakStats(
    [...days.slice(0, -1), { date: today, score: 0.8 }],
    today,
  );
  assert.equal(good.current, 4);
  const broken = streakStats(
    [...days.slice(0, -2), { date: shiftDate(today, -1), score: 0.2 }],
    today,
  );
  assert.equal(broken.current, 0);
});

test("goal history tracks each goal's days and hit rates", () => {
  const checkins: Checkin[] = [
    { ...base, local_date: "2026-01-05", custom: { w: 120 } },
    { ...base, local_date: "2026-01-06", custom: { w: 40 } },
  ];
  const rows = goalHistory("2026-01-05", "2026-01-07", checkins, [], [water]);
  const waterRow = rows.find((r) => r.key === "w")!;
  assert.equal(waterRow.days.get("2026-01-05"), "met");
  assert.equal(waterRow.days.get("2026-01-06"), "missed");
  // Today (Jan 7) is unrecorded so far and doesn't count against the rate.
  assert.equal(waterRow.overall, 0.5);
  const reading = rows.find((r) => r.key === "reading")!;
  assert.equal(reading.overall, 0);
});

test("well-being keeps daily scores and a trailing 7-day average", () => {
  const series = wellbeingSeries(
    [
      { local_date: "2026-01-05", wellbeing: 4 },
      { local_date: "2026-01-07", wellbeing: 8 },
      { local_date: "2026-01-20", wellbeing: 6 },
    ],
    "2026-01-05",
    "2026-01-13",
  );
  assert.equal(series.length, 9);
  assert.deepEqual(series[0], { date: "2026-01-05", value: 4, average: 4 });
  assert.equal(series[2].average, 6);
  assert.equal(series[6].average, 6); // Jan 11 still sees Jan 5 and 7
  assert.equal(series[7].average, 8); // Jan 12 has dropped Jan 5
  assert.equal(series[8].average, 8);
});

test("ratings count only when they have a target", () => {
  const productivity: Goal = {
    ...water,
    goal_key: "p",
    label: "Productivity",
    kind: "rating",
    target: 7,
    unit: "",
  };
  const sleep: Goal = {
    ...water,
    goal_key: "z",
    label: "Sleep",
    kind: "rating",
    target: null,
    unit: "",
  };
  assert.equal(goalLabel(productivity), "Productivity at least 7/10");
  assert.equal(goalLabel(sleep), "Sleep (1–10)");
  const orders = ordersForDate([], "2026-01-12", false, [
    productivity,
    sleep,
  ]).filter((o) => o.custom);
  assert.deepEqual(
    orders.map((o) => o.key),
    ["p"],
  );
  const status = (v: number) =>
    evaluateOrders({ ...base, custom: { p: v, z: 2 } }, orders).map(
      (o) => o.status,
    );
  assert.deepEqual(status(7), ["met"]);
  assert.deepEqual(status(6), ["missed"]);
});

test("yes/no goal streaks count back and let today stay open", () => {
  const checkins: Checkin[] = [
    { ...base, local_date: "2026-01-10", soda: true, sweets: false },
    { ...base, local_date: "2026-01-11", soda: false, sweets: false },
    {
      ...base,
      local_date: "2026-01-12",
      soda: false,
      sweets: false,
      custom: { s: true },
    },
  ];
  // Jan 13 (today) not answered yet: streaks run through yesterday.
  const streaks = checkStreaks(
    "2026-01-05",
    "2026-01-13",
    checkins,
    [],
    [stretch, water],
  );
  assert.equal(streaks.sweets, 3);
  assert.equal(streaks.soda, 2);
  assert.equal(streaks.s, 1);
  assert.equal(streaks.reading, 0);
  assert.equal(streaks.w, undefined);
  const broken = checkStreaks(
    "2026-01-05",
    "2026-01-12",
    [...checkins.slice(0, 2), { ...checkins[2], sweets: true }],
    [],
    [],
  );
  assert.equal(broken.sweets, 0);
});

test("long-term goal pace", async () => {
  const { longTermProgress } = await import("../src/lib/domain.ts");
  const goal = {
    target: 100,
    start_date: "2026-01-01",
    target_date: "2026-01-10",
  };
  const first = longTermProgress(goal, 0, "2026-01-01");
  assert.equal(first.expected, 10);
  assert.equal(first.daysLeft, 10);
  assert.equal(first.perDayNeeded, 10);
  const mid = longTermProgress(goal, 60, "2026-01-05");
  assert.equal(mid.expected, 50);
  assert.equal(mid.ahead, 10);
  assert.equal(mid.daysLeft, 6);
  assert.ok(Math.abs(mid.perDayNeeded! - 40 / 6) < 1e-9);
  assert.equal(mid.projected, 120);
  const before = longTermProgress(goal, 0, "2025-12-21");
  assert.equal(before.expected, 0);
  assert.equal(before.projected, null);
  const after = longTermProgress(goal, 120, "2026-02-01");
  assert.equal(after.daysLeft, 0);
  assert.equal(after.perDayNeeded, null);
  assert.equal(after.met, true);
  assert.equal(after.percent, 100);
});
