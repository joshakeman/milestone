"use client";
import { useActionState, useState } from "react";
import { addGoal, retireGoal, updateGoal } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";
import type { Goal } from "@/lib/domain";

function GoalFields({ goal }: { goal?: Goal }) {
  const [kind, setKind] = useState(goal?.kind ?? "check");
  return (
    <div className="field-grid">
      <label className="field">
        <span>Goal</span>
        <input
          name="label"
          required
          maxLength={80}
          defaultValue={goal?.label}
          placeholder="e.g. Water, Steps, Read"
        />
      </label>
      <label className="field">
        <span>Measured as</span>
        <select
          name="kind"
          value={kind}
          onChange={(event) => setKind(event.target.value as Goal["kind"])}
        >
          <option value="check">Yes / no</option>
          <option value="at_least">At least a number</option>
          <option value="at_most">At most a number</option>
        </select>
      </label>
      {kind !== "check" && (
        <>
          <label className="field">
            <span>Target</span>
            <input
              name="target"
              type="number"
              inputMode="decimal"
              step="any"
              min="0.01"
              required
              defaultValue={goal?.target ?? ""}
            />
          </label>
          <label className="field">
            <span>Unit / optional</span>
            <input
              name="unit"
              maxLength={20}
              defaultValue={goal?.unit}
              placeholder="oz, steps, pages"
            />
          </label>
        </>
      )}
    </div>
  );
}

function EditGoal({ goal, label }: { goal: Goal; label: string }) {
  const [state, action] = useActionState(updateGoal, initialActionState);
  return (
    <details className="goal-row">
      <summary>{label}</summary>
      <form action={action}>
        <input type="hidden" name="goal_key" value={goal.goal_key} />
        <GoalFields goal={goal} />
        <FormStatus state={state} label="Save goal" />
      </form>
      <form
        action={retireGoal}
        onSubmit={(event) => {
          if (!window.confirm(`Stop tracking "${goal.label}" from today?`))
            event.preventDefault();
        }}
      >
        <input type="hidden" name="goal_key" value={goal.goal_key} />
        <button className="button button-secondary">Remove goal</button>
      </form>
    </details>
  );
}

export function GoalsEditor({
  goals,
}: {
  goals: Array<{ goal: Goal; label: string }>;
}) {
  const [state, action] = useActionState(addGoal, initialActionState);
  return (
    <div className="panel">
      <p className="deck">
        Your own goals, tracked alongside the orders above. Changes count from
        today; past days keep the goals that applied then.
      </p>
      {goals.length ? (
        goals.map(({ goal, label }) => (
          <EditGoal key={goal.goal_key} goal={goal} label={label} />
        ))
      ) : (
        <p className="subtle">No custom goals yet.</p>
      )}
      <form action={action} className="form-section">
        <h3>Add a goal</h3>
        <GoalFields />
        <FormStatus state={state} label="Add goal" />
      </form>
    </div>
  );
}
