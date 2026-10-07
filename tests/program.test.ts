import assert from "node:assert/strict";
import test from "node:test";
import {
  describeLift,
  formatAssistanceText,
  livePrescription,
  parseAssistanceText,
  targetRows,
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

test("training max targets add the cycle increase, and slots pull in assistance", () => {
  const result = parseProgram(
    {
      ...base,
      training_maxes: { squat: 225 },
      assistance: {
        squat: [{ name: "Leg press", sets: 4, reps: 12 }],
      },
      workouts: [
        {
          week: 1,
          day: "sat",
          kind: "lift",
          title: "Squat",
          slot: "squat",
          exercises: [
            {
              name: "Squat",
              sets: 1,
              reps: 5,
              lift: "squat",
              percent: 85,
              of: "training_max",
              add_lb: 10,
              note: "AMRAP",
            },
          ],
        },
      ],
    },
    options,
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const { program } = result;
  assert.deepEqual(program.training_maxes, { squat: 225 });
  const [workout] = program.workouts;
  assert.equal(workout.slot, "squat");
  assert.equal(
    workout.prescription,
    "Squat 1 × 5 @ 85% of squat training max + 10 lb (AMRAP)",
  );
  const ctx = {
    maxes: { squat: 250 },
    trainingMaxes: program.training_maxes,
    assistance: program.assistance,
  };
  // (225 + 10) × 85% = 199.75 → 200
  assert.equal(
    livePrescription(workout, ctx),
    "Squat 1 × 5 @ 200 lb (85%) (AMRAP); Leg press 4 × 12",
  );
  // Without a program training max, 90% of the recorded max is used.
  assert.equal(
    resolveTargets(workout.targets, { maxes: { squat: 250 } })[0].weight_lb,
    200,
  );
});

test("assistance text round-trips and reports bad lines", () => {
  const { targets, errors } = parseAssistanceText(
    "Dumbbell row 4 x 12 @ 40 lb (each arm)\n\nLateral raise 3×15\nnonsense",
  );
  assert.deepEqual(errors, ['Line 3 should look like "Dumbbell row 4 x 12".']);
  assert.equal(targets.length, 2);
  assert.equal(
    formatAssistanceText(targets),
    "Dumbbell row 4 x 12 @ 40 lb (each arm)\nLateral raise 3 x 15",
  );
});

test("run steps for the watch are kept with the run target", () => {
  const result = parseProgram(
    {
      ...base,
      workouts: [
        {
          week: 1,
          day: "wed",
          kind: "run",
          title: "Strides",
          run: { type: "easy", distance_miles: 3 },
          steps: "- Easy 3mi 12:00/mi-10:30/mi Pace",
        },
        {
          week: 1,
          day: "fri",
          kind: "run",
          title: "Old field name",
          run: { type: "easy", minutes: 20 },
          garmin_steps: "- Easy 20m",
        },
      ],
    },
    options,
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(
    result.program.workouts[0].run_target?.steps,
    "- Easy 3mi 12:00/mi-10:30/mi Pace",
  );
  assert.equal(result.program.workouts[1].run_target?.steps, "- Easy 20m");
});

test("5/3/1 sets collapse into one readable row", () => {
  const rows = targetRows([
    { exercise: "Squat", sets: 1, reps: 5, weight_lb: 145, note: "" },
    { exercise: "Squat", sets: 1, reps: 5, weight_lb: 170, note: "" },
    {
      exercise: "Squat",
      sets: 1,
      reps: 5,
      weight_lb: 190,
      note: "AMRAP: as many good reps as possible",
    },
    {
      exercise: "Squat",
      sets: 5,
      reps: 10,
      weight_lb: 115,
      note: "Boring But Big",
    },
    {
      exercise: "Plank",
      sets: 3,
      reps: 1,
      weight_lb: null,
      note: "45 seconds",
    },
    { exercise: "Chin-up", sets: 3, reps: 6, weight_lb: 0, note: "" },
  ]);
  assert.deepEqual(rows, [
    { exercise: "Squat", detail: "145×5, 170×5, 190×5+ lb", note: "" },
    { exercise: "Squat", detail: "5 × 10 @ 115 lb", note: "Boring But Big" },
    { exercise: "Plank", detail: "3 × 1", note: "45 seconds" },
    { exercise: "Chin-up", detail: "3 × 6 · bodyweight", note: "" },
  ]);
});

test("relative paces resolve from the current 5K", async () => {
  const { resolvePaceTokens, fiveKPacePerMile, parseClock } =
    await import("../src/lib/program.ts");
  const perMile = fiveKPacePerMile(parseClock("30:00")!); // 579 s/mi = 9:39
  assert.equal(Math.round(perMile), 579);
  assert.equal(
    resolvePaceTokens("30 min easy @ {pace:+105}/mi", perMile),
    "30 min easy @ 11:24/mi",
  );
  assert.equal(
    resolvePaceTokens("- Run 3m {range:+90..+150}", perMile),
    "- Run 3m 12:09/mi-11:09/mi Pace",
  );
  assert.equal(resolvePaceTokens("{pace:+60}", null), "{pace:+60}");
  assert.equal(parseClock("bad"), null);
});
