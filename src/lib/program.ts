// Parses and validates an imported training program (docs/PROGRAM_FORMAT.md)
// into dated workouts. Pure so it can be unit tested and run on the server.
import { shiftDate } from "./domain.ts";

export const PROGRAM_FORMAT = "campaign-hq-program";
export const MAX_WORKOUTS = 1500;

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const KINDS = ["lift", "run", "recovery"] as const;
const RUN_TYPES = ["easy", "long", "tempo", "interval", "race", "other"];

export type LiftTarget = {
  exercise: string;
  sets: number;
  reps: number;
  weight_lb: number | null;
  // Percentage of one of the four campaign lifts, worked out when shown so
  // updated maxes flow through. basis "training_max" uses the program's
  // training max plus add_lb (that cycle's increase); otherwise the latest
  // recorded max.
  lift?: string | null;
  percent?: number | null;
  basis?: "max" | "training_max";
  add_lb?: number;
  note: string;
};
export type ResolveContext = {
  maxes: Record<string, number>;
  trainingMaxes?: Record<string, number>;
  assistance?: Record<string, LiftTarget[]>;
  // Seconds per mile at the current 5K, for {pace:...} tokens in runs.
  fiveKPerMile?: number | null;
};
export const PROGRAM_LIFTS = ["bench", "ohp", "squat", "deadlift"];
export type RunTarget = {
  type: string;
  distance_miles: number | null;
  minutes: number | null;
  pace: string | null;
  // Intervals.icu workout text for the watch (warm-up, reps, pace targets).
  steps?: string | null;
};
export type PlannedWorkout = {
  local_date: string;
  week: number;
  position: number;
  kind: (typeof KINDS)[number];
  title: string;
  prescription: string;
  targets: LiftTarget[];
  run_target: RunTarget | null;
  slot: string | null;
};
export type ParsedProgram = {
  name: string;
  description: string;
  start_date: string;
  training_maxes: Record<string, number>;
  assistance: Record<string, LiftTarget[]>;
  workouts: PlannedWorkout[];
};
export type ParseResult =
  | { ok: true; program: ParsedProgram; warnings: string[] }
  | { ok: false; errors: string[] };

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

function isMonday(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay() === 1;
}
export function mondayOf(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return shiftDate(date, -((day + 6) % 7));
}

function formatWeight(weight: number | null) {
  return weight == null
    ? ""
    : weight === 0
      ? " @ bodyweight"
      : ` @ ${weight} lb`;
}
export function roundToPlate(weight: number) {
  return Math.round(weight / 5) * 5;
}
export function trainingMaxFor(lift: string, ctx: ResolveContext) {
  const set = ctx.trainingMaxes?.[lift];
  if (set) return set;
  const max = ctx.maxes[lift];
  return max ? roundToPlate(max * 0.9) : null;
}
// Fills in weight_lb for percentage targets from the current maxes.
export function resolveTargets(
  targets: LiftTarget[],
  ctxOrMaxes: ResolveContext | Record<string, number>,
): LiftTarget[] {
  const ctx: ResolveContext =
    "maxes" in ctxOrMaxes && typeof ctxOrMaxes.maxes === "object"
      ? (ctxOrMaxes as ResolveContext)
      : { maxes: ctxOrMaxes as Record<string, number> };
  return targets.map((t) => {
    if (t.percent == null || !t.lift) return t;
    const base =
      t.basis === "training_max"
        ? trainingMaxFor(t.lift, ctx)
        : (ctx.maxes[t.lift] ?? null);
    if (!base) return t;
    return {
      ...t,
      weight_lb: Math.max(
        5,
        roundToPlate(((base + (t.add_lb ?? 0)) * t.percent) / 100),
      ),
    };
  });
}
export function describeTarget(t: LiftTarget) {
  const of =
    t.basis === "training_max"
      ? `training max${t.add_lb ? ` + ${t.add_lb} lb` : ""}`
      : "max";
  const weight =
    t.percent != null
      ? t.weight_lb != null
        ? ` @ ${t.weight_lb} lb (${t.percent}%)`
        : ` @ ${t.percent}% of ${t.lift} ${of}`
      : formatWeight(t.weight_lb);
  return `${t.exercise} ${t.sets} × ${t.reps}${weight}${t.note ? ` (${t.note})` : ""}`;
}
export function describeLift(targets: LiftTarget[]) {
  return targets.map(describeTarget).join("; ");
}
export function describeRun(run: RunTarget) {
  const parts = [
    run.distance_miles != null ? `${run.distance_miles} mi` : null,
    run.minutes != null ? `${run.minutes} min` : null,
    run.type,
    run.pace ? `@ ${run.pace}/mi` : null,
  ].filter(Boolean);
  return parts.join(" ");
}

function parseExercise(
  e: unknown,
  at: string,
  errors: string[],
): LiftTarget | null {
  if (!isObject(e)) {
    errors.push(`${at} isn't an object.`);
    return null;
  }
  const exercise = text(e.name);
  const sets = num(e.sets);
  const reps = num(e.reps);
  const weight = e.weight_lb == null ? null : num(e.weight_lb);
  if (!exercise || exercise.length > 100)
    errors.push(`${at}: "name" is required.`);
  if (sets == null || !Number.isInteger(sets) || sets < 1 || sets > 30)
    errors.push(`${at}: "sets" must be a whole number from 1 to 30.`);
  if (reps == null || !Number.isInteger(reps) || reps < 0 || reps > 100)
    errors.push(`${at}: "reps" must be a whole number from 0 to 100.`);
  if (e.weight_lb != null && (weight == null || weight < 0 || weight > 2000))
    errors.push(`${at}: "weight_lb" must be a number from 0 to 2000.`);
  const lift = e.lift == null ? null : text(e.lift).toLowerCase();
  const percent = e.percent == null ? null : num(e.percent);
  if (lift != null && !PROGRAM_LIFTS.includes(lift))
    errors.push(`${at}: "lift" must be ${PROGRAM_LIFTS.join(", ")}.`);
  if (e.percent != null) {
    if (percent == null || percent < 20 || percent > 110)
      errors.push(`${at}: "percent" must be from 20 to 110.`);
    if (lift == null)
      errors.push(`${at}: "percent" needs a "lift" to take it from.`);
    if (e.weight_lb != null)
      errors.push(`${at}: use "percent" or "weight_lb", not both.`);
  }
  const of = e.of == null ? "max" : text(e.of);
  if (of !== "max" && of !== "training_max")
    errors.push(`${at}: "of" must be "max" or "training_max".`);
  const add = e.add_lb == null ? 0 : num(e.add_lb);
  if (add == null || add < -500 || add > 500)
    errors.push(`${at}: "add_lb" must be a number of pounds.`);
  if ((e.of != null || e.add_lb != null) && e.percent == null)
    errors.push(`${at}: "of" and "add_lb" only apply with "percent".`);
  return {
    exercise,
    sets: sets ?? 0,
    reps: reps ?? 0,
    weight_lb: percent != null ? null : weight,
    lift,
    percent,
    ...(of === "training_max" ? { basis: "training_max" as const } : {}),
    ...(add ? { add_lb: add } : {}),
    note: text(e.note).slice(0, 200),
  };
}

export function parseProgram(
  input: unknown,
  options: { defaultStart: string; campaignEnd: string },
): ParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let data = input;
  if (typeof input === "string") {
    try {
      data = JSON.parse(input);
    } catch {
      return { ok: false, errors: ["The file isn't valid JSON."] };
    }
  }
  if (!isObject(data))
    return { ok: false, errors: ["Expected a JSON object."] };
  if (data.format !== PROGRAM_FORMAT)
    errors.push(`"format" must be "${PROGRAM_FORMAT}".`);
  if (data.version !== 1) errors.push(`"version" must be 1.`);
  const name = text(data.name);
  if (!name || name.length > 200)
    errors.push(`"name" is required (up to 200 characters).`);
  const description = text(data.description).slice(0, 5000);

  let start = options.defaultStart;
  if (data.start_date != null) {
    const s = text(data.start_date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s)))
      errors.push(`"start_date" must look like 2026-01-12.`);
    else start = s;
  }
  if (!isMonday(start)) {
    const adjusted = mondayOf(start);
    warnings.push(
      `Week 1 starts on Monday ${adjusted}, the Monday of the week containing ${start}.`,
    );
    start = adjusted;
  }

  if (!Array.isArray(data.workouts) || data.workouts.length === 0)
    errors.push(`"workouts" must be a non-empty list.`);
  const list = Array.isArray(data.workouts) ? data.workouts : [];
  if (list.length > MAX_WORKOUTS)
    errors.push(`A program can hold at most ${MAX_WORKOUTS} workouts.`);

  const training_maxes: Record<string, number> = {};
  if (data.training_maxes != null) {
    if (!isObject(data.training_maxes))
      errors.push(`"training_maxes" must be an object.`);
    else
      for (const [lift, value] of Object.entries(data.training_maxes)) {
        const n = num(value);
        if (!PROGRAM_LIFTS.includes(lift))
          errors.push(
            `training_maxes: "${lift}" isn't one of ${PROGRAM_LIFTS.join(", ")}.`,
          );
        else if (n == null || n <= 0 || n > 2000)
          errors.push(`training_maxes.${lift} must be a number of pounds.`);
        else training_maxes[lift] = n;
      }
  }
  const assistance: Record<string, LiftTarget[]> = {};
  if (data.assistance != null) {
    if (!isObject(data.assistance))
      errors.push(`"assistance" must be an object of slot → exercises.`);
    else
      for (const [slotName, list] of Object.entries(data.assistance)) {
        if (!slotName || slotName.length > 40 || !Array.isArray(list)) {
          errors.push(`assistance.${slotName} must be a list of exercises.`);
          continue;
        }
        assistance[slotName] = list
          .map((e, i) =>
            parseExercise(
              e,
              `assistance.${slotName}, exercise ${i + 1}`,
              errors,
            ),
          )
          .filter((t): t is LiftTarget => t !== null);
      }
  }

  const workouts: PlannedWorkout[] = [];
  const perDay = new Map<string, number>();
  list.slice(0, MAX_WORKOUTS).forEach((raw, index) => {
    const where = `Workout ${index + 1}`;
    if (!isObject(raw)) return errors.push(`${where} isn't an object.`);
    const week = num(raw.week);
    if (week == null || !Number.isInteger(week) || week < 1 || week > 104)
      errors.push(`${where}: "week" must be a whole number from 1 to 104.`);
    const day = text(raw.day).toLowerCase().slice(0, 3);
    const dayIndex = DAYS.indexOf(day as (typeof DAYS)[number]);
    if (dayIndex < 0) errors.push(`${where}: "day" must be mon through sun.`);
    const kind = text(raw.kind) as PlannedWorkout["kind"];
    if (!KINDS.includes(kind))
      errors.push(`${where}: "kind" must be lift, run or recovery.`);
    const title = text(raw.title);
    if (!title || title.length > 100)
      errors.push(`${where}: "title" is required (up to 100 characters).`);
    const notes = text(raw.notes).slice(0, 1500);

    const targets: LiftTarget[] = [];
    if (raw.exercises != null) {
      if (!Array.isArray(raw.exercises))
        errors.push(`${where}: "exercises" must be a list.`);
      else
        raw.exercises.forEach((e, i) => {
          const target = parseExercise(
            e,
            `${where}, exercise ${i + 1}`,
            errors,
          );
          if (target) targets.push(target);
        });
    }
    const slot = raw.slot == null ? null : text(raw.slot);
    if (slot != null && (!slot || slot.length > 40))
      errors.push(`${where}: "slot" must be 1 to 40 characters.`);

    let run_target: RunTarget | null = null;
    if (raw.run != null) {
      if (!isObject(raw.run)) errors.push(`${where}: "run" must be an object.`);
      else {
        const r = raw.run;
        const type = text(r.type) || "easy";
        const distance =
          r.distance_miles == null ? null : num(r.distance_miles);
        const minutes = r.minutes == null ? null : num(r.minutes);
        const pace = text(r.pace) || null;
        if (!RUN_TYPES.includes(type))
          errors.push(
            `${where}: run "type" must be one of ${RUN_TYPES.join(", ")}.`,
          );
        if (
          r.distance_miles != null &&
          (distance == null || distance <= 0 || distance > 100)
        )
          errors.push(`${where}: "distance_miles" must be between 0 and 100.`);
        if (
          r.minutes != null &&
          (minutes == null || minutes <= 0 || minutes > 1440)
        )
          errors.push(`${where}: "minutes" must be between 0 and 1440.`);
        if (distance == null && minutes == null)
          errors.push(`${where}: a run needs "distance_miles" or "minutes".`);
        if (
          pace &&
          !/^\d{1,2}:[0-5]\d$/.test(pace) &&
          !PACE_TOKEN_ONLY.test(pace)
        )
          errors.push(`${where}: "pace" must look like 10:30 or {pace:+90}.`);
        const stepsRaw = raw.steps ?? raw.garmin_steps;
        const steps = stepsRaw == null ? null : text(stepsRaw);
        if (
          stepsRaw != null &&
          (typeof stepsRaw !== "string" || steps!.length > 3000)
        )
          errors.push(`${where}: "steps" must be text up to 3,000 characters.`);
        run_target = {
          type,
          distance_miles: distance,
          minutes,
          pace,
          ...(steps ? { steps } : {}),
        };
      }
    }
    if (kind === "run" && !run_target)
      errors.push(`${where}: a run workout needs a "run" object.`);

    if (week == null || dayIndex < 0) return;
    const local_date = shiftDate(start, (week - 1) * 7 + dayIndex);
    const position = perDay.get(local_date) ?? 0;
    perDay.set(local_date, position + 1);
    const pieces = [
      targets.length ? describeLift(targets) : "",
      run_target ? describeRun(run_target) : "",
      notes,
    ].filter(Boolean);
    workouts.push({
      local_date,
      week,
      position,
      kind,
      title,
      prescription: pieces.join(". ").slice(0, 2000),
      targets,
      run_target,
      slot,
    });
  });

  if (errors.length) return { ok: false, errors: errors.slice(0, 50) };
  workouts.sort(
    (a, b) =>
      a.local_date.localeCompare(b.local_date) || a.position - b.position,
  );
  const late = workouts.filter((w) => w.local_date > options.campaignEnd);
  if (late.length)
    warnings.push(
      `${late.length} workout(s) fall after the campaign ends on ${options.campaignEnd}.`,
    );
  return {
    ok: true,
    program: {
      name,
      description,
      start_date: start,
      training_maxes,
      assistance,
      workouts,
    },
    warnings,
  };
}

// Every target for a workout: its own, then its slot's assistance.
export function workoutTargets(
  workout: { targets: unknown; slot?: string | null },
  ctx: ResolveContext,
) {
  const own = Array.isArray(workout.targets)
    ? (workout.targets as LiftTarget[])
    : [];
  const extra = (workout.slot && ctx.assistance?.[workout.slot]) || [];
  return resolveTargets([...own, ...extra], ctx);
}

// The stored prescription text with weights worked out and assistance added.
// Stored text begins with describeLift(targets); the rest is run and notes.
export function livePrescription(
  workout: { prescription: string; targets: unknown; slot?: string | null },
  ctxOrMaxes: ResolveContext | Record<string, number>,
) {
  const ctx: ResolveContext =
    "maxes" in ctxOrMaxes && typeof ctxOrMaxes.maxes === "object"
      ? (ctxOrMaxes as ResolveContext)
      : { maxes: ctxOrMaxes as Record<string, number> };
  const own = Array.isArray(workout.targets)
    ? (workout.targets as LiftTarget[])
    : [];
  const all = workoutTargets(workout, ctx);
  const runs = (text: string) =>
    resolvePaceTokens(text, ctx.fiveKPerMile ?? null);
  if (!all.length) return runs(workout.prescription);
  if (!own.length)
    return runs(
      [describeLift(all), workout.prescription].filter(Boolean).join(". "),
    );
  const original = describeLift(own);
  if (!workout.prescription.startsWith(original))
    return runs(workout.prescription);
  return runs(describeLift(all) + workout.prescription.slice(original.length));
}

// Assistance is edited as text, one exercise per line:
//   Dumbbell row 4 x 12 @ 40 lb (each arm)
const LINE =
  /^(.+?)\s+(\d+)\s*[x×]\s*(\d+)(?:\s*@\s*(\d+(?:\.\d+)?)\s*(?:lb|lbs)?)?\s*(?:\((.*)\))?$/i;
export function parseAssistanceText(input: string) {
  const errors: string[] = [];
  const targets: LiftTarget[] = [];
  input
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line, i) => {
      const match = LINE.exec(line);
      if (!match) {
        errors.push(`Line ${i + 1} should look like "Dumbbell row 4 x 12".`);
        return;
      }
      const [, name, sets, reps, weight, note] = match;
      const target = parseExercise(
        {
          name,
          sets: Number(sets),
          reps: Number(reps),
          weight_lb: weight == null ? undefined : Number(weight),
          note: note ?? "",
        },
        `Line ${i + 1}`,
        errors,
      );
      if (target) targets.push(target);
    });
  if (targets.length > 20) errors.push("Keep it to 20 exercises or fewer.");
  return { targets, errors };
}
export function formatAssistanceText(targets: LiftTarget[]) {
  return targets
    .map(
      (t) =>
        `${t.exercise} ${t.sets} x ${t.reps}${t.weight_lb != null ? ` @ ${t.weight_lb} lb` : ""}${t.note ? ` (${t.note})` : ""}`,
    )
    .join("\n");
}

// Display rows for a workout: consecutive single sets of one exercise are
// joined ("Squat · 145×5, 170×5, 190×5+"), everything else is one row each.
export type TargetRow = { exercise: string; detail: string; note: string };
export function targetRows(targets: LiftTarget[]): TargetRow[] {
  const rows: TargetRow[] = [];
  const weight = (t: LiftTarget) =>
    t.weight_lb == null
      ? ""
      : t.weight_lb === 0
        ? "bodyweight"
        : `${t.weight_lb}`;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const run: LiftTarget[] = [t];
    while (
      t.sets === 1 &&
      targets[i + 1]?.sets === 1 &&
      targets[i + 1].exercise === t.exercise
    )
      run.push(targets[++i]);
    if (run.length > 1) {
      const amrap = (x: LiftTarget) => /amrap/i.test(x.note);
      rows.push({
        exercise: t.exercise,
        detail:
          run
            .map((x) => `${weight(x) || "—"}×${x.reps}${amrap(x) ? "+" : ""}`)
            .join(", ") +
          (run.every((x) => x.weight_lb && x.weight_lb > 0) ? " lb" : ""),
        note: run
          .map((x) => x.note)
          .filter((n) => n && !/^amrap/i.test(n))
          .join("; "),
      });
      continue;
    }
    const w = weight(t);
    rows.push({
      exercise: t.exercise,
      detail: `${t.sets} × ${t.reps}${w ? (w === "bodyweight" ? " · bodyweight" : ` @ ${w} lb`) : ""}`,
      note: t.note,
    });
  }
  return rows;
}

// The part of a stored prescription after the lift description (notes).
export function prescriptionNotes(workout: {
  prescription: string;
  targets: unknown;
}) {
  const own = Array.isArray(workout.targets)
    ? (workout.targets as LiftTarget[])
    : [];
  if (!own.length) return workout.prescription;
  const original = describeLift(own);
  return workout.prescription.startsWith(original)
    ? workout.prescription.slice(original.length).replace(/^\.\s*/, "")
    : "";
}

// Paces relative to the runner's current 5K pace (seconds per mile), so the
// plan speeds up as the 5K improves:
//   {pace:+120}         one pace, 5K pace + 2:00/mi        -> "11:39"
//   {range:+90..+150}   an Intervals.icu step target, slow to fast
//                       -> "12:09/mi-11:09/mi Pace"
const PACE_TOKEN = /\{pace:([+-]?\d+)\}/g;
const RANGE_TOKEN = /\{range:([+-]?\d+)\.\.([+-]?\d+)\}/g;
const PACE_TOKEN_ONLY = /^\{pace:[+-]?\d+\}$/;

export function clockPace(seconds: number) {
  const s = Math.max(1, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function resolvePaceTokens(text: string, fiveKPerMile: number | null) {
  if (fiveKPerMile == null) return text;
  return text
    .replace(PACE_TOKEN, (_, offset) =>
      clockPace(fiveKPerMile + Number(offset)),
    )
    .replace(RANGE_TOKEN, (_, a, b) => {
      const fast = fiveKPerMile + Math.min(Number(a), Number(b));
      const slow = fiveKPerMile + Math.max(Number(a), Number(b));
      return `${clockPace(slow)}/mi-${clockPace(fast)}/mi Pace`;
    });
}

// "30:00" or 1800 -> seconds for 5 km, then seconds per mile.
export function fiveKPacePerMile(fiveKSeconds: number) {
  return fiveKSeconds / (5000 / 1609.344);
}
export function parseClock(text: unknown) {
  if (typeof text === "number") return text;
  const m = /^(\d{1,3}):([0-5]\d)$/.exec(String(text ?? "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
