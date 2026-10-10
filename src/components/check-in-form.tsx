"use client";
import { useActionState, useEffect, useRef } from "react";
import { saveCheckin } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";
import { StreakBadge } from "@/components/goal-list";
import type { Checkin, Order } from "@/lib/domain";

function Choice({
  name,
  value,
  label,
  current,
}: {
  name: string;
  value: string;
  label: string;
  current: string;
}) {
  return (
    <label>
      <input
        name={name}
        type="radio"
        value={value}
        defaultChecked={value === current}
      />
      {label}
    </label>
  );
}

export function CheckInForm({
  date,
  current,
  goals = [],
  dropped = [],
  streaks = {},
}: {
  date: string;
  current: Checkin | null;
  goals?: Order[];
  dropped?: string[];
  streaks?: Record<string, number>;
}) {
  // Weight and training stay: the weight trend and training log use them.
  const show = (key: string) => !dropped.includes(key);
  const [state, action] = useActionState(saveCheckin, initialActionState);
  const dirty = useRef(false);
  useEffect(() => {
    if (state.ok) dirty.current = false;
  }, [state]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  const tri = (value: boolean | null | undefined) =>
    value == null ? "" : value ? "yes" : "no";
  return (
    <form
      action={action}
      onChange={() => {
        dirty.current = true;
      }}
      className="panel panel-gold"
    >
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="id" value={current?.id ?? ""} />
      <input type="hidden" name="revision" value={current?.revision ?? 0} />
      <fieldset className="field wellbeing-field">
        <legend>How do you feel today? 1 is awful, 10 is great</legend>
        <div className="choice-row scale-row">
          {["", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map(
            (value) => (
              <Choice
                key={value}
                name="wellbeing"
                value={value}
                label={value || "–"}
                current={
                  current?.wellbeing == null ? "" : String(current.wellbeing)
                }
              />
            ),
          )}
        </div>
      </fieldset>
      {goals
        .filter((goal) => goal.kind === "rating")
        .map((goal) => {
          const answer = current?.custom?.[goal.key];
          return (
            <fieldset className="field wellbeing-field" key={goal.key}>
              <legend>
                {goal.name ?? goal.label}, 1 to 10
                {goal.threshold != null ? ` (goal: ${goal.threshold}+)` : ""}
              </legend>
              <div className="choice-row scale-row">
                {["", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map(
                  (value) => (
                    <Choice
                      key={value}
                      name={`custom_${goal.key}`}
                      value={value}
                      label={value || "–"}
                      current={typeof answer === "number" ? String(answer) : ""}
                    />
                  ),
                )}
              </div>
            </fieldset>
          );
        })}
      <div className="field-grid">
        <label className="field">
          <span>Weight / lb</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            min="50"
            max="1000"
            name="weight_lb"
            defaultValue={current?.weight_lb ?? ""}
            placeholder="e.g. 184.2"
          />
        </label>
        <label className="field" hidden={!show("calories")}>
          <span>Calories</span>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            max="20000"
            name="calories"
            defaultValue={current?.calories ?? ""}
            placeholder="Total today"
          />
        </label>
        <label className="field" hidden={!show("protein")}>
          <span>Protein / g</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            name="protein_g"
            defaultValue={current?.protein_g ?? ""}
          />
        </label>
        <label className="field" hidden={!show("fiber")}>
          <span>Fiber / g</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            name="fiber_g"
            defaultValue={current?.fiber_g ?? ""}
          />
        </label>
      </div>
      {current?.auto_fields && current.auto_fields.length > 0 && (
        <p className="subtle">
          {current.auto_fields
            .map(
              (f) =>
                ({
                  calories: "Calories",
                  protein_g: "protein",
                  fiber_g: "fiber",
                  weight_lb: "weight",
                })[f] ?? f,
            )
            .join(", ")}{" "}
          came from Apple Health. Change any of them and your number sticks.
        </p>
      )}
      <div className="form-section">
        <h2>Conduct</h2>
        <div className="grid two">
          <fieldset className="field" hidden={!show("sweets")}>
            <legend>
              Sweets consumed?
              <StreakBadge days={streaks.sweets} />
            </legend>
            <div className="choice-row">
              <Choice
                name="sweets"
                value=""
                label="Unrecorded"
                current={tri(current?.sweets)}
              />
              <Choice
                name="sweets"
                value="no"
                label="No"
                current={tri(current?.sweets)}
              />
              <Choice
                name="sweets"
                value="yes"
                label="Yes"
                current={tri(current?.sweets)}
              />
            </div>
          </fieldset>
          <fieldset className="field" hidden={!show("soda")}>
            <legend>
              Soda consumed?
              <StreakBadge days={streaks.soda} />
            </legend>
            <div className="choice-row">
              <Choice
                name="soda"
                value=""
                label="Unrecorded"
                current={tri(current?.soda)}
              />
              <Choice
                name="soda"
                value="no"
                label="No"
                current={tri(current?.soda)}
              />
              <Choice
                name="soda"
                value="yes"
                label="Yes"
                current={tri(current?.soda)}
              />
            </div>
          </fieldset>
          <fieldset className="field" hidden={!show("reading")}>
            <legend>
              Reading done?
              <StreakBadge days={streaks.reading} />
            </legend>
            <div className="choice-row">
              <Choice
                name="reading"
                value=""
                label="Unrecorded"
                current={tri(current?.reading)}
              />
              <Choice
                name="reading"
                value="yes"
                label="Yes"
                current={tri(current?.reading)}
              />
              <Choice
                name="reading"
                value="no"
                label="No"
                current={tri(current?.reading)}
              />
            </div>
          </fieldset>
          <label className="field">
            <span>Training / recovery plan</span>
            <select
              name="training_status"
              defaultValue={current?.training_status ?? ""}
            >
              <option value="">Unrecorded</option>
              <option value="completed">Completed</option>
              <option value="recovery">Recovery followed</option>
              <option value="modified">Modified as needed</option>
              <option value="missed">Missed</option>
            </select>
            <small>Mark what happened across the full day.</small>
          </label>
        </div>
      </div>
      {goals.some((goal) => goal.kind !== "rating") && (
        <div className="form-section">
          <h2>Your goals</h2>
          <div className="grid two">
            {goals
              .filter((goal) => goal.kind !== "rating")
              .map((goal) => {
                const answer = current?.custom?.[goal.key];
                return goal.kind === "check" ? (
                  <fieldset className="field" key={goal.key}>
                    <legend>
                      {goal.label}
                      <StreakBadge days={streaks[goal.key]} />
                    </legend>
                    <div className="choice-row">
                      {[
                        ["", "Unrecorded"],
                        ["yes", "Yes"],
                        ["no", "No"],
                      ].map(([value, label]) => (
                        <Choice
                          key={value}
                          name={`custom_${goal.key}`}
                          value={value}
                          label={label}
                          current={answer == null ? "" : answer ? "yes" : "no"}
                        />
                      ))}
                    </div>
                  </fieldset>
                ) : (
                  <label className="field" key={goal.key}>
                    <span>{goal.label}</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      name={`custom_${goal.key}`}
                      defaultValue={typeof answer === "number" ? answer : ""}
                      placeholder={goal.unit ? `In ${goal.unit}` : "Amount"}
                    />
                  </label>
                );
              })}
          </div>
        </div>
      )}
      <div className="form-section">
        <label className="field">
          <span>Field notes / optional</span>
          <textarea
            name="notes"
            maxLength={3000}
            defaultValue={current?.notes ?? ""}
            placeholder="What mattered today?"
          />
        </label>
      </div>
      <FormStatus
        state={state}
        label={current ? "Update check-in" : "Save check-in"}
      />
    </form>
  );
}
