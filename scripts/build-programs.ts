// Generates the 2026 campaign lifting and running programs as import
// files in programs/. Run: node --experimental-strip-types scripts/build-programs.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { parseProgram } from "../src/lib/program.ts";

const START = "2026-01-05"; // Monday, campaign day one
const WEEKS = 39; // through Sunday October 4, 2026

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
  steps?: string;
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

// Paces are relative to the runner's current 5K pace per mile, written as
// {pace:+120} or {range:+90..+150}; the app fills them in from the latest
// measured 5K, so the plan speeds up as the 5K improves. Steps are
// Intervals.icu workout text and have no warm-up or cool-down by request.
const EASY = "{range:+90..+150}";
const LONG = "{range:+100..+165}";
const TEMPO = "{range:+20..+45}";
const FIVE_K = "{range:-10..+10}";
const TIME_TRIALS = [6, 13, 20, 26, 33];
const FINAL_WEEK = 39;
const deloadWeek = (w: number) => w % 4 === 0 && !TIME_TRIALS.includes(w);
const scale = (minutes: number, w: number) =>
  Math.round(minutes * (deloadWeek(w) ? 0.75 : 1));

function run(
  week: number,
  day: string,
  title: string,
  minutes: number,
  type: string,
  pace: string,
  steps: string,
  notes: string,
): Workout {
  return {
    week,
    day,
    kind: "run",
    title,
    run: { type, minutes, pace },
    steps,
    notes,
  };
}

// Weeks 1–6 alternate running and walking; the run segment grows each week.
function runWalk(week: number, total: number, rate: string) {
  const segment = [2, 3, 4, 3, 5, 4][week - 1];
  const reps = Math.max(1, Math.round(total / (segment + 1)));
  return {
    minutes: reps * (segment + 1),
    label: `run ${segment} / walk 1`,
    steps: `${reps}x\n- Run ${segment}m ${rate}\n- Walk 1m`,
  };
}

function timeTrial(week: number): Workout {
  const final = week === FINAL_WEEK;
  return {
    week,
    day: "sun",
    kind: "run",
    title: final ? "Final 5K" : "5K time trial",
    run: { type: "race", distance_miles: 3.1 },
    steps: "- 5K 5km",
    notes: final
      ? "The campaign 5K. Run it hard and even; sub-25 is the stretch goal. It saves as a measured 5K automatically."
      : "Run 5K as fast as you can hold evenly; walk if you must. Jog a few minutes first. It saves as a measured 5K and resets every pace in the plan.",
  };
}

function runningWeek(week: number): Workout[] {
  const out: Workout[] = [];
  const phase =
    week <= 6
      ? "runwalk"
      : week <= 12
        ? "base"
        : week <= 26
          ? "tempo"
          : "sharpen";
  const tt = TIME_TRIALS.includes(week) || week === FINAL_WEEK;

  // Monday: easy.
  const easyMin = scale(
    phase === "runwalk"
      ? 24 + (week - 1)
      : phase === "base"
        ? 20 + (week - 7) * 2
        : phase === "tempo"
          ? 30 + Math.floor((week - 13) / 2)
          : 38,
    week,
  );
  if (phase === "runwalk") {
    const rw = runWalk(week, easyMin, EASY);
    out.push(
      run(
        week,
        "mon",
        "Easy run/walk",
        rw.minutes,
        "easy",
        "{pace:+120}",
        rw.steps,
        `${rw.label}, ${rw.minutes} minutes. Conversational; slow down whenever you need to.`,
      ),
    );
  } else {
    out.push(
      run(
        week,
        "mon",
        "Easy run",
        easyMin,
        "easy",
        "{pace:+120}",
        `- Easy ${easyMin}m ${EASY}`,
        "Conversational pace. Walk breaks are fine.",
      ),
    );
  }

  // Wednesday: the week's quality session.
  if (phase === "runwalk" || (phase === "base" && week <= 8)) {
    const total = scale(phase === "runwalk" ? 24 + (week - 1) : 26, week);
    if (phase === "runwalk") {
      const rw = runWalk(week, total, EASY);
      out.push(
        run(
          week,
          "wed",
          "Easy run/walk",
          rw.minutes,
          "easy",
          "{pace:+120}",
          rw.steps,
          `${rw.label}, ${rw.minutes} minutes.`,
        ),
      );
    } else {
      out.push(
        run(
          week,
          "wed",
          "Easy run",
          total,
          "easy",
          "{pace:+120}",
          `- Easy ${total}m ${EASY}`,
          "Conversational pace.",
        ),
      );
    }
  } else if (phase === "base") {
    const easy = scale(22 + (week - 9), week);
    out.push(
      run(
        week,
        "wed",
        "Easy run with strides",
        easy + 5,
        "easy",
        "{pace:+120}",
        `- Easy ${easy}m ${EASY}\n\n4x\n- Stride 20s\n- Walk 60s`,
        "Finish with 4 relaxed 20-second strides: quick and smooth, not a sprint.",
      ),
    );
  } else if (phase === "tempo") {
    const reps = deloadWeek(week)
      ? 2
      : Math.min(4, 2 + Math.floor((week - 13) / 4));
    const work = week <= 19 ? 5 : 6;
    const after = scale(10, week);
    const total = reps * (work + 2) + after;
    out.push(
      run(
        week,
        "wed",
        "Tempo intervals",
        total,
        "tempo",
        "{pace:+30}",
        `${reps}x\n- Tempo ${work}m ${TEMPO}\n- Easy 2m ${EASY}\n\n- Easy ${after}m ${EASY}`,
        `${reps} × ${work} minutes comfortably hard with 2 minutes easy between, then ${after} minutes easy. Jog a few minutes before the first rep.`,
      ),
    );
  } else {
    const plans = [
      { reps: 6, work: 2 },
      { reps: 6, work: 3 },
      { reps: 5, work: 3 },
      { reps: 4, work: 4 },
      { reps: 5, work: 4 },
    ];
    const plan =
      week === FINAL_WEEK
        ? { reps: 3, work: 2 } // race week: stay sharp, stay fresh
        : deloadWeek(week)
          ? { reps: 4, work: 2 }
          : plans[(week - 27) % plans.length];
    const after = 10;
    const total = plan.reps * (plan.work + 2) + after;
    out.push(
      run(
        week,
        "wed",
        "5K-pace reps",
        total,
        "interval",
        "{pace:+0}",
        `${plan.reps}x\n- 5K pace ${plan.work}m ${FIVE_K}\n- Easy 2m ${EASY}\n\n- Easy ${after}m ${EASY}`,
        `${plan.reps} × ${plan.work} minutes at your current 5K pace with 2 minutes easy between, then ${after} minutes easy. Jog a few minutes before the first rep.`,
      ),
    );
  }

  // Friday: optional easy.
  if (week !== FINAL_WEEK) {
    const opt = scale(
      phase === "runwalk" ? 20 : phase === "base" ? 20 : 25,
      week,
    );
    if (phase === "runwalk") {
      const rw = runWalk(week, opt, EASY);
      out.push(
        run(
          week,
          "fri",
          "Optional easy run/walk",
          rw.minutes,
          "easy",
          "{pace:+120}",
          rw.steps,
          `Optional. ${rw.label}. Skip it if your legs are heavy.`,
        ),
      );
    } else {
      out.push(
        run(
          week,
          "fri",
          "Optional easy run",
          opt,
          "easy",
          "{pace:+120}",
          `- Easy ${opt}m ${EASY}`,
          "Optional fourth run. Skip it if your legs are heavy.",
        ),
      );
    }
  }

  // Sunday: long run, or a 5K time trial.
  if (tt) out.push(timeTrial(week));
  else {
    const longMin = scale(
      phase === "runwalk"
        ? 30 + (week - 1) * 2
        : phase === "base"
          ? 35 + (week - 7) * 3
          : phase === "tempo"
            ? Math.min(70, 50 + (week - 13) * 2)
            : 70,
      week,
    );
    if (phase === "runwalk") {
      const rw = runWalk(week, longMin, LONG);
      out.push(
        run(
          week,
          "sun",
          "Long run/walk",
          rw.minutes,
          "long",
          "{pace:+130}",
          rw.steps,
          `${rw.label}, ${rw.minutes} minutes. Time on your feet is the point.`,
        ),
      );
    } else {
      out.push(
        run(
          week,
          "sun",
          deloadWeek(week) ? "Long run (lighter week)" : "Long run",
          longMin,
          "long",
          "{pace:+130}",
          `- Long run ${longMin}m ${LONG}`,
          "Slow and relaxed. Walk breaks are fine.",
        ),
      );
    }
  }
  return out;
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
const running = {
  ...build(
    "Campaign running: 5K build",
    "Mon easy, Wed quality, Sun long, optional Fri easy, all by time. Weeks 1–6 run/walk; 7–12 continuous easy running with strides; 13–26 tempo intervals; 27–39 5K-pace reps. Paces follow your latest measured 5K (starting from the 30:00 baseline on Jan 7) and reset after each time trial (weeks 6, 13, 20, 26, 33). Every fourth week is lighter. Final 5K on Sunday October 4, 2026.",
    // Monday's and Wednesday's runs of week 1 already happened under the
    // previous plan (Wednesday was the baseline 5K).
    weeks
      .flatMap(runningWeek)
      .filter((w) => !(w.week === 1 && (w.day === "mon" || w.day === "wed"))),
  ),
  baseline_5k: "30:00",
};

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
// Rough mileage: time at an average pace that improves from about 12:00/mi
// in week 1 to about 10:00/mi by week 39 (an assumption, not a promise).
const paceAt = (week: number) => 720 - ((720 - 600) * (week - 1)) / 38;
const miles = (optional: boolean) =>
  running.workouts
    .filter((w) => optional || w.day !== "fri")
    .reduce(
      (sum, w) =>
        sum +
        (w.run?.distance_miles ??
          ((w.run?.minutes ?? 0) * 60) / paceAt(w.week)),
      0,
    );
console.log(
  `Running: ~${miles(false).toFixed(0)} mi required, ~${miles(true).toFixed(0)} mi with optional Fridays`,
);
for (const w of [1, 2, 6, 7, 13, 20, 27, 39])
  console.log(
    `  week ${w}:`,
    running.workouts
      .filter((x) => x.week === w)
      .map(
        (x) =>
          `${x.day} ${x.title} ${x.run?.minutes ?? x.run?.distance_miles + "mi"}`,
      )
      .join(" | "),
  );
