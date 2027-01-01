"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getGoals, getOrders, requireCampaign } from "@/lib/data";
import {
  BUILTIN_GOALS,
  customGoalsForDate,
  goalToOrder,
  M_PER_MILE,
  ordersForDate,
} from "@/lib/domain";
import { createClient } from "@/lib/supabase/server";
import { demoCredentials, forgetReadOnly, rememberReadOnly } from "@/lib/demo";
import { disconnectStrava, syncStrava } from "@/lib/strava";
import {
  connectIntervals,
  disconnectIntervals,
  pullRuns,
  pushPlannedRuns,
} from "@/lib/intervals";
import {
  parseAssistanceText,
  parseProgram,
  PROGRAM_LIFTS,
  type ParsedProgram,
} from "@/lib/program";

export type ActionResult = { ok: boolean; message: string };

function date(form: FormData, key = "date") {
  const value = String(form.get(key) ?? "");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  )
    throw new Error("Choose a valid date.");
  return value;
}
function optionalNumber(form: FormData, key: string, min: number, max: number) {
  const raw = String(form.get(key) ?? "").trim();
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max)
    throw new Error(`Enter a valid ${key.replaceAll("_", " ")}.`);
  return value;
}
function requiredNumber(form: FormData, key: string, min: number, max: number) {
  const number = optionalNumber(form, key, min, max);
  if (number == null || number <= 0)
    throw new Error(`Enter a valid ${key.replaceAll("_", " ")}.`);
  return number;
}
function triState(form: FormData, key: string) {
  const value = form.get(key);
  if (value === "yes") return true;
  if (value === "no") return false;
  if (value === "") return null;
  throw new Error(`Choose a valid ${key} answer.`);
}
function limited(form: FormData, key: string, max: number) {
  const value = String(form.get(key) ?? "").trim();
  if (value.length > max) throw new Error(`${key} is too long.`);
  return value;
}
function withError(error: unknown): ActionResult {
  return {
    ok: false,
    message: error instanceof Error ? error.message : "Save failed. Try again.",
  };
}
function refresh() {
  [
    "/",
    "/check-in",
    "/objectives/weight",
    "/objectives/running",
    "/objectives/strength",
    "/objectives/long-term",
    "/training",
    "/log",
    "/settings",
  ].forEach((path) => revalidatePath(path));
}

export async function signIn(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const db = await createClient();
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, message: error.message };
    await rememberReadOnly(db);
  } catch (error) {
    return withError(error);
  }
  redirect("/");
}

export async function signInDemo(): Promise<ActionResult> {
  try {
    const credentials = demoCredentials();
    if (!credentials) return { ok: false, message: "The demo isn't set up." };
    const db = await createClient();
    const { error } = await db.auth.signInWithPassword(credentials);
    if (error) return { ok: false, message: error.message };
    await rememberReadOnly(db);
  } catch (error) {
    return withError(error);
  }
  redirect("/");
}

export async function signOut() {
  const db = await createClient();
  // Only this browser: the demo login is shared.
  await db.auth.signOut({ scope: "local" });
  await forgetReadOnly();
  redirect("/login");
}

function wellbeingAnswer(form: FormData) {
  const raw = String(form.get("wellbeing") ?? "");
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 10)
    throw new Error("Choose a well-being score from 1 to 10.");
  return value;
}

// Answers for the custom goals that apply on the check-in's date.
async function customAnswers(
  db: Awaited<ReturnType<typeof createClient>>,
  campaignId: string,
  date: string,
  form: FormData,
) {
  const goals = customGoalsForDate(await getGoals(campaignId, db), date).map(
    goalToOrder,
  );
  const answers: Record<string, boolean | number> = {};
  for (const goal of goals) {
    const raw = String(form.get(`custom_${goal.key}`) ?? "").trim();
    if (!raw) continue;
    if (goal.kind === "rating") {
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 1 || value > 10)
        throw new Error(`Rate ${goal.name ?? goal.label} from 1 to 10.`);
      answers[goal.key] = value;
    } else if (goal.kind === "check") {
      if (raw !== "yes" && raw !== "no")
        throw new Error(`Choose an answer for ${goal.label}.`);
      answers[goal.key] = raw === "yes";
    } else {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0 || value > 1_000_000)
        throw new Error(`Enter a valid number for ${goal.label}.`);
      answers[goal.key] = value;
    }
  }
  return answers;
}

export async function saveCheckin(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign, today } = await requireCampaign();
    const local_date = date(form);
    // The check-in page only shows the campaign's days so far; a check-in
    // saved outside them would be stored but never seen again.
    if (local_date < campaign.start_date || local_date > today)
      throw new Error("Choose a date between the campaign start and today.");
    const training_status = String(form.get("training_status") ?? "") || null;
    if (
      training_status &&
      !["completed", "recovery", "modified", "missed"].includes(training_status)
    )
      throw new Error("Invalid training status.");
    const record = {
      campaign_id: campaign.id,
      local_date,
      weight_lb: optionalNumber(form, "weight_lb", 50, 1000),
      calories: optionalNumber(form, "calories", 0, 20000),
      protein_g: optionalNumber(form, "protein_g", 0, 1000),
      fiber_g: optionalNumber(form, "fiber_g", 0, 300),
      sweets: triState(form, "sweets"),
      soda: triState(form, "soda"),
      reading: triState(form, "reading"),
      training_status,
      notes: limited(form, "notes", 3000),
      custom: await customAnswers(db, campaign.id, local_date, form),
      wellbeing: wellbeingAnswer(form),
    };
    const id = String(form.get("id") ?? "");
    const revision = Number(form.get("revision") ?? 0);
    if (id) {
      // Values sent from Apple Health stay "automatic" (later sends may
      // refresh them) until the user changes that field here.
      const before = await db
        .from("daily_check_ins")
        .select("calories,protein_g,fiber_g,weight_lb,auto_fields")
        .eq("id", id)
        .eq("campaign_id", campaign.id)
        .maybeSingle();
      const same = (a: unknown, b: unknown) =>
        (a == null && b == null) || Number(a) === Number(b);
      const previous = (before.data ?? {}) as Record<string, unknown>;
      const auto_fields = ((before.data?.auto_fields ?? []) as string[]).filter(
        (field) => same(previous[field], record[field as keyof typeof record]),
      );
      const nutrition_auto = auto_fields.length > 0;
      const result = await db
        .from("daily_check_ins")
        .update({
          ...record,
          auto_fields,
          nutrition_auto,
          revision: revision + 1,
        })
        .eq("id", id)
        .eq("campaign_id", campaign.id)
        .eq("revision", revision)
        .select("id");
      if (result.error) throw new Error(result.error.message);
      if (!result.data?.length)
        throw new Error(
          "This check-in changed on another device. Reload before saving.",
        );
    } else {
      const result = await db.from("daily_check_ins").insert(record);
      if (result.error?.code === "23505")
        throw new Error(
          "A check-in for this date already exists. Reload to edit it.",
        );
      if (result.error) throw new Error(result.error.message);
    }
    refresh();
    return { ok: true, message: "Check-in saved." };
  } catch (error) {
    return withError(error);
  }
}

export async function saveRun(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign } = await requireCampaign();
    const kind = String(form.get("kind") ?? "easy");
    const benchmark = String(form.get("benchmark") ?? "") || null;
    if (!["easy", "long", "tempo", "interval", "race", "other"].includes(kind))
      throw new Error("Invalid run type.");
    if (benchmark && !["5k", "10k"].includes(benchmark))
      throw new Error("Invalid benchmark.");
    const miles = requiredNumber(form, "distance_miles", 0.01, 600);
    const minutes = requiredNumber(form, "duration_minutes", 0.01, 10080);
    if (benchmark === "5k" && miles * M_PER_MILE < 4990)
      throw new Error("A 5K benchmark needs at least 5 km.");
    if (benchmark === "10k" && miles * M_PER_MILE < 9990)
      throw new Error("A 10K benchmark needs at least 10 km.");
    if (benchmark === "10k" && kind !== "race")
      throw new Error("Choose Race as the run type for a 10K race milestone.");
    const record = {
      campaign_id: campaign.id,
      local_date: date(form),
      distance_m: Math.round(miles * M_PER_MILE * 100) / 100,
      duration_seconds: Math.round(minutes * 60),
      kind,
      benchmark,
      notes: limited(form, "notes", 3000),
    };
    const id = String(form.get("id") ?? "");
    const revision = Number(form.get("revision") ?? 0);
    const result = id
      ? await db
          .from("runs")
          .update({ ...record, revision: revision + 1 })
          .eq("id", id)
          .eq("campaign_id", campaign.id)
          .eq("revision", revision)
          .select("id")
      : await db
          .from("runs")
          .insert({ id: String(form.get("new_id")), ...record })
          .select("id");
    if (result.error) throw new Error(result.error.message);
    if (!result.data?.length)
      throw new Error(
        "This run changed on another device. Reload before saving.",
      );
    refresh();
    return { ok: true, message: "Run saved." };
  } catch (error) {
    return withError(error);
  }
}

export async function saveStrength(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign } = await requireCampaign();
    const lift = String(form.get("lift") ?? "");
    const basis = String(form.get("basis") ?? "");
    if (
      !["bench", "ohp", "squat", "deadlift"].includes(lift) ||
      !["estimated", "tested"].includes(basis)
    )
      throw new Error("Invalid lift or measurement.");
    const record = {
      campaign_id: campaign.id,
      local_date: date(form),
      lift,
      benchmark_lb: requiredNumber(form, "benchmark_lb", 1, 2000),
      basis,
      notes: limited(form, "notes", 3000),
    };
    const id = String(form.get("id") ?? "");
    const revision = Number(form.get("revision") ?? 0);
    const result = id
      ? await db
          .from("strength_entries")
          .update({ ...record, revision: revision + 1 })
          .eq("id", id)
          .eq("campaign_id", campaign.id)
          .eq("revision", revision)
          .select("id")
      : await db
          .from("strength_entries")
          .insert({ id: String(form.get("new_id")), ...record })
          .select("id");
    if (result.error) throw new Error(result.error.message);
    if (!result.data?.length)
      throw new Error(
        "This benchmark changed on another device. Reload before saving.",
      );
    refresh();
    return { ok: true, message: "Strength benchmark saved." };
  } catch (error) {
    return withError(error);
  }
}

export async function saveSession(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign } = await requireCampaign();
    const kind = String(form.get("kind") ?? "");
    const outcome = String(form.get("outcome") ?? "") || null;
    if (!["lift", "run", "recovery"].includes(kind))
      throw new Error("Invalid session type.");
    if (
      outcome &&
      !["completed", "partial", "modified", "missed"].includes(outcome)
    )
      throw new Error("Invalid outcome.");
    const title = limited(form, "title", 100);
    if (!title) throw new Error("Give the session a title.");
    const source_plan_id = String(form.get("source_plan_id") ?? "") || null;
    if (source_plan_id) {
      const ownership = await db
        .from("weekly_plan_entries")
        .select("id")
        .eq("id", source_plan_id)
        .eq("campaign_id", campaign.id)
        .maybeSingle();
      if (ownership.error || !ownership.data)
        throw new Error(
          "This weekly order is unavailable. Reload the schedule.",
        );
    }
    const planned_workout_id =
      String(form.get("planned_workout_id") ?? "") || null;
    if (planned_workout_id) {
      const ownership = await db
        .from("planned_workouts")
        .select("id")
        .eq("id", planned_workout_id)
        .eq("campaign_id", campaign.id)
        .maybeSingle();
      if (ownership.error || !ownership.data)
        throw new Error("This planned workout is unavailable. Reload.");
    }
    const exercises = form
      .getAll("exercise")
      .map((name, index) => {
        const exercise = String(name).trim();
        const sets = Number(form.getAll("sets")[index]);
        const reps = Number(form.getAll("reps")[index]);
        const weight = Number(form.getAll("weight")[index]);
        if (!exercise && !sets && !reps && !weight) return null;
        if (
          !exercise ||
          exercise.length > 100 ||
          !Number.isInteger(sets) ||
          sets < 1 ||
          sets > 30 ||
          !Number.isInteger(reps) ||
          reps < 0 ||
          reps > 100 ||
          !Number.isFinite(weight) ||
          weight < 0 ||
          weight > 2000
        )
          throw new Error("Check exercise, sets, reps, and weight.");
        return { exercise, sets, reps, weight_lb: weight };
      })
      .filter((exercise) => exercise !== null);
    const record = {
      campaign_id: campaign.id,
      local_date: date(form),
      kind,
      title,
      prescription: limited(form, "prescription", 2000),
      outcome,
      actual_notes: limited(form, "actual_notes", 2000),
      performed_exercises: exercises,
      source_plan_id,
      planned_workout_id,
    };
    const id = String(form.get("id") ?? "");
    const revision = Number(form.get("revision") ?? 0);
    const result = id
      ? await db
          .from("training_sessions")
          .update({ ...record, revision: revision + 1 })
          .eq("id", id)
          .eq("campaign_id", campaign.id)
          .eq("revision", revision)
          .select("id")
      : await db
          .from("training_sessions")
          .insert({ id: String(form.get("new_id")), ...record })
          .select("id");
    if (result.error) throw new Error(result.error.message);
    if (!result.data?.length)
      throw new Error(
        "This session changed on another device. Reload before saving.",
      );
    refresh();
    return { ok: true, message: "Training session saved." };
  } catch (error) {
    return withError(error);
  }
}

export async function saveWeeklyPlan(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign, today } = await requireCampaign();
    const weekday = Number(form.get("weekday"));
    const kind = String(form.get("kind") ?? "");
    const title = limited(form, "title", 100);
    if (
      !Number.isInteger(weekday) ||
      weekday < 0 ||
      weekday > 6 ||
      !["lift", "run", "recovery"].includes(kind) ||
      !title
    )
      throw new Error("Choose a day, type, and title.");
    const details = {
      weekday,
      kind,
      title,
      prescription: limited(form, "prescription", 2000),
    };
    const id = String(form.get("id") ?? "");
    if (id) {
      // Orders started today change in place. Older orders end today and a
      // new version starts, so sessions already recorded keep their plan.
      const existing = await db
        .from("weekly_plan_entries")
        .select("id,effective_from,effective_until")
        .eq("id", id)
        .eq("campaign_id", campaign.id)
        .maybeSingle();
      if (existing.error) throw new Error(existing.error.message);
      if (!existing.data || existing.data.effective_until != null)
        throw new Error("This weekly order has ended. Reload the schedule.");
      if (existing.data.effective_from >= today) {
        const result = await db
          .from("weekly_plan_entries")
          .update(details)
          .eq("id", id)
          .eq("campaign_id", campaign.id)
          .is("effective_until", null)
          .select("id");
        if (result.error) throw new Error(result.error.message);
        if (!result.data?.length)
          throw new Error("This weekly order changed. Reload the schedule.");
      } else {
        const ended = await db
          .from("weekly_plan_entries")
          .update({ effective_until: today })
          .eq("id", id)
          .eq("campaign_id", campaign.id)
          .is("effective_until", null)
          .select("id");
        if (ended.error) throw new Error(ended.error.message);
        if (!ended.data?.length)
          throw new Error("This weekly order changed. Reload the schedule.");
        const result = await db.from("weekly_plan_entries").insert({
          id: String(form.get("new_id")),
          campaign_id: campaign.id,
          ...details,
          effective_from: today,
        });
        if (result.error) throw new Error(result.error.message);
      }
      refresh();
      return { ok: true, message: "Weekly order updated." };
    }
    const result = await db.from("weekly_plan_entries").insert({
      id: String(form.get("new_id")),
      campaign_id: campaign.id,
      ...details,
      effective_from: today,
    });
    if (result.error) throw new Error(result.error.message);
    refresh();
    return { ok: true, message: "Weekly order added." };
  } catch (error) {
    return withError(error);
  }
}

export async function retireWeeklyPlan(form: FormData) {
  const { db, campaign, today } = await requireCampaign();
  const id = String(form.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const result = await db
    .from("weekly_plan_entries")
    .update({ effective_until: today })
    .eq("id", id)
    .eq("campaign_id", campaign.id)
    .is("effective_until", null);
  if (result.error) throw new Error(result.error.message);
  refresh();
}

export async function saveJournal(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign } = await requireCampaign();
    const body = limited(form, "body", 3000);
    const kind = String(form.get("kind") ?? "note");
    if (!body || !["note", "milestone"].includes(kind))
      throw new Error("Enter a note or milestone.");
    const result = await db.from("journal_entries").insert({
      id: String(form.get("new_id")),
      campaign_id: campaign.id,
      local_date: date(form),
      kind,
      body,
    });
    if (result.error) throw new Error(result.error.message);
    refresh();
    return { ok: true, message: "Entry saved." };
  } catch (error) {
    return withError(error);
  }
}

export async function deleteEntry(form: FormData) {
  const { db, campaign } = await requireCampaign();
  const table = String(form.get("table") ?? "");
  const id = String(form.get("id") ?? "");
  if (
    ![
      "runs",
      "strength_entries",
      "training_sessions",
      "journal_entries",
      "long_term_entries",
    ].includes(table) ||
    !/^[0-9a-f-]{36}$/i.test(id)
  )
    return;
  const result = await db
    .from(table)
    .delete()
    .eq("id", id)
    .eq("campaign_id", campaign.id);
  if (result.error) throw new Error(result.error.message);
  refresh();
}

export type ProgramPreview = {
  name: string;
  start_date: string;
  end_date: string;
  weeks: number;
  counts: Record<string, number>;
  sample: Array<{ local_date: string; title: string; prescription: string }>;
  warnings: string[];
};
export type ProgramState = ActionResult & {
  errors?: string[];
  preview?: ProgramPreview;
};

function programSource(form: FormData) {
  const pasted = String(form.get("source") ?? "").trim();
  if (!pasted) throw new Error("Choose a program file or paste its JSON.");
  if (pasted.length > 900_000)
    throw new Error("That program is too large (900 KB maximum).");
  return pasted;
}

function summarize(program: ParsedProgram, warnings: string[]): ProgramPreview {
  const counts: Record<string, number> = { lift: 0, run: 0, recovery: 0 };
  program.workouts.forEach((w) => (counts[w.kind] += 1));
  return {
    name: program.name,
    start_date: program.workouts[0].local_date,
    end_date: program.workouts.at(-1)!.local_date,
    weeks: Math.max(...program.workouts.map((w) => w.week)),
    counts,
    sample: program.workouts.slice(0, 8).map((w) => ({
      local_date: w.local_date,
      title: w.title,
      prescription: w.prescription,
    })),
    warnings,
  };
}

export async function importProgram(
  _state: ProgramState,
  form: FormData,
): Promise<ProgramState> {
  try {
    const { db, campaign, today } = await requireCampaign();
    const source = programSource(form);
    const parsed = parseProgram(source, {
      defaultStart: today,
      campaignEnd: campaign.target_date,
    });
    if (!parsed.ok)
      return {
        ok: false,
        message: "The program has problems. Fix them and preview again.",
        errors: parsed.errors,
      };
    const preview = summarize(parsed.program, parsed.warnings);
    if (form.get("intent") !== "import")
      return { ok: false, message: "", preview };

    const id = String(form.get("new_id") ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Reload and try again.");
    const created = await db.from("programs").insert({
      id,
      campaign_id: campaign.id,
      name: parsed.program.name,
      description: parsed.program.description,
      start_date: parsed.program.start_date,
      training_maxes: parsed.program.training_maxes,
      assistance: parsed.program.assistance,
      source: JSON.parse(source),
    });
    if (created.error?.code === "23505")
      throw new Error("This program was already imported.");
    if (created.error) throw new Error(created.error.message);
    const rows = parsed.program.workouts.map((w) => ({
      ...w,
      campaign_id: campaign.id,
      program_id: id,
    }));
    for (let i = 0; i < rows.length; i += 500) {
      const batch = await db
        .from("planned_workouts")
        .insert(rows.slice(i, i + 500));
      if (batch.error) {
        await db.from("programs").delete().eq("id", id);
        throw new Error(batch.error.message);
      }
    }
    let garmin = "";
    if (rows.some((w) => w.kind === "run")) {
      try {
        const pushed = await pushPlannedRuns(db, campaign);
        if (pushed)
          garmin = ` Sent ${pushed.pushed} upcoming runs to Garmin via Intervals.icu.`;
      } catch (error) {
        garmin = ` Couldn't send runs to Intervals.icu: ${error instanceof Error ? error.message : "unknown error"} Use Sync now in Settings.`;
      }
    }
    refresh();
    revalidatePath("/training/program");
    return {
      ok: true,
      message: `Imported ${rows.length} workouts.${garmin}`,
      preview,
    };
  } catch (error) {
    return withError(error);
  }
}

// Ends a program: future workouts are removed, past ones stay as history.
// Workouts go first so an interrupted end can simply be repeated.
export async function endProgram(form: FormData) {
  const { db, campaign, today } = await requireCampaign();
  const id = String(form.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const removed = await db
    .from("planned_workouts")
    .delete()
    .eq("program_id", id)
    .eq("campaign_id", campaign.id)
    .gte("local_date", today);
  if (removed.error) throw new Error(removed.error.message);
  const ended = await db
    .from("programs")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .eq("campaign_id", campaign.id)
    .is("archived_at", null);
  if (ended.error) throw new Error(ended.error.message);
  try {
    await pushPlannedRuns(db, campaign);
  } catch {
    // Settings → Sync now will catch Intervals.icu up.
  }
  refresh();
  revalidatePath("/training/program");
}

// Training maxes and assistance lists for one program. Changes apply to every
// workout shown from now on, since weights and assistance are resolved live.
export async function saveProgramSettings(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign } = await requireCampaign();
    const id = String(form.get("id") ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Reload and try again.");
    const training_maxes: Record<string, number> = {};
    for (const lift of PROGRAM_LIFTS) {
      const value = optionalNumber(form, `tm_${lift}`, 1, 2000);
      if (value != null) training_maxes[lift] = value;
    }
    const assistance: Record<string, unknown> = {};
    const problems: string[] = [];
    for (const key of form.keys()) {
      if (!key.startsWith("assistance_")) continue;
      const slot = key.slice("assistance_".length);
      if (!slot || slot.length > 40) continue;
      const { targets, errors } = parseAssistanceText(
        String(form.get(key) ?? ""),
      );
      problems.push(...errors.map((e) => `${slot}: ${e}`));
      assistance[slot] = targets;
    }
    if (problems.length) throw new Error(problems.slice(0, 5).join(" "));
    const result = await db
      .from("programs")
      .update({ training_maxes, assistance })
      .eq("id", id)
      .eq("campaign_id", campaign.id)
      .select("id");
    if (result.error) throw new Error(result.error.message);
    if (!result.data?.length) throw new Error("This program is unavailable.");
    refresh();
    revalidatePath("/training/program");
    return { ok: true, message: "Program settings saved." };
  } catch (error) {
    return withError(error);
  }
}

export async function syncStravaNow(): Promise<ActionResult> {
  try {
    const { db, campaign } = await requireCampaign();
    const result = await syncStrava(db, campaign, { force: true });
    if (!result) throw new Error("Strava isn't connected.");
    refresh();
    return {
      ok: true,
      message: result.added
        ? `Imported ${result.added} new run${result.added === 1 ? "" : "s"} from Strava.`
        : "Up to date with Strava.",
    };
  } catch (error) {
    return withError(error);
  }
}

export async function disconnectStravaAction() {
  const { db, campaign } = await requireCampaign();
  await disconnectStrava(db, campaign.id);
  refresh();
}

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function uploadPhoto(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign, user } = await requireCampaign();
    const kind = String(form.get("kind") ?? "progress");
    if (!["progress", "goal"].includes(kind))
      throw new Error("Invalid photo type.");
    const pose = String(form.get("pose") ?? "") || null;
    if (pose && !["front", "side", "back", "other"].includes(pose))
      throw new Error("Choose front, side, back or other.");
    const file = form.get("photo");
    if (!(file instanceof File) || file.size === 0)
      throw new Error("Choose a photo first.");
    if (!PHOTO_TYPES.includes(file.type))
      throw new Error("Photos must be JPEG, PNG or WebP.");
    if (file.size > 3_900_000) throw new Error("That photo is too large.");
    const extension =
      file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
          ? "webp"
          : "jpg";
    const storage_path = `${user.id}/${kind}/${crypto.randomUUID()}.${extension}`;
    const stored = await db.storage
      .from("photos")
      .upload(storage_path, file, { contentType: file.type, upsert: false });
    if (stored.error) throw new Error(stored.error.message);
    const previousGoals =
      kind === "goal"
        ? ((
            await db
              .from("photos")
              .select("id,storage_path")
              .eq("campaign_id", campaign.id)
              .eq("kind", "goal")
          ).data ?? [])
        : [];
    const saved = await db.from("photos").insert({
      campaign_id: campaign.id,
      kind,
      local_date: date(form),
      pose: kind === "goal" ? null : pose,
      storage_path,
      notes: limited(form, "notes", 500),
    });
    if (saved.error) {
      await db.storage.from("photos").remove([storage_path]);
      throw new Error(saved.error.message);
    }
    // One goal photo at a time: the new one replaces the old.
    if (previousGoals.length) {
      await db
        .from("photos")
        .delete()
        .in(
          "id",
          previousGoals.map((p) => p.id),
        );
      await db.storage
        .from("photos")
        .remove(previousGoals.map((p) => p.storage_path));
    }
    revalidatePath("/objectives/photos");
    return {
      ok: true,
      message: kind === "goal" ? "Goal photo saved." : "Progress photo saved.",
    };
  } catch (error) {
    return withError(error);
  }
}

export async function deletePhoto(form: FormData) {
  const { db, campaign } = await requireCampaign();
  const id = String(form.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const removed = await db
    .from("photos")
    .delete()
    .eq("id", id)
    .eq("campaign_id", campaign.id)
    .select("storage_path");
  if (removed.error) throw new Error(removed.error.message);
  const paths = (removed.data ?? []).map((p) => p.storage_path);
  if (paths.length) await db.storage.from("photos").remove(paths);
  revalidatePath("/objectives/photos");
}

export async function saveIntervalsKey(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign } = await requireCampaign();
    const key = String(form.get("api_key") ?? "").trim();
    if (key.length < 10 || key.length > 200 || /\s/.test(key))
      throw new Error("Paste the API key from Intervals.icu settings.");
    await connectIntervals(db, campaign.id, key);
    const pushed = await pushPlannedRuns(db, campaign);
    const pulled = await pullRuns(db, campaign, { force: true });
    refresh();
    return {
      ok: true,
      message: `Connected. Sent ${pushed?.pushed ?? 0} upcoming runs; imported ${pulled?.added ?? 0} completed runs.`,
    };
  } catch (error) {
    return withError(error);
  }
}

export async function syncIntervalsNow(): Promise<ActionResult> {
  try {
    const { db, campaign } = await requireCampaign();
    const pushed = await pushPlannedRuns(db, campaign);
    if (!pushed) throw new Error("Intervals.icu isn't connected.");
    const pulled = await pullRuns(db, campaign, { force: true });
    refresh();
    return {
      ok: true,
      message: `Sent ${pushed.pushed} upcoming runs${pushed.removed ? ` (removed ${pushed.removed} old)` : ""}; imported ${pulled?.added ?? 0} completed runs.`,
    };
  } catch (error) {
    return withError(error);
  }
}

export async function disconnectIntervalsAction() {
  const { db, campaign } = await requireCampaign();
  await disconnectIntervals(db, campaign.id);
  refresh();
}

function goalFields(form: FormData) {
  const label = limited(form, "label", 80);
  if (!label) throw new Error("Give the goal a name.");
  const kind = String(form.get("kind") ?? "check");
  if (!["check", "at_least", "at_most", "rating"].includes(kind))
    throw new Error("Choose how the goal is measured.");
  let target: number | null = null;
  if (kind === "rating") {
    target = optionalNumber(form, "target", 1, 10);
    if (target != null && !Number.isInteger(target))
      throw new Error("A rating target is a whole number from 1 to 10.");
  } else if (kind !== "check")
    target = requiredNumber(form, "target", 0.01, 1_000_000);
  const unit =
    kind === "at_least" || kind === "at_most" ? limited(form, "unit", 20) : "";
  return { label, kind, target, unit };
}

async function activeGoal(
  db: Awaited<ReturnType<typeof createClient>>,
  campaignId: string,
  goalKey: string,
) {
  if (!/^[0-9a-f-]{36}$/i.test(goalKey))
    throw new Error("Reload and try again.");
  const { data, error } = await db
    .from("daily_goals")
    .select("*")
    .eq("campaign_id", campaignId)
    .eq("goal_key", goalKey)
    .is("effective_until", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("That goal has changed. Reload and try again.");
  return data;
}

export async function addGoal(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign, today } = await requireCampaign();
    const fields = goalFields(form);
    const last = await db
      .from("daily_goals")
      .select("position")
      .eq("campaign_id", campaign.id)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    const result = await db.from("daily_goals").insert({
      ...fields,
      campaign_id: campaign.id,
      goal_key: crypto.randomUUID(),
      position: (last.data?.position ?? 0) + 1,
      effective_from: today,
    });
    if (result.error) throw new Error(result.error.message);
    refresh();
    return { ok: true, message: "Goal added. It counts from today." };
  } catch (error) {
    return withError(error);
  }
}

// Edits apply from today: a goal that started earlier ends today and a new
// version takes over, so past days keep the goal they were scored against.
export async function updateGoal(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign, today } = await requireCampaign();
    const fields = goalFields(form);
    const current = await activeGoal(
      db,
      campaign.id,
      String(form.get("goal_key") ?? ""),
    );
    if (current.effective_from >= today) {
      const result = await db
        .from("daily_goals")
        .update(fields)
        .eq("id", current.id);
      if (result.error) throw new Error(result.error.message);
    } else {
      const ended = await db
        .from("daily_goals")
        .update({ effective_until: today })
        .eq("id", current.id)
        .is("effective_until", null);
      if (ended.error) throw new Error(ended.error.message);
      const result = await db.from("daily_goals").insert({
        ...fields,
        campaign_id: campaign.id,
        goal_key: current.goal_key,
        position: current.position,
        effective_from: today,
      });
      if (result.error) throw new Error(result.error.message);
    }
    refresh();
    return { ok: true, message: "Goal updated from today." };
  } catch (error) {
    return withError(error);
  }
}

export async function retireGoal(form: FormData) {
  const { db, campaign, today } = await requireCampaign();
  const current = await activeGoal(
    db,
    campaign.id,
    String(form.get("goal_key") ?? ""),
  );
  const result =
    current.effective_from >= today
      ? await db.from("daily_goals").delete().eq("id", current.id)
      : await db
          .from("daily_goals")
          .update({ effective_until: today })
          .eq("id", current.id);
  if (result.error) throw new Error(result.error.message);
  refresh();
}

// Built-in goals change by writing a version dated today that carries the
// current settings forward with the change applied.
async function writeBuiltin(
  key: string,
  change: (current: {
    label: string | null;
    threshold: number | null;
    active: boolean;
  }) => {
    label: string | null;
    threshold: number | null;
    active: boolean;
  },
) {
  const { db, campaign, today } = await requireCampaign();
  if (!BUILTIN_GOALS[key]) throw new Error("Unknown goal.");
  const versions = await getOrders(campaign.id, db);
  const current = ordersForDate(versions, today, true).find(
    (o) => o.key === key,
  )!;
  const latest = versions
    .filter((v) => v.order_key === key && v.effective_from <= today)
    .sort((x, y) => y.effective_from.localeCompare(x.effective_from))[0];
  const next = change({
    label: latest?.label ?? null,
    threshold: current.threshold,
    active: current.active,
  });
  const result = await db.from("daily_order_versions").upsert(
    {
      campaign_id: campaign.id,
      order_key: key,
      effective_from: today,
      label: next.label,
      threshold: BUILTIN_GOALS[key].kind === "check" ? null : next.threshold,
      active: next.active,
    },
    { onConflict: "campaign_id,order_key,effective_from" },
  );
  if (result.error) throw new Error(result.error.message);
  refresh();
}

export async function saveBuiltinGoal(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const key = String(form.get("key") ?? "");
    const spec = BUILTIN_GOALS[key];
    if (!spec) throw new Error("Unknown goal.");
    const name = limited(form, "label", 80);
    if (!name) throw new Error("Give the goal a name.");
    const threshold =
      spec.kind === "check"
        ? null
        : requiredNumber(form, "target", 0.01, 1_000_000);
    await writeBuiltin(key, (current) => ({
      ...current,
      label: name === spec.name ? null : name,
      threshold,
    }));
    return { ok: true, message: "Goal updated from today." };
  } catch (error) {
    return withError(error);
  }
}

export async function setBuiltinGoalActive(form: FormData) {
  const active = form.get("active") === "true";
  await writeBuiltin(String(form.get("key") ?? ""), (current) => ({
    ...current,
    active,
  }));
}

// A personal key for the Apple Health Shortcut. Only its hash is stored, so
// the key is shown once; creating a new one replaces the old.
export async function createHealthKey(): Promise<
  ActionResult & { key?: string }
> {
  try {
    const { db, campaign } = await requireCampaign();
    const { createHash, randomBytes } = await import("node:crypto");
    const key = `chq_${randomBytes(24).toString("base64url")}`;
    const result = await db.from("ingest_tokens").upsert({
      campaign_id: campaign.id,
      token_hash: createHash("sha256").update(key).digest("hex"),
      created_at: new Date().toISOString(),
      last_used_at: null,
    });
    if (result.error) throw new Error(result.error.message);
    revalidatePath("/settings");
    return {
      ok: true,
      message: "New key created. Copy it now; it won't be shown again.",
      key,
    };
  } catch (error) {
    return withError(error);
  }
}

export async function revokeHealthKey() {
  const { db, campaign } = await requireCampaign();
  const result = await db
    .from("ingest_tokens")
    .delete()
    .eq("campaign_id", campaign.id);
  if (result.error) throw new Error(result.error.message);
  revalidatePath("/settings");
}

// Long-term cumulative goals (e.g. 500 hours worked by October 4).
export async function saveLongTermGoal(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign } = await requireCampaign();
    const name = limited(form, "name", 80);
    const unit = limited(form, "unit", 20).toLowerCase();
    if (!name) throw new Error("Name the goal.");
    if (!unit) throw new Error("Give the unit, like hours or pages.");
    const target = requiredNumber(form, "target", 0.01, 99999);
    const start = date(form, "start_date");
    const end = date(form, "target_date");
    if (end <= start)
      throw new Error("The target date must be after the start date.");
    const record = {
      name,
      unit,
      target,
      start_date: start,
      target_date: end,
    };
    const id = String(form.get("id") ?? "");
    const revision = Number(form.get("revision") ?? 0);
    if (id) {
      const result = await db
        .from("long_term_goals")
        .update({ ...record, revision: revision + 1 })
        .eq("id", id)
        .eq("campaign_id", campaign.id)
        .eq("revision", revision)
        .select("id");
      if (result.error) throw new Error(result.error.message);
      if (!result.data?.length)
        throw new Error(
          "This goal changed on another device. Reload before saving.",
        );
    } else {
      // The Shortcut names a goal by this key, so keep it short and stable.
      const base =
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 32) || "goal";
      const taken = await db
        .from("long_term_goals")
        .select("goal_key")
        .eq("campaign_id", campaign.id);
      if (taken.error) throw new Error(taken.error.message);
      const keys = new Set((taken.data ?? []).map((g) => g.goal_key));
      let key = base;
      for (let n = 2; keys.has(key); n++) key = `${base}-${n}`;
      const result = await db
        .from("long_term_goals")
        .insert({ campaign_id: campaign.id, goal_key: key, ...record });
      if (result.error) throw new Error(result.error.message);
    }
    refresh();
    return { ok: true, message: "Goal saved." };
  } catch (error) {
    return withError(error);
  }
}

export async function retireLongTermGoal(form: FormData) {
  const { db, campaign } = await requireCampaign();
  const result = await db
    .from("long_term_goals")
    .update({ active: false })
    .eq("id", String(form.get("id") ?? ""))
    .eq("campaign_id", campaign.id);
  if (result.error) throw new Error(result.error.message);
  refresh();
}

export async function saveLongTermEntry(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { db, campaign } = await requireCampaign();
    const goalId = String(form.get("goal_id") ?? "");
    const goal = await db
      .from("long_term_goals")
      .select("unit,start_date,target_date")
      .eq("id", goalId)
      .eq("campaign_id", campaign.id)
      .maybeSingle();
    if (goal.error) throw new Error(goal.error.message);
    if (!goal.data) throw new Error("That goal no longer exists.");
    const day = date(form);
    if (day < goal.data.start_date || day > goal.data.target_date)
      throw new Error("Choose a date between the goal's start and target.");
    // Hour goals take hours and minutes, either of which may be blank.
    const amount =
      goal.data.unit === "hours"
        ? (optionalNumber(form, "amount", 0, 99999) ?? 0) +
          (optionalNumber(form, "minutes", 0, 999) ?? 0) / 60
        : requiredNumber(form, "amount", 0.001, 99999);
    if (!(amount > 0)) throw new Error("Enter how much to add.");
    const result = await db.from("long_term_entries").insert({
      id: String(form.get("new_id")),
      campaign_id: campaign.id,
      goal_id: goalId,
      local_date: day,
      amount: Math.round(amount * 1000) / 1000,
      note: limited(form, "note", 500),
    });
    if (result.error) throw new Error(result.error.message);
    refresh();
    return { ok: true, message: "Added." };
  } catch (error) {
    return withError(error);
  }
}
