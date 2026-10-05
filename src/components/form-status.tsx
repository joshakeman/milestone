"use client";
import { useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/app/actions";

export function FormStatus({
  state,
  label = "Save record",
}: {
  state: ActionResult;
  label?: string;
}) {
  const { pending } = useFormStatus();
  const router = useRouter();
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);
  return (
    <div className="form-actions">
      <button className="button button-gold" disabled={pending}>
        {pending ? "Saving…" : label}
      </button>
      <span
        role="status"
        className={`form-feedback ${state.ok ? "success" : "error"}`}
      >
        {state.message}
      </span>
    </div>
  );
}
