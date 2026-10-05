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
  // Percentage of the current max for one of the four campaign lifts.
  // The weight is worked out when shown, so updated maxes flow through.
  lift?: string | null;
  percent?: number | null;
  note: string;
};
export const PROGRAM_LIFTS = ["bench", "ohp", "squat", "deadlift"];
export type RunTarget = {
  type: string;
  distance_miles: number | null;
  minutes: number | null;
  pace: string | null;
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
};
export type ParsedProgram = {
  name: string;
  description: string;
  start_date: string;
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
// Fills in weight_lb for percentage targets from the current maxes.
export function resolveTargets(
  targets: LiftTarget[],
  maxes: Record<string, number>,
): LiftTarget[] {
  return targets.map((t) =>
    t.percent != null && t.lift && maxes[t.lift]
      ? {
          ...t,
          weight_lb: Math.max(
            5,
            roundToPlate((maxes[t.lift] * t.percent) / 100),
          ),
        }
      : t,
  );
}
export function describeTarget(t: LiftTarget) {
  const weight =
    t.percent != null
      ? t.weight_lb != null
        ? ` @ ${t.weight_lb} lb (${t.percent}%)`
        : ` @ ${t.percent}% of ${t.lift} max`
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
          const at = `${where}, exercise ${i + 1}`;
          if (!isObject(e)) return errors.push(`${at} isn't an object.`);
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
          if (
            e.weight_lb != null &&
            (weight == null || weight < 0 || weight > 2000)
          )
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
          targets.push({
            exercise,
            sets: sets ?? 0,
            reps: reps ?? 0,
            weight_lb: percent != null ? null : weight,
            lift,
            percent,
            note: text(e.note).slice(0, 200),
          });
        });
    }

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
        if (pace && !/^\d{1,2}:[0-5]\d$/.test(pace))
          errors.push(`${where}: "pace" must look like 10:30.`);
        run_target = { type, distance_miles: distance, minutes, pace };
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
    program: { name, description, start_date: start, workouts },
    warnings,
  };
}

// The stored prescription text with percentage weights worked out from the
// current maxes. Stored text begins with describeLift(targets).
export function livePrescription(
  workout: { prescription: string; targets: unknown },
  maxes: Record<string, number>,
) {
  const targets = Array.isArray(workout.targets)
    ? (workout.targets as LiftTarget[])
    : [];
  if (!targets.some((t) => t.percent != null)) return workout.prescription;
  const original = describeLift(targets);
  if (!workout.prescription.startsWith(original)) return workout.prescription;
  return (
    describeLift(resolveTargets(targets, maxes)) +
    workout.prescription.slice(original.length)
  );
}
