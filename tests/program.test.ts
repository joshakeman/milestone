import assert from "node:assert/strict";
import test from "node:test";
import {
  describeLift,
  mondayOf,
  parseProgram,
  resolveTargets,
} from "../src/lib/program.ts";

const options = { defaultStart: "2026-01-05", campaignEnd: "2026-10-04" };
const base = {
  format: "campaign-hq-program",
  version: 1,
  name: "Base block",
  start_date: "2026-01-12",
};

test("weeks and days map onto dated workouts", () => {
  const result = parseProgram(
    {
      ...base,
      workouts: [
        {
          week: 2,
          day: "wed",
          kind: "run",
          title: "Tempo",
          run: { type: "tempo", distance_miles: 4, pace: "9:45" },
        },
        {
          week: 1,
          day: "Monday",
          kind: "lift",
          title: "Upper A",
          exercises: [
            { name: "Bench press", sets: 3, reps: 5, weight_lb: 165 },
            { name: "Pull-up", sets: 3, reps: 8, weight_lb: 0, note: "RPE 8" },
          ],
        },
        { week: 1, day: "mon", kind: "recovery", title: "Mobility" },
      ],
    },
    options,
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const [first, second, third] = result.program.workouts;
  assert.equal(first.local_date, "2026-01-12");
  assert.equal(first.position, 0);
  assert.equal(
    first.prescription,
    "Bench press 3 × 5 @ 165 lb; Pull-up 3 × 8 @ bodyweight (RPE 8)",
  );
  assert.equal(second.local_date, "2026-01-12");
  assert.equal(second.position, 1);
  assert.equal(third.local_date, "2026-01-21");
  assert.equal(third.prescription, "4 mi tempo @ 9:45/mi");
});

test("a non-Monday start snaps back to that week's Monday", () => {
  assert.equal(mondayOf("2026-01-08"), "2026-01-05");
  assert.equal(mondayOf("2026-01-11"), "2026-01-05");
  const result = parseProgram(
    {
      ...base,
      start_date: "2026-01-08",
      workouts: [{ week: 1, day: "tue", kind: "recovery", title: "Walk" }],
    },
    options,
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.program.workouts[0].local_date, "2026-01-06");
  assert.equal(result.warnings.length, 1);
});

test("bad input reports every problem with its location", () => {
  const result = parseProgram(
    {
      ...base,
      workouts: [
        { week: 0, day: "someday", kind: "swim", title: "" },
        { week: 1, day: "mon", kind: "run", title: "Run" },
        {
          week: 1,
          day: "tue",
          kind: "lift",
          title: "Lift",
          exercises: [{ name: "Squat", sets: 3.5, reps: 5 }],
        },
      ],
    },
    options,
  );
  assert.equal(result.ok, false);
  if (result.ok) return;
  const all = result.errors.join("\n");
  assert.match(all, /Workout 1: "week"/);
  assert.match(all, /Workout 1: "day"/);
  assert.match(all, /Workout 1: "kind"/);
  assert.match(all, /Workout 2: a run workout needs/);
  assert.match(all, /Workout 3, exercise 1: "sets"/);
});

test("workouts past the campaign end are a warning, not an error", () => {
  const result = parseProgram(
    {
      ...base,
      workouts: [{ week: 40, day: "sun", kind: "recovery", title: "Rest" }],
    },
    options,
  );
  assert.equal(result.ok, true);
  if (result.ok) assert.match(result.warnings.join(), /after the campaign/);
});

test("invalid JSON text is rejected cleanly", () => {
  const result = parseProgram("{not json", options);
  assert.deepEqual(result, {
    ok: false,
    errors: ["The file isn't valid JSON."],
  });
});

test("percentage targets follow the current max, rounded to 5 lb", () => {
  const result = parseProgram(
    {
      ...base,
      workouts: [
        {
          week: 1,
          day: "mon",
          kind: "lift",
          title: "Squat day",
          exercises: [
            { name: "Squat", sets: 4, reps: 6, lift: "squat", percent: 70 },
          ],
        },
      ],
    },
    options,
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const [workout] = result.program.workouts;
  assert.equal(workout.prescription, "Squat 4 × 6 @ 70% of squat max");
  const resolved = resolveTargets(workout.targets, { squat: 250 });
  assert.equal(resolved[0].weight_lb, 175);
  assert.equal(describeLift(resolved), "Squat 4 × 6 @ 175 lb (70%)");
  assert.equal(
    resolveTargets(workout.targets, { squat: 262 })[0].weight_lb,
    185,
  );
});

test("a percentage needs a lift and can't be mixed with a weight", () => {
  const result = parseProgram(
    {
      ...base,
      workouts: [
        {
          week: 1,
          day: "mon",
          kind: "lift",
          title: "Bad",
          exercises: [
            { name: "Bench", sets: 3, reps: 5, percent: 70 },
            { name: "Row", sets: 3, reps: 5, lift: "row", percent: 70 },
            {
              name: "Bench",
              sets: 3,
              reps: 5,
              lift: "bench",
              percent: 70,
              weight_lb: 100,
            },
          ],
        },
      ],
    },
    options,
  );
  assert.equal(result.ok, false);
  if (result.ok) return;
  const all = result.errors.join("\n");
  assert.match(all, /exercise 1: "percent" needs a "lift"/);
  assert.match(all, /exercise 2: "lift" must be/);
  assert.match(all, /exercise 3: use "percent" or "weight_lb"/);
});
