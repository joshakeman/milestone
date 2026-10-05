import assert from "node:assert/strict";
import test from "node:test";
import {
  daysBetween,
  DEFAULT_ORDERS,
  evaluateOrders,
  ordersForDate,
  pace,
  shiftDate,
  weightProjection,
  weightSituation,
  type Checkin,
} from "../src/lib/domain.ts";

test("campaign date math stays calendar based", () => {
  assert.equal(daysBetween("2026-01-05", "2026-10-04"), 272);
  assert.equal(daysBetween("2026-02-01", "2026-02-02"), 1);
  assert.equal(shiftDate("2026-02-01", -1), "2026-01-31");
});

test("unrecorded behavior does not count as success or failure", () => {
  const c: Checkin = {
    local_date: "2026-01-05",
    weight_lb: 200,
    calories: null,
    protein_g: null,
    fiber_g: null,
    sweets: null,
    soda: false,
    reading: false,
    training_status: null,
    notes: "",
  };
  const byKey = Object.fromEntries(
    evaluateOrders(c, DEFAULT_ORDERS).map((o) => [o.key, o.status]),
  );
  assert.equal(byKey.weight, "met");
  assert.equal(byKey.sweets, "unrecorded");
  assert.equal(byKey.soda, "met");
  assert.equal(byKey.reading, "missed");
  assert.equal(byKey.training, "unrecorded");
});

test("an order threshold revision preserves earlier dates", () => {
  const versions = [
    {
      order_key: "calories",
      effective_from: "2026-02-01",
      threshold: 2100,
      active: true,
    },
  ];
  const before = ordersForDate(versions, "2026-01-31").find(
    (o) => o.key === "calories",
  );
  const after = ordersForDate(versions, "2026-02-01").find(
    (o) => o.key === "calories",
  );
  assert.equal(before?.threshold, 2000);
  assert.equal(after?.threshold, 2100);
});

test("weight course waits for sufficient current observations", () => {
  const sparse = weightSituation(
    [{ local_date: "2026-01-05", weight_lb: 200 }],
    "2026-01-05",
  );
  assert.equal(sparse.status, "Establishing trend");
  const stale = weightSituation(
    [{ local_date: "2026-01-05", weight_lb: 200 }],
    "2026-01-12",
  );
  assert.equal(stale.status, "Update weigh-in");
  const onCourse = weightSituation(
    ["05", "06", "07"].map((day) => ({
      local_date: `2026-01-${day}`,
      weight_lb: 200,
    })),
    "2026-01-07",
  );
  assert.equal(onCourse.status, "Near planned course");
});

test("pace is derived from distance and time", () => {
  assert.equal(pace(1800, 3 * 1609.344), "10:00/mi");
});

test("pace never shows sixty seconds", () => {
  assert.equal(pace(599.7, 1609.344), "10:00/mi");
});

test("weight projection waits for enough spread, then extends the trend", () => {
  const today = "2026-02-01";
  const few = [0, 1, 2].map((d) => ({
    local_date: shiftDate(today, -d),
    weight_lb: 220,
  }));
  assert.equal(weightProjection(few, today).ready, false);
  // One pound per week down, weighed every other day for four weeks.
  const rows = Array.from({ length: 14 }, (_, i) => ({
    local_date: shiftDate(today, -2 * i),
    weight_lb: 220 + (2 * i) / 7,
  }));
  const p = weightProjection(rows, today, "2026-10-04", 180);
  assert.equal(p.ready, true);
  if (!p.ready) return;
  assert.ok(Math.abs(p.perWeek + 1) < 1e-9);
  assert.ok(Math.abs(p.trendNow - 220) < 1e-9);
  assert.ok(Math.abs(p.atTarget - (220 - 245 / 7)) < 1e-9);
  assert.equal(p.goalDate, shiftDate(today, 280));
});

test("Strava runs map onto campaign runs; other sports are skipped", async () => {
  const { activityToRun } = await import("../src/lib/strava-map.ts");
  const base = {
    id: 42,
    name: "Morning Run ",
    sport_type: "Run",
    start_date_local: "2026-01-07T06:30:00Z",
    distance: 5012.4,
    moving_time: 1710,
    elapsed_time: 1800,
  };
  assert.deepEqual(activityToRun({ ...base, workout_type: 1 }, "2026-01-05"), {
    local_date: "2026-01-07",
    distance_m: 5012.4,
    duration_seconds: 1710,
    kind: "race",
    benchmark: "5k",
    notes: "Morning Run (from Strava)",
    source: "strava",
    external_id: "42",
  });
  assert.equal(activityToRun({ ...base }, "2026-01-05")?.benchmark, null);
  assert.equal(
    activityToRun({ ...base, sport_type: "Ride" }, "2026-01-05"),
    null,
  );
  assert.equal(activityToRun(base, "2026-01-08"), null);
});
