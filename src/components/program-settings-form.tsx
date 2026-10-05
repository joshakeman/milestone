"use client";
import { useActionState } from "react";
import { saveProgramSettings } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";

const LIFT_NAMES: Record<string, string> = {
  squat: "Squat",
  bench: "Bench press",
  deadlift: "Deadlift",
  ohp: "Overhead press",
};

export function ProgramSettingsForm({
  id,
  trainingMaxes,
  suggested,
  slots,
}: {
  id: string;
  trainingMaxes: Record<string, number>;
  suggested: Record<string, number>;
  slots: Array<{ slot: string; text: string }>;
}) {
  const [state, action] = useActionState(
    saveProgramSettings,
    initialActionState,
  );
  return (
    <form action={action} className="form-section">
      <input type="hidden" name="id" value={id} />
      <h3>Starting training maxes</h3>
      <p className="subtle">
        The program adds its own increases each cycle on top of these. Lower one
        if a lift stalls; every future workout follows. Leave one blank to use
        90% of your latest max (the placeholder).
      </p>
      <div className="field-grid">
        {Object.keys(LIFT_NAMES).map((lift) => (
          <label className="field" key={lift}>
            <span>{LIFT_NAMES[lift]} / lb</span>
            <input
              type="number"
              name={`tm_${lift}`}
              inputMode="decimal"
              step="any"
              min="1"
              defaultValue={trainingMaxes[lift] ?? ""}
              placeholder={String(suggested[lift] ?? "")}
            />
          </label>
        ))}
      </div>
      {slots.length > 0 && (
        <>
          <h3>Assistance</h3>
          <p className="subtle">
            One exercise per line, like <code>Dumbbell row 4 x 12</code> or{" "}
            <code>Lateral raise 3 x 15 @ 20 lb (slow)</code>. Applies to every
            future workout of that type.
          </p>
          {slots.map(({ slot, text }) => (
            <label className="field" key={slot}>
              <span>{slot} day</span>
              <textarea
                name={`assistance_${slot}`}
                defaultValue={text}
                rows={Math.max(3, text.split("\n").length + 1)}
                spellCheck={false}
              />
            </label>
          ))}
        </>
      )}
      <FormStatus state={state} label="Save program settings" />
    </form>
  );
}
