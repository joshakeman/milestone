"use client";
import { useActionState } from "react";
import { syncStravaNow } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";

export function StravaSyncForm() {
  const [state, action] = useActionState(syncStravaNow, initialActionState);
  return (
    <form action={action}>
      <FormStatus state={state} label="Sync now" />
    </form>
  );
}
