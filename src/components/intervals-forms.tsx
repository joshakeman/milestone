"use client";
import { useActionState } from "react";
import { saveIntervalsKey, syncIntervalsNow } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";

export function IntervalsKeyForm({ replacing }: { replacing: boolean }) {
  const [state, action] = useActionState(saveIntervalsKey, initialActionState);
  return (
    <form action={action}>
      <label className="field">
        <span>{replacing ? "New API key" : "Intervals.icu API key"}</span>
        <input
          name="api_key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          required
        />
        <small>Intervals.icu → Settings → Developer Settings.</small>
      </label>
      <FormStatus state={state} label={replacing ? "Replace key" : "Connect"} />
    </form>
  );
}

export function IntervalsSyncForm() {
  const [state, action] = useActionState(syncIntervalsNow, initialActionState);
  return (
    <form action={action}>
      <FormStatus state={state} label="Sync now" />
    </form>
  );
}
