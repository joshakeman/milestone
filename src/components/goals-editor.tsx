"use client";
import { useActionState, useState } from "react";
import {
  addGoal,
  retireGoal,
  saveBuiltinGoal,
  setBuiltinGoalActive,
  updateGoal,
} from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";
import type { GoalKind } from "@/lib/domain";
import { WriteButton } from "@/components/demo-lock";

export type EditableGoal = {
  key: string;
  builtin: boolean;
  name: string;
  label: string;
  kind: GoalKind;
  target: number | null;
  unit: string;
  active: boolean;
};

const MEASURE: Record<GoalKind, string> = {
  check: "Yes / no",
  at_least: "At least a number",
  at_most: "At most a number",
  rating: "1–10 rating",
};

function GoalFields({ goal }: { goal?: EditableGoal }) {
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? "check");
  const fixed = goal?.builtin;
  return (
    <div className="field-grid">
      <label className="field">
        <span>Goal</span>
        <input
          name="label"
          required
          maxLength={80}
          defaultValue={goal?.name}
          placeholder="e.g. Water, Steps, Read"
        />
      </label>
      <label className="field">
        <span>Measured as</span>
        {fixed ? (
          <input value={MEASURE[kind]} disabled readOnly />
        ) : (
          <select
            name="kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as GoalKind)}
          >
            {Object.entries(MEASURE).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
      </label>
      {kind === "rating" && (
        <label className="field">
          <span>Counts as met at / optional</span>
          <input
            name="target"
            type="number"
            inputMode="numeric"
            step="1"
            min="1"
            max="10"
            defaultValue={goal?.target ?? ""}
            placeholder="Leave blank to just track it"
          />
        </label>
      )}
      {(kind === "at_least" || kind === "at_most") && (
        <>
          <label className="field">
            <span>Target{goal?.unit ? ` / ${goal.unit}` : ""}</span>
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
          {!fixed && (
            <label className="field">
              <span>Unit / optional</span>
              <input
                name="unit"
                maxLength={20}
                defaultValue={goal?.unit}
                placeholder="oz, steps, pages"
              />
            </label>
          )}
        </>
      )}
    </div>
  );
}

function GoalRow({ goal }: { goal: EditableGoal }) {
  const [state, action] = useActionState(
    goal.builtin ? saveBuiltinGoal : updateGoal,
    initialActionState,
  );
  const confirmDrop = (event: React.FormEvent) => {
    if (!window.confirm(`Drop "${goal.label}" from today? Past days keep it.`))
      event.preventDefault();
  };
  return (
    <details className="goal-row">
      <summary>{goal.label}</summary>
      <form action={action}>
        <input
          type="hidden"
          name={goal.builtin ? "key" : "goal_key"}
          value={goal.key}
        />
        <GoalFields goal={goal} />
        <FormStatus state={state} label="Save goal" />
      </form>
      {goal.builtin ? (
        <form action={setBuiltinGoalActive} onSubmit={confirmDrop}>
          <input type="hidden" name="key" value={goal.key} />
          <input type="hidden" name="active" value="false" />
          <WriteButton className="button button-secondary">
            Drop goal
          </WriteButton>
        </form>
      ) : (
        <form action={retireGoal} onSubmit={confirmDrop}>
          <input type="hidden" name="goal_key" value={goal.key} />
          <WriteButton className="button button-secondary">
            Drop goal
          </WriteButton>
        </form>
      )}
    </details>
  );
}

export function GoalsEditor({
  goals,
  dropped,
}: {
  goals: EditableGoal[];
  dropped: EditableGoal[];
}) {
  const [state, action] = useActionState(addGoal, initialActionState);
  return (
    <div className="panel panel-gold">
      <p className="deck">
        Every goal counts toward the day on your grid. Tap one to rename,
        re-target or drop it. Changes count from today; past days keep the goals
        they had.
      </p>
      {goals.map((goal) => (
        <GoalRow key={goal.key} goal={goal} />
      ))}
      {dropped.length > 0 && (
        <div className="form-section">
          <h3>Dropped</h3>
          {dropped.map((goal) => (
            <form
              key={goal.key}
              action={setBuiltinGoalActive}
              className="goal-dropped"
            >
              <input type="hidden" name="key" value={goal.key} />
              <input type="hidden" name="active" value="true" />
              <span>{goal.label}</span>
              <WriteButton className="button button-secondary">
                Restore
              </WriteButton>
            </form>
          ))}
        </div>
      )}
      <form action={action} className="form-section">
        <h3>Add a goal</h3>
        <GoalFields />
        <FormStatus state={state} label="Add goal" />
      </form>
    </div>
  );
}
