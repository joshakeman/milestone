// Generates the 2026 campaign lifting and running programs as import
// files in programs/. Run: node --experimental-strip-types scripts/build-programs.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { parseProgram } from "../src/lib/program.ts";

const START = "2026-01-05"; // Monday, campaign day one
const WEEKS = 39; // through Sunday October 4, 2026
const TEST_WEEKS = [13, 26, 39];

type Exercise = {
  name: string;
  sets: number;
  reps: number;
  lift?: string;
  percent?: number;
  weight_lb?: number;
  note?: string;
};
type Workout = {
  week: number;
  day: string;
  kind: "lift" | "run" | "recovery";
  title: string;
  exercises?: Exercise[];
  run?: {
    type: string;
    distance_miles?: number;
    minutes?: number;
    pace?: string;
  };
  notes?: string;
};

// ---------- Lifting: 3 x 13-week blocks (three 4-week waves + test week) ----------

function wave(week: number) {
  const inBlock = (week - 1) % 13; // 0..12
  return {
    cycle: Math.floor(inBlock / 4),
    step: inBlock % 4,
    block: Math.floor((week - 1) / 13),
  };
}

const MAIN = [
  { sets: 4, reps: 6, percent: 70 },
  { sets: 4, reps: 5, percent: 75 },
  { sets: 4, reps: 3, percent: 82.5 },
  { sets: 3, reps: 5, percent: 60 }, // deload
];

function main(
  name: string,
  lift: string,
  week: number,
  sets?: number,
): Exercise {
  const { cycle, step } = wave(week);
  const base = MAIN[step];
  return {
    name,
    lift,
    sets: sets ?? base.sets,
    reps: base.reps,
    percent: step === 3 ? base.percent : base.percent + 2.5 * cycle,
    note:
      step === 3
        ? "deload, crisp and easy"
        : step === 2
          ? "last set 1–2 reps in reserve"
          : "",
  };
}

function volume(
  name: string,
  lift: string,
  week: number,
  sets: number,
  percent: number,
): Exercise {
  const { cycle, step } = wave(week);
  return step === 3
    ? { name, lift, sets: 2, reps: 8, percent: percent - 10, note: "deload" }
    : { name, lift, sets, reps: 8, percent: percent + 2.5 * cycle };
}

function liftingWeek(week: number): Workout[] {
  if (TEST_WEEKS.includes(week)) {
    const note =
      "Warm up, then work up in small jumps to a heavy single you could repeat once more. Record it on the Strength page as a tested max so the next block uses it.";
    const final = week === 39;
    return [
      {
        week,
        day: "mon",
        kind: "lift",
        title: final
          ? "Final test: squat and bench"
          : "Test day: squat and bench",
        exercises: [
          {
            name: "Squat",
            lift: "squat",
            sets: 1,
            reps: 3,
            percent: 85,
            note: "then work up to a heavy single",
          },
          {
            name: "Bench press",
            lift: "bench",
            sets: 1,
            reps: 3,
            percent: 85,
            note: "then work up to a heavy single",
          },
        ],
        notes: note,
      },
      {
        week,
        day: "wed",
        kind: "lift",
        title: final
          ? "Final test: deadlift and press"
          : "Test day: deadlift and press",
        exercises: [
          {
            name: "Deadlift",
            lift: "deadlift",
            sets: 1,
            reps: 3,
            percent: 85,
            note: "then work up to a heavy single",
          },
          {
            name: "Overhead press",
            lift: "ohp",
            sets: 1,
            reps: 3,
            percent: 85,
            note: "then work up to a heavy single",
          },
        ],
        notes: note,
      },
      final
        ? {
            week,
            day: "fri",
            kind: "recovery",
            title: "Mobility and a walk",
            notes:
              "Campaign lifting is done. Easy movement only before the final 5K.",
          }
        : {
            week,
            day: "fri",
            kind: "lift",
            title: "Light full body",
            exercises: [
              { name: "Squat", lift: "squat", sets: 2, reps: 5, percent: 60 },
              {
                name: "Bench press",
                lift: "bench",
                sets: 2,
                reps: 5,
                percent: 60,
              },
              { name: "Chin-up", sets: 2, reps: 6, weight_lb: 0 },
            ],
            notes:
              "Easy session. Next week starts a new block from your new maxes.",
          },
    ];
  }
  const { step } = wave(week);
  const deload = step === 3;
  return [
    {
      week,
      day: "mon",
      kind: "lift",
      title: deload ? "Squat and bench (deload)" : "Squat and bench",
      exercises: [
        main("Squat", "squat", week),
        main("Bench press", "bench", week),
        {
          name: "One-arm dumbbell row",
          sets: deload ? 2 : 3,
          reps: 10,
          note: "each arm",
        },
        { name: "Plank", sets: 3, reps: 1, note: "30–45 seconds" },
      ],
    },
    {
      week,
      day: "wed",
      kind: "lift",
      title: deload ? "Deadlift and press (deload)" : "Deadlift and press",
      exercises: [
        main("Deadlift", "deadlift", week, deload ? 2 : 3),
        main("Overhead press", "ohp", week),
        {
          name: "Chin-up",
          sets: 3,
          reps: 6,
          weight_lb: 0,
          note: "add reps before weight",
        },
        {
          name: "Bulgarian split squat",
          sets: deload ? 2 : 3,
          reps: 8,
          note: "each leg, dumbbells",
        },
      ],
    },
    {
      week,
      day: "fri",
      kind: "lift",
      title: deload ? "Volume day (deload)" : "Volume day",
      exercises: [
        volume("Squat", "squat", week, 3, 62.5),
        volume("Bench press", "bench", week, 4, 65),
        volume("Overhead press", "ohp", week, 3, 65),
        volume("Romanian deadlift", "deadlift", week, 3, 50),
      ],
    },
  ];
}

// ---------- Running: 3 required runs + optional Sunday, 5K focus ----------

const round = (n: number) => Math.round(n * 2) / 2;

function easyPace(week: number) {
  return week <= 12 ? "11:00" : week <= 26 ? "10:40" : "10:20";
}

function runningWeek(week: number): Workout[] {
  const deload = week % 4 === 0 || TEST_WEEKS.includes(week);
  const factor = deload ? 0.75 : 1;
  const easy = round(Math.min(4.5, 2.5 + (week - 1) * 0.06) * factor);
  const long = round(Math.min(8, 3.5 + (week - 1) * 0.15) * factor);
  const sunday = round(Math.min(3.5, 2 + (week - 1) * 0.05));
  const pace = easyPace(week);
  const workouts: Workout[] = [];

  // Tuesday: the week's quality run.
  if (week === 1) {
    workouts.push({
      week,
      day: "tue",
      kind: "run",
      title: "Easy run",
      run: { type: "easy", distance_miles: easy, pace },
      notes: "Conversational pace. Walk breaks are fine.",
    });
  } else if (TEST_WEEKS.includes(week)) {
    workouts.push({
      week,
      day: "tue",
      kind: "run",
      title: "Easy run with strides",
      run: { type: "easy", distance_miles: easy, pace },
      notes:
        "Finish with 4 × 20-second relaxed strides. Saturday is a 5K time trial.",
    });
  } else if (week <= 12) {
    workouts.push({
      week,
      day: "tue",
      kind: "run",
      title: "Easy run with strides",
      run: { type: "easy", distance_miles: easy, pace },
      notes: `Finish with ${week < 7 ? 4 : 6} × 20-second strides, walking back between.`,
    });
  } else if (week <= 26) {
    const reps = deload ? 2 : Math.min(4, 2 + Math.floor((week - 13) / 4));
    const tempo = week <= 19 ? "9:10" : "8:50";
    workouts.push({
      week,
      day: "tue",
      kind: "run",
      title: "Tempo intervals",
      run: { type: "tempo", distance_miles: round(easy + 1), pace: tempo },
      notes: `1 mile easy, then ${reps} × 8 minutes at ${tempo}/mi with 2 minutes easy jog between, then easy to finish. Comfortably hard, not racing.`,
    });
  } else {
    const plans = [
      "5 × 800 m at 7:55/mi pace, 400 m jog between",
      "6 × 800 m at 7:55/mi pace, 400 m jog between",
      "4 × 1 km at 8:00/mi pace, 2 minutes jog between",
      "5 × 1 km at 8:00/mi pace, 2 minutes jog between",
      "3 × 1 mile at 8:05/mi, 3 minutes jog between",
    ];
    const plan = deload
      ? "4 × 400 m at 7:45/mi pace, full recovery"
      : plans[(week - 27) % plans.length];
    workouts.push({
      week,
      day: "tue",
      kind: "run",
      title: "5K-pace intervals",
      run: {
        type: "interval",
        distance_miles: round(easy + 1.5),
        pace: "8:00",
      },
      notes: `1 mile easy warm-up, then ${plan}, then easy to finish. 8:03/mi is sub-25 pace.`,
    });
  }

  // Thursday: easy, or the baseline 5K in week 1.
  workouts.push(
    week === 1
      ? {
          week,
          day: "thu",
          kind: "run",
          title: "Baseline 5K",
          run: { type: "race", distance_miles: 3.1 },
          notes:
            "Steady, honest effort to see where you start. Log it on Running as a measured 5K.",
        }
      : {
          week,
          day: "thu",
          kind: "run",
          title: "Easy run",
          run: { type: "easy", distance_miles: easy, pace },
          notes: "Conversational pace.",
        },
  );

  // Saturday: long run, or a 5K time trial in test weeks.
  if (TEST_WEEKS.includes(week)) {
    const final = week === 39;
    workouts.push({
      week,
      day: "sat",
      kind: "run",
      title: final ? "Final 5K: sub-25 attempt" : "5K time trial",
      run: {
        type: "race",
        distance_miles: 3.1,
        pace: final ? "8:00" : undefined,
      },
      notes: final
        ? "Goal: under 25:00. Even splits around 8:00/mi, push the last kilometre. Log it as a measured 5K."
        : "Warm up a mile, then run 5K hard and even. Log it on Running as a measured 5K.",
    });
  } else {
    workouts.push({
      week,
      day: "sat",
      kind: "run",
      title: deload ? "Long run (lighter week)" : "Long run",
      run: { type: "long", distance_miles: long, pace },
      notes: "Slow and relaxed. Time on feet matters more than pace.",
    });
  }

  // Sunday: optional easy miles toward the 500.
  if (week !== 39)
    workouts.push({
      week,
      day: "sun",
      kind: "run",
      title: "Optional easy run",
      run: { type: "easy", distance_miles: sunday, pace },
      notes:
        "Optional fourth run. Skip it if legs are heavy; take it when you feel good.",
    });
  return workouts;
}

// ---------- Write and check ----------

function build(name: string, description: string, workouts: Workout[]) {
  return {
    format: "campaign-hq-program",
    version: 1,
    name,
    description,
    start_date: START,
    workouts,
  };
}

const weeks = Array.from({ length: WEEKS }, (_, i) => i + 1);
const lifting = build(
  "Campaign strength: 39 weeks",
  "Three full-body days a week (Mon, Wed, Fri) in three 13-week blocks. Each block is three 4-week waves (6s, 5s, 3s, deload) that climb 2.5% per wave, then a test week. Weights are percentages of your current maxes; record new maxes in test weeks (13, 26, 39) and the next block follows them. Home gym: rack, barbell, dumbbells, chin-up bar.",
  weeks.flatMap(liftingWeek),
);
const running = build(
  "Campaign running: sub-25 5K and 500 miles",
  "Tue quality, Thu easy, Sat long, optional Sun easy. Weeks 1–12 build an aerobic base with strides; 13–26 add tempo work; 27–39 sharpen with 5K-pace intervals. Every fourth week is lighter. 5K time trials in weeks 1, 13, 26 and the goal attempt on Saturday October 3, 2026.",
  weeks.flatMap(runningWeek),
);

mkdirSync("programs", { recursive: true });
for (const [file, program] of [
  ["programs/campaign-lifting.json", lifting],
  ["programs/campaign-running.json", running],
] as const) {
  const result = parseProgram(program, {
    defaultStart: START,
    campaignEnd: "2026-10-04",
  });
  if (!result.ok) throw new Error(`${file}: ${result.errors.join("; ")}`);
  writeFileSync(file, JSON.stringify(program, null, 2) + "\n");
  const ws = result.program.workouts;
  console.log(
    `${file}: ${ws.length} workouts, ${ws[0].local_date} to ${ws.at(-1)!.local_date}`,
    result.warnings,
  );
}
const miles = (optional: boolean) =>
  running.workouts
    .filter((w) => optional || w.day !== "sun")
    .reduce((sum, w) => sum + (w.run?.distance_miles ?? 0), 0);
console.log(
  `Running: ${miles(false).toFixed(1)} mi required, ${miles(true).toFixed(1)} mi with optional Sundays`,
);
for (const w of [1, 4, 12, 20, 30, 38])
  console.log(
    `  week ${w}:`,
    running.workouts
      .filter((x) => x.week === w)
      .map((x) => `${x.day} ${x.run?.distance_miles}`)
      .join(", "),
  );
