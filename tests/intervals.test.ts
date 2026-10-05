import assert from "node:assert/strict";
import test from "node:test";
import {
  activityToRun,
  isDuplicate,
  workoutToEvent,
} from "../src/lib/intervals-map.ts";

test("planned runs become Intervals.icu workouts keyed by workout id", () => {
  const event = workoutToEvent({
    id: "abc",
    local_date: "2026-01-07",
    title: "Tempo",
    prescription: "4 mi tempo @ 9:10/mi",
    run_target: {
      type: "tempo",
      distance_miles: 4,
      minutes: null,
      pace: "9:10",
      steps: "- Warmup 1mi",
    },
  });
  assert.deepEqual(event, {
    category: "WORKOUT",
    type: "Run",
    start_date_local: "2026-01-07T00:00:00",
    name: "Tempo",
    description: "4 mi tempo @ 9:10/mi\n\n- Warmup 1mi",
    external_id: "chq-abc",
  });
  const plain = workoutToEvent({
    id: "x",
    local_date: "2026-01-08",
    title: "Easy",
    prescription: "3 mi easy",
    run_target: {
      type: "easy",
      distance_miles: 3,
      minutes: null,
      pace: "11:00",
    },
  });
  assert.equal(
    plain.description,
    "3 mi easy\n\n- easy 3mi 12:00/mi-10:30/mi Pace",
  );
});

test("Garmin runs from Intervals.icu map onto campaign runs", () => {
  assert.deepEqual(
    activityToRun(
      {
        id: "i123",
        type: "Run",
        start_date_local: "2026-01-05T07:10:00",
        distance: 4023.4,
        moving_time: 1700,
        name: "Morning Run",
      },
      "2026-01-05",
    ),
    {
      local_date: "2026-01-05",
      distance_m: 4023.4,
      duration_seconds: 1700,
      kind: "easy",
      benchmark: null,
      notes: "Morning Run (from Garmin)",
      source: "intervals",
      external_id: "icu-i123",
    },
  );
  assert.equal(
    activityToRun(
      {
        id: 1,
        type: "Ride",
        start_date_local: "2026-01-05T07:00:00",
        distance: 1,
        moving_time: 1,
      },
      "2026-01-05",
    ),
    null,
  );
});

test("the same run arriving twice is recognised", () => {
  const existing = [{ local_date: "2026-01-05", distance_m: "4000" }];
  assert.equal(
    isDuplicate({ local_date: "2026-01-05", distance_m: 4080 }, existing),
    true,
  );
  assert.equal(
    isDuplicate({ local_date: "2026-01-05", distance_m: 5000 }, existing),
    false,
  );
  assert.equal(
    isDuplicate({ local_date: "2026-01-06", distance_m: 4000 }, existing),
    false,
  );
});

test("a short run is partial, a full one completed", async () => {
  const { gradeRun } = await import("../src/lib/intervals-map.ts");
  const planned = {
    type: "easy",
    distance_miles: 2.5,
    minutes: null,
    pace: "11:00",
  };
  // A sample short run: 3100 m in 1300 s.
  assert.deepEqual(
    gradeRun(planned, { distance_m: 3100, duration_seconds: 1300 }),
    {
      outcome: "partial",
      ratio: 3100 / 1609.344 / 2.5,
      note: "1.93 mi at 11:15/mi of 2.5 mi planned (77%), from Garmin.",
    },
  );
  assert.equal(
    gradeRun(planned, { distance_m: 3900, duration_seconds: 1600 }).outcome,
    "completed",
  );
  const timed = { type: "long", distance_miles: null, minutes: 45, pace: null };
  assert.equal(
    gradeRun(timed, { distance_m: 5000, duration_seconds: 30 * 60 }).outcome,
    "partial",
  );
  assert.equal(
    gradeRun(null, { distance_m: 5000, duration_seconds: 1800 }).outcome,
    "completed",
  );
});
