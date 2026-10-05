"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { saveWeeklyPlan } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";

export function WeeklyPlanForm() {
  const [state, action] = useActionState(saveWeeklyPlan, initialActionState);
  const [id] = useState(() => crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      form.current?.reset();
      const field = form.current?.elements.namedItem(
        "new_id",
      ) as HTMLInputElement | null;
      if (field) field.value = crypto.randomUUID();
    }
  }, [state]);
  return (
    <form ref={form} action={action} className="panel">
      <input type="hidden" name="new_id" defaultValue={id} />
      <div className="field-grid">
        <label className="field">
          <span>Every</span>
          <select name="weekday">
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
          <select name="kind">
            <option value="lift">Lift</option>
            <option value="run">Run</option>
            <option value="recovery">Recovery</option>
          </select>
        </label>
        <label className="field">
          <span>Session title</span>
          <input
            name="title"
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
            maxLength={2000}
            placeholder="e.g. Bench 3 × 5, OHP 3 × 8"
          />
        </label>
      </div>
      <FormStatus state={state} label="Add weekly order" />
    </form>
  );
}
