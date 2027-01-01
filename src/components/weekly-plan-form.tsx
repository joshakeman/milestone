"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { saveWeeklyPlan } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";

export type WeeklyPlan = {
  id: string;
  weekday: number;
  kind: string;
  title: string;
  prescription: string;
};

export function WeeklyPlanForm({ plan }: { plan?: WeeklyPlan }) {
  const [state, action] = useActionState(saveWeeklyPlan, initialActionState);
  const [id] = useState(() => crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !plan) {
      form.current?.reset();
      const field = form.current?.elements.namedItem(
        "new_id",
      ) as HTMLInputElement | null;
      if (field) field.value = crypto.randomUUID();
    }
  }, [state, plan]);
  return (
    <form ref={form} action={action} className="panel">
      <input type="hidden" name="new_id" defaultValue={id} />
      {plan && <input type="hidden" name="id" value={plan.id} />}
      <div className="field-grid">
        <label className="field">
          <span>Every</span>
          <select name="weekday" defaultValue={plan?.weekday ?? 1}>
            <option value="1">Monday</option>
            <option value="2">Tuesday</option>
            <option value="3">Wednesday</option>
            <option value="4">Thursday</option>
            <option value="5">Friday</option>
            <option value="6">Saturday</option>
            <option value="0">Sunday</option>
          </select>
        </label>
        <label className="field">
          <span>Type</span>
          <select name="kind" defaultValue={plan?.kind ?? "lift"}>
            <option value="lift">Lift</option>
            <option value="run">Run</option>
            <option value="recovery">Recovery</option>
          </select>
        </label>
        <label className="field">
          <span>Session title</span>
          <input
            name="title"
            defaultValue={plan?.title}
            required
            maxLength={100}
            placeholder="e.g. Upper body A"
          />
        </label>
      </div>
      <div className="form-section">
        <label className="field">
          <span>Planned work</span>
          <textarea
            name="prescription"
            defaultValue={plan?.prescription}
            maxLength={2000}
            placeholder="e.g. Bench 3 × 5, OHP 3 × 8"
          />
        </label>
      </div>
      <FormStatus
        state={state}
        label={plan ? "Save weekly workout" : "Add weekly workout"}
      />
      {plan && (
        <p className="subtle">
          <a href="/training#weekly-orders">Cancel editing</a>
        </p>
      )}
    </form>
  );
}
