"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  retireLongTermGoal,
  saveLongTermEntry,
  saveLongTermGoal,
} from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";
import { WriteButton } from "@/components/demo-lock";

export function LongTermEntryForm({
  goalId,
  unit,
  today,
}: {
  goalId: string;
  unit: string;
  today: string;
}) {
  const [state, action] = useActionState(saveLongTermEntry, initialActionState);
  const form = useRef<HTMLFormElement>(null);
  const [newId] = useState(() => crypto.randomUUID());
  useEffect(() => {
    if (!state.ok) return;
    form.current?.reset();
    const field = form.current?.elements.namedItem(
      "new_id",
    ) as HTMLInputElement | null;
    if (field) field.value = crypto.randomUUID();
  }, [state]);
  const hours = unit === "hours";
  return (
    <form ref={form} action={action} className="panel panel-gold">
      <input type="hidden" name="goal_id" value={goalId} />
      <input type="hidden" name="new_id" defaultValue={newId} />
      <div className="field-grid">
        <label className="field">
          <span>Date</span>
          <input type="date" name="date" defaultValue={today} required />
        </label>
        <label className="field">
          <span>{hours ? "Hours" : `Amount / ${unit}`}</span>
          <input
            name="amount"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            required={!hours}
          />
        </label>
        {hours && (
          <label className="field">
            <span>Minutes</span>
            <input
              name="minutes"
              type="number"
              inputMode="numeric"
              step="any"
              min="0"
            />
          </label>
        )}
        <label className="field">
          <span>Note</span>
          <input name="note" maxLength={500} />
        </label>
      </div>
      <FormStatus state={state} label="Add" />
    </form>
  );
}

export function LongTermGoalForm({
  current,
  defaults,
}: {
  current?: {
    id: string;
    name: string;
    unit: string;
    target: number;
    start_date: string;
    target_date: string;
    revision: number;
  };
  defaults: { start_date: string; target_date: string };
}) {
  const [state, action] = useActionState(saveLongTermGoal, initialActionState);
  return (
    <form action={action} className="panel">
      <input type="hidden" name="id" value={current?.id ?? ""} />
      <input type="hidden" name="revision" value={current?.revision ?? 0} />
      <div className="field-grid">
        <label className="field">
          <span>Goal</span>
          <input
            name="name"
            required
            maxLength={80}
            placeholder="Hours worked"
            defaultValue={current?.name ?? ""}
          />
        </label>
        <label className="field">
          <span>Unit</span>
          <input
            name="unit"
            required
            maxLength={20}
            placeholder="hours"
            defaultValue={current?.unit ?? ""}
          />
        </label>
        <label className="field">
          <span>Target</span>
          <input
            name="target"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            required
            defaultValue={current?.target ?? ""}
          />
        </label>
        <label className="field">
          <span>Start</span>
          <input
            name="start_date"
            type="date"
            required
            defaultValue={current?.start_date ?? defaults.start_date}
          />
        </label>
        <label className="field">
          <span>Target date</span>
          <input
            name="target_date"
            type="date"
            required
            defaultValue={current?.target_date ?? defaults.target_date}
          />
        </label>
      </div>
      <FormStatus state={state} label={current ? "Save goal" : "Add goal"} />
    </form>
  );
}

export function RetireLongTermGoal({ id, name }: { id: string; name: string }) {
  return (
    <form
      action={retireLongTermGoal}
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Remove "${name}"? It disappears from Today; its entries are kept.`,
          )
        )
          event.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <WriteButton className="button button-secondary">Remove goal</WriteButton>
    </form>
  );
}
