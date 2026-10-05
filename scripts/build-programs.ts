// Generates the 2026 campaign lifting and running programs as import
// files in programs/. Run: node --experimental-strip-types scripts/build-programs.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { parseProgram } from "../src/lib/program.ts";

const START = "2026-01-05"; // Monday, campaign day one
const WEEKS = 39; // through Sunday October 4, 2026
const TEST_WEEKS = [13, 26, 39]; // running 5K time trials

type Exercise = {
  name: string;
  sets: number;
  reps: number;
  lift?: string;
  percent?: number;
  weight_lb?: number;
  of?: string;
  add_lb?: number;
  note?: string;
};
type Workout = {
  slot?: string;
  garmin_steps?: string;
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

// ---------- Lifting: 5/3/1 Boring But Big, rolling over Tue/Thu/Sat ----------
// Each 5/3/1 "week" is four sessions (press, deadlift, bench, squat) rolled
// across three lifting days. Two 3-wave cycles, then a 7th-week deload and
// training-max test; the training max rises after every cycle.

const LIFT_DAYS = ["tue", "thu", "sat"];
const ORDER = [
  { lift: "ohp", name: "Overhead press", slot: "press", inc: 5 },
  { lift: "deadlift", name: "Deadlift", slot: "deadlift", inc: 10 },
  { lift: "bench", name: "Bench press", slot: "bench", inc: 5 },
  { lift: "squat", name: "Squat", slot: "squat", inc: 10 },
];
const WAVES = [
  {
    label: "5s",
    sets: [
      [65, 5],
      [75, 5],
      [85, 5],
    ],
  },
  {
    label: "3s",
    sets: [
      [70, 3],
      [80, 3],
      [90, 3],
    ],
  },
  {
    label: "5/3/1",
    sets: [
      [75, 5],
      [85, 3],
      [95, 1],
    ],
  },
];
const SESSIONS_PER_BLOCK = 28; // 7 waves × 4 lifts
const BLOCKS = 4;

const TRAINING_MAXES = { squat: 165, bench: 120, deadlift: 205, ohp: 75 };
const ASSISTANCE: Record<string, Exercise[]> = {
  press: [
    { name: "Dumbbell row", sets: 4, reps: 12, note: "each arm" },
    { name: "Dumbbell lateral raise", sets: 3, reps: 15 },
    { name: "Dumbbell curl", sets: 3, reps: 12 },
  ],
  deadlift: [
    { name: "Inverted row", sets: 4, reps: 10, note: "bar in the rack" },
    { name: "Bulgarian split squat", sets: 3, reps: 10, note: "each leg" },
    { name: "Plank", sets: 3, reps: 1, note: "45 seconds" },
  ],
  bench: [
    { name: "Inverted row", sets: 4, reps: 10, note: "bar in the rack" },
    { name: "Dumbbell incline press", sets: 3, reps: 12 },
    { name: "Dumbbell triceps extension", sets: 3, reps: 12 },
  ],
  squat: [
    { name: "Dumbbell row", sets: 4, reps: 12, note: "each arm" },
    { name: "Dumbbell rear delt fly", sets: 3, reps: 15 },
    { name: "Dead bug", sets: 3, reps: 10, note: "each side" },
  ],
};

const bbbPercent = (cycle: number) => (cycle < 2 ? 50 : cycle < 4 ? 55 : 60);

function liftingSession(k: number): Workout {
  const week = Math.floor(k / 3) + 1;
  const day = LIFT_DAYS[k % 3];
  const main = ORDER[k % 4];
  const tm = (
    add: number,
    percent: number,
    sets: number,
    reps: number,
    note = "",
  ): Exercise =>
    ({
      name: main.name,
      lift: main.lift,
      of: "training_max",
      add_lb: add,
      percent,
      sets,
      reps,
      note,
    }) as Exercise;

  const block = Math.floor(k / SESSIONS_PER_BLOCK);
  if (block >= BLOCKS) {
    // Final sessions: test real maxes, then rest before the October 4 5K.
    if (k - BLOCKS * SESSIONS_PER_BLOCK >= 4)
      return {
        week,
        day,
        kind: "recovery",
        title: "Rest before the final 5K",
        notes:
          "Campaign lifting is done. Walk, stretch, and rest for tomorrow.",
      };
    const add = BLOCKS * 2 * main.inc;
    return {
      week,
      day,
      kind: "lift",
      title: `Final test: ${main.name.toLowerCase()}`,
      exercises: [tm(add, 70, 1, 3), tm(add, 80, 1, 2), tm(add, 90, 1, 1)],
      notes:
        "Then work up in small jumps to a heavy single with good form. Record it on the Strength page as a tested max.",
    };
  }
  const wave = Math.floor((k % SESSIONS_PER_BLOCK) / 4); // 0..6
  if (wave === 6) {
    const add = (block * 2 + 2) * main.inc;
    return {
      week,
      day,
      kind: "lift",
      title: `${main.name}: deload and training max test`,
      exercises: [
        tm(add, 70, 1, 5),
        tm(add, 80, 1, 5),
        tm(add, 90, 1, 1),
        tm(add, 100, 1, 3, "training max test: 3–5 solid reps"),
      ],
      notes:
        "No BBB this session. If the training-max set isn't 3 clean reps, lower that training max about 10% on the Programs page.",
    };
  }
  const cycle = block * 2 + (wave < 3 ? 0 : 1);
  const add = cycle * main.inc;
  const { label, sets } = WAVES[wave % 3];
  const bbb = bbbPercent(cycle);
  return {
    week,
    day,
    kind: "lift",
    slot: main.slot,
    title: `${main.name} ${label}`,
    exercises: [
      ...sets.map(([percent, reps], i) =>
        tm(
          add,
          percent,
          1,
          reps,
          i === 2 ? "AMRAP: as many good reps as possible" : "",
        ),
      ),
      tm(add, bbb, 5, 10, "Boring But Big"),
    ],
  } as Workout;
}

// ---------- Running: Mon easy, Wed quality, Sun long, optional Fri ----------

const round = (n: number) => Math.round(n * 2) / 2;

function easyPace(week: number) {
  return week <= 12 ? "11:00" : week <= 26 ? "10:40" : "10:20";
}

// Intervals.icu workout text, pushed to Garmin by scripts/push-intervals.ts.
// The app ignores this field.
const sec = (pace: string) => {
  const [m, s2] = pace.split(":").map(Number);
  return m * 60 + s2;
};
const clock = (total: number) =>
  `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
const paceRange = (pace: string, slower: number, faster: number) =>
  `${clock(sec(pace) + slower)}/mi-${clock(sec(pace) - faster)}/mi Pace`;
const easyTarget = (pace: string) => paceRange(pace, 60, 30);
const block = (...lines: string[]) => lines.join("\n");

type Rep = { count: number; work: string; pace: string; recover: string };

function runningWeek(week: number): Workout[] {
  const deload = week % 4 === 0 || TEST_WEEKS.includes(week);
  const factor = deload ? 0.75 : 1;
  const easy = round(Math.min(4.5, 2.5 + (week - 1) * 0.06) * factor);
  const long = round(Math.min(8, 3.5 + (week - 1) * 0.15) * factor);
  const optional = round(Math.min(3.5, 2 + (week - 1) * 0.05));
  const pace = easyPace(week);
  const easySteps = (miles: number) => `- Easy ${miles}mi ${easyTarget(pace)}`;
  const withStrides = (miles: number, count: number) =>
    block(
      easySteps(miles),
      "",
      `${count}x`,
      `- Stride 20s ${paceRange("7:30", 30, 30)}`,
      `- Walk back 60s`,
    );
  const reps = (r: Rep, total: number) =>
    block(
      `- Warmup 1mi ${easyTarget(pace)}`,
      "",
      `${r.count}x`,
      `- Rep ${r.work} ${paceRange(r.pace, 5, 5)}`,
      `- Recover ${r.recover} ${easyTarget(pace)}`,
      "",
      `- Cooldown ${Math.max(0.5, round(total - 1 - 0.5 * r.count))}mi ${easyTarget(pace)}`,
    );
  const workouts: Workout[] = [];

  // Wednesday: the week's quality run (the baseline 5K in week 1).
  if (week === 1) {
    workouts.push({
      week,
      day: "wed",
      kind: "run",
      title: "Baseline 5K",
      run: { type: "race", distance_miles: 3.1 },
      notes:
        "Steady, honest effort to see where you start. Log it on Running as a measured 5K.",
      garmin_steps: block(
        `- Warmup 10m ${easyTarget(pace)}`,
        "- 5K effort 5km 10:30/mi-8:00/mi Pace",
        `- Cooldown 5m ${easyTarget(pace)}`,
      ),
    });
  } else if (TEST_WEEKS.includes(week)) {
    workouts.push({
      week,
      day: "wed",
      kind: "run",
      title: "Easy run with strides",
      run: { type: "easy", distance_miles: easy, pace },
      notes:
        "Finish with 4 × 20-second relaxed strides. Sunday is a 5K time trial.",
      garmin_steps: withStrides(easy, 4),
    });
  } else if (week <= 12) {
    const count = week < 7 ? 4 : 6;
    workouts.push({
      week,
      day: "wed",
      kind: "run",
      title: "Easy run with strides",
      run: { type: "easy", distance_miles: easy, pace },
      notes: `Finish with ${count} × 20-second strides, walking back between.`,
      garmin_steps: withStrides(easy, count),
    });
  } else if (week <= 26) {
    const count = deload ? 2 : Math.min(4, 2 + Math.floor((week - 13) / 4));
    const tempo = week <= 19 ? "9:10" : "8:50";
    const total = round(easy + 1);
    workouts.push({
      week,
      day: "wed",
      kind: "run",
      title: "Tempo intervals",
      run: { type: "tempo", distance_miles: total, pace: tempo },
      notes: `1 mile easy, then ${count} × 8 minutes at ${tempo}/mi with 2 minutes easy jog between, then easy to finish. Comfortably hard, not racing.`,
      garmin_steps: block(
        `- Warmup 1mi ${easyTarget(pace)}`,
        "",
        `${count}x`,
        `- Tempo 8m ${paceRange(tempo, 10, 10)}`,
        `- Recover 2m ${easyTarget(pace)}`,
        "",
        `- Cooldown ${Math.max(0.5, round(total - 1 - count))}mi ${easyTarget(pace)}`,
      ),
    });
  } else {
    const plans: Array<Rep & { text: string }> = [
      {
        count: 5,
        work: "800mtr",
        pace: "7:55",
        recover: "400mtr",
        text: "5 × 800 m at 7:55/mi pace, 400 m jog between",
      },
      {
        count: 6,
        work: "800mtr",
        pace: "7:55",
        recover: "400mtr",
        text: "6 × 800 m at 7:55/mi pace, 400 m jog between",
      },
      {
        count: 4,
        work: "1km",
        pace: "8:00",
        recover: "2m",
        text: "4 × 1 km at 8:00/mi pace, 2 minutes jog between",
      },
      {
        count: 5,
        work: "1km",
        pace: "8:00",
        recover: "2m",
        text: "5 × 1 km at 8:00/mi pace, 2 minutes jog between",
      },
      {
        count: 3,
        work: "1mi",
        pace: "8:05",
        recover: "3m",
        text: "3 × 1 mile at 8:05/mi, 3 minutes jog between",
      },
    ];
    const plan = deload
      ? {
          count: 4,
          work: "400mtr",
          pace: "7:45",
          recover: "2m",
          text: "4 × 400 m at 7:45/mi pace, full recovery",
        }
      : plans[(week - 27) % plans.length];
    const total = round(easy + 1.5);
    workouts.push({
      week,
      day: "wed",
      kind: "run",
      title: "5K-pace intervals",
      run: { type: "interval", distance_miles: total, pace: "8:00" },
      notes: `1 mile easy warm-up, then ${plan.text}, then easy to finish. 8:03/mi is sub-25 pace.`,
      garmin_steps: reps(plan, total),
    });
  }

  // Monday: easy.
  workouts.push({
    week,
    day: "mon",
    kind: "run",
    title: "Easy run",
    run: { type: "easy", distance_miles: easy, pace },
    notes:
      week === 1
        ? "Conversational pace. Walk breaks are fine."
        : "Conversational pace.",
    garmin_steps: easySteps(easy),
  });

  // Sunday: long run, or a 5K time trial in test weeks (October 4 is the goal race).
  if (TEST_WEEKS.includes(week)) {
    const final = week === 39;
    workouts.push({
      week,
      day: "sun",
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
      garmin_steps: block(
        `- Warmup 1mi ${easyTarget(pace)}`,
        final
          ? `- 5K 5km ${paceRange("8:00", 5, 10)}`
          : `- 5K time trial 5km ${paceRange("8:30", 60, 40)}`,
        `- Cooldown 0.5mi ${easyTarget(pace)}`,
      ),
    });
  } else {
    workouts.push({
      week,
      day: "sun",
      kind: "run",
      title: deload ? "Long run (lighter week)" : "Long run",
      run: { type: "long", distance_miles: long, pace },
      notes: "Slow and relaxed. Time on feet matters more than pace.",
      garmin_steps: `- Long run ${long}mi ${easyTarget(pace)}`,
    });
  }

  // Friday: optional easy miles toward the 500.
  if (week !== 39)
    workouts.push({
      week,
      day: "fri",
      kind: "run",
      title: "Optional easy run",
      run: { type: "easy", distance_miles: optional, pace },
      notes:
        "Optional fourth run. Skip it if legs are heavy; take it when you feel good.",
      garmin_steps: easySteps(optional),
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
const lifting = {
  ...build(
    "5/3/1 Boring But Big",
    "Wendler's 5/3/1 with Boring But Big 5×10, rolling press, deadlift, bench, squat across Tue/Thu/Sat. Two 3-week cycles (5s, 3s, 5/3/1, with an AMRAP last set), then a 7th-week deload and training-max test. Training maxes rise 5 lb (press, bench) or 10 lb (squat, deadlift) each cycle. BBB climbs from 50% to 60% of training max. Assistance is volume work you can edit on the Programs page. Final max tests in the last week.",
    Array.from({ length: WEEKS * 3 }, (_, k) => liftingSession(k)),
  ),
  training_maxes: TRAINING_MAXES,
  assistance: ASSISTANCE,
};
const running = build(
  "Campaign running: sub-25 5K and 500 miles",
  "Mon easy, Wed quality, Sun long, optional Fri easy. Weeks 1–12 build an aerobic base with strides; 13–26 add tempo work; 27–39 sharpen with 5K-pace intervals. Every fourth week is lighter. Baseline 5K on Wednesday of week 1, time trials in weeks 13 and 26, and the goal attempt on Sunday October 4, 2026.",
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
    .filter((w) => optional || w.day !== "fri")
    .reduce((sum, w) => sum + (w.run?.distance_miles ?? 0), 0);
console.log(
  `Running: ${miles(false).toFixed(1)} mi required, ${miles(true).toFixed(1)} mi with optional Fridays`,
);
for (const w of [1, 4, 12, 20, 30, 39])
  console.log(
    `  week ${w}:`,
    running.workouts
      .filter((x) => x.week === w)
      .map((x) => `${x.day} ${x.run?.distance_miles}`)
      .join(", "),
  );
