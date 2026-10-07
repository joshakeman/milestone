"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  saveJournal,
  saveRun,
  saveSession,
  saveStrength,
  type ActionResult,
} from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";

type Existing = Record<string, string | number | null> | null;
function Hidden({
  date,
  current,
  newId,
  withDate = true,
}: {
  date: string;
  current: Existing;
  newId: string;
  withDate?: boolean;
}) {
  return (
    <>
      {withDate && (
        <input type="hidden" name="date" value={current?.local_date ?? date} />
      )}
      <input type="hidden" name="id" value={current?.id ?? ""} />
      <input type="hidden" name="revision" value={current?.revision ?? 0} />
      <input type="hidden" name="new_id" defaultValue={newId} />
    </>
  );
}
function useNewId(state: ActionResult, editing: boolean) {
  const [id] = useState(() => crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !editing) {
      form.current?.reset();
      const field = form.current?.elements.namedItem(
        "new_id",
      ) as HTMLInputElement | null;
      if (field) field.value = crypto.randomUUID();
    }
  }, [state, editing]);
  return { id, form };
}

export function RunForm({
  date,
  current = null,
}: {
  date: string;
  current?: Existing;
}) {
  const [state, action] = useActionState(saveRun, initialActionState);
  const { id: newId, form } = useNewId(state, Boolean(current));
  return (
    <form ref={form} action={action} className="panel panel-gold">
      <Hidden date={date} current={current} newId={newId} />
      <div className="field-grid">
        <label className="field">
          <span>Date</span>
          <input
            type="date"
            name="display_date"
            value={current?.local_date ?? date}
            disabled
          />
        </label>
        <label className="field">
          <span>Run type</span>
          <select name="kind" defaultValue={current?.kind ?? "easy"}>
            <option value="easy">Easy</option>
            <option value="long">Long</option>
            <option value="tempo">Tempo</option>
            <option value="interval">Intervals</option>
            <option value="race">Race</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="field">
          <span>Distance / miles</span>
          <input
            name="distance_miles"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            defaultValue={
              current?.distance_m
                ? (Number(current.distance_m) / 1609.344).toFixed(2)
                : ""
            }
          />
        </label>
        <label className="field">
          <span>Duration / minutes</span>
          <input
            name="duration_minutes"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            defaultValue={
              current?.duration_seconds
                ? (Number(current.duration_seconds) / 60).toFixed(2)
                : ""
            }
          />
        </label>
        <label className="field">
          <span>Benchmark</span>
          <select name="benchmark" defaultValue={current?.benchmark ?? ""}>
            <option value="">Regular run</option>
            <option value="5k">Measured 5K effort</option>
            {current?.benchmark === "10k" && (
              <option value="10k">10K race</option>
            )}
          </select>
          <small>Duration must cover the benchmark effort itself.</small>
        </label>
      </div>
      <div className="form-section">
        <label className="field">
          <span>Run notes</span>
          <textarea
            name="notes"
            maxLength={3000}
            defaultValue={current?.notes ?? ""}
          />
        </label>
      </div>
      <FormStatus state={state} label={current ? "Update run" : "Log run"} />
    </form>
  );
}

export function StrengthForm({
  date,
  current = null,
}: {
  date: string;
  current?: Existing;
}) {
  const [state, action] = useActionState(saveStrength, initialActionState);
  const { id: newId, form } = useNewId(state, Boolean(current));
  return (
    <form ref={form} action={action} className="panel panel-gold">
      <Hidden date={date} current={current} newId={newId} />
      <div className="field-grid">
        <label className="field">
          <span>Lift</span>
          <select name="lift" defaultValue={current?.lift ?? "bench"}>
            <option value="bench">Bench press</option>
            <option value="ohp">Overhead press</option>
            <option value="squat">Squat</option>
            <option value="deadlift">Deadlift</option>
          </select>
        </label>
        <label className="field">
          <span>Benchmark / lb</span>
          <input
            type="number"
            name="benchmark_lb"
            inputMode="decimal"
            step="0.5"
            min="1"
            required
            defaultValue={current?.benchmark_lb ?? ""}
          />
        </label>
        <label className="field">
          <span>Measurement</span>
          <select name="basis" defaultValue={current?.basis ?? "estimated"}>
            <option value="estimated">Estimated one-rep max</option>
            <option value="tested">Tested one-rep max</option>
          </select>
        </label>
      </div>
      <div className="form-section">
        <label className="field">
          <span>Context / optional</span>
          <textarea
            name="notes"
            maxLength={3000}
            defaultValue={current?.notes ?? ""}
            placeholder="For example: 185 × 5, smooth reps"
          />
        </label>
      </div>
      <FormStatus
        state={state}
        label={current ? "Update benchmark" : "Record benchmark"}
      />
    </form>
  );
}

type Exercise = {
  exercise: string;
  sets: number;
  reps: number;
  weight_lb: number;
};
export function SessionForm({
  date,
  current = null,
  template,
  exercises = [],
  workout = null,
  today,
}: {
  date: string;
  current?: Existing;
  template?: {
    id: string;
    kind: string;
    title: string;
    prescription: string;
  } | null;
  exercises?: Exercise[];
  today?: string;
  workout?: {
    id: string;
    kind: string;
    title: string;
    prescription: string;
  } | null;
}) {
  const [state, action] = useActionState(saveSession, initialActionState);
  const { id: newId, form } = useNewId(state, Boolean(current));
  const plan = template ?? workout;
  const [kind, setKind] = useState(current?.kind ?? plan?.kind ?? "lift");
  const [rows, setRows] = useState<Exercise[]>(exercises);
  return (
    <form ref={form} action={action} className="panel panel-gold">
      <Hidden date={date} current={current} newId={newId} withDate={false} />
      <input
        type="hidden"
        name="source_plan_id"
        value={current?.source_plan_id ?? template?.id ?? ""}
      />
      <input
        type="hidden"
        name="planned_workout_id"
        value={current?.planned_workout_id ?? workout?.id ?? ""}
      />
      <label className="field">
        <span>Date done</span>
        <input
          type="date"
          name="date"
          required
          defaultValue={String(current?.local_date ?? date)}
          max={today}
        />
        {plan && !current && (
          <small>
            Planned for this date. Change it if you did it on another day.
          </small>
        )}
      </label>
      <div className="field-grid">
        <label className="field">
          <span>Session</span>
          <select
            name="kind"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            <option value="lift">Lift</option>
            <option value="run">Run</option>
            <option value="recovery">Recovery</option>
          </select>
        </label>
        <label className="field">
          <span>Title</span>
          <input
            name="title"
            maxLength={100}
            required
            defaultValue={current?.title ?? plan?.title ?? ""}
            placeholder="e.g. Lower body A"
          />
        </label>
      </div>
      <div className="form-section">
        <label className="field">
          <span>Planned work</span>
          <textarea
            name="prescription"
            maxLength={2000}
            defaultValue={current?.prescription ?? plan?.prescription ?? ""}
            placeholder="e.g. Squat 3 × 5; easy run 3 miles"
          />
        </label>
      </div>
      <div className="form-section">
        <div className="field-grid">
          <label className="field">
            <span>Outcome</span>
            <select
              name="outcome"
              defaultValue={current?.outcome ?? (plan ? "completed" : "")}
            >
              <option value="">Planned / pending</option>
              <option value="completed">Completed</option>
              <option value="partial">Partial</option>
              <option value="modified">Modified</option>
              <option value="missed">Missed</option>
            </select>
          </label>
          <label className="field">
            <span>What actually happened?</span>
            <textarea
              name="actual_notes"
              maxLength={2000}
              defaultValue={current?.actual_notes ?? ""}
              placeholder="Observations or changes to the plan"
            />
          </label>
        </div>
      </div>
      {kind === "lift" && (
        <div className="form-section">
          <h3>Performed exercises</h3>
          <p className="subtle">
            Optional. Record each exercise as a group of matching sets; use
            separate rows for different weights or reps.
          </p>
          {rows.map((row, index) => (
            <div key={index} className="exercise-row">
              <label className="field">
                <span>Exercise</span>
                <input
                  name="exercise"
                  defaultValue={row.exercise}
                  maxLength={100}
                  placeholder="Squat"
                />
              </label>
              <label className="field">
                <span>Sets</span>
                <input
                  name="sets"
                  type="number"
                  min="1"
                  max="30"
                  defaultValue={row.sets || ""}
                />
              </label>
              <label className="field">
                <span>Reps</span>
                <input
                  name="reps"
                  type="number"
                  min="0"
                  max="100"
                  defaultValue={row.reps || ""}
                />
              </label>
              <label className="field">
                <span>Weight / lb</span>
                <input
                  name="weight"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  defaultValue={row.weight_lb || ""}
                />
              </label>
              <button
                type="button"
                className="button button-secondary"
                onClick={() =>
                  setRows((all) => all.filter((_, i) => i !== index))
                }
                aria-label={`Remove exercise ${index + 1}`}
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            className="button button-secondary"
            onClick={() =>
              setRows((all) => [
                ...all,
                { exercise: "", sets: 0, reps: 0, weight_lb: 0 },
              ])
            }
          >
            + Add exercise
          </button>
        </div>
      )}
      <FormStatus
        state={state}
        label={current ? "Update session" : "Add session"}
      />
    </form>
  );
}

export function JournalForm({ date }: { date: string }) {
  const [state, action] = useActionState(saveJournal, initialActionState);
  const { id: newId, form } = useNewId(state, false);
  return (
    <form ref={form} action={action} className="panel">
      <Hidden date={date} current={null} newId={newId} />
      <div className="field-grid">
        <label className="field">
          <span>Entry type</span>
          <select name="kind">
            <option value="note">Field note</option>
            <option value="milestone">Milestone</option>
          </select>
        </label>
      </div>
      <div className="form-section">
        <label className="field">
          <span>Entry</span>
          <textarea
            name="body"
            maxLength={3000}
            required
            placeholder="Record a useful observation or mark a milestone."
          />
        </label>
      </div>
      <FormStatus state={state} label="Add to campaign log" />
    </form>
  );
}
