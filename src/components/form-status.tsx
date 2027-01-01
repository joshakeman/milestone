"use client";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/app/actions";
import { DEMO_HINT, useDemo } from "@/components/demo-lock";

// Save button plus result message. Success messages clear after a few
// seconds; errors stay until the next save.
export function FormStatus({
  state,
  label = "Save record",
  allowInDemo = false,
}: {
  state: ActionResult;
  label?: string;
  // For signing in, which the demo allows.
  allowInDemo?: boolean;
}) {
  const locked = useDemo() && !allowInDemo;
  const { pending } = useFormStatus();
  const router = useRouter();
  const [cleared, setCleared] = useState<ActionResult | null>(null);
  useEffect(() => {
    if (!state.ok) return;
    router.refresh();
    const timer = setTimeout(() => setCleared(state), 5000);
    return () => clearTimeout(timer);
  }, [state, router]);
  const message = locked ? DEMO_HINT : cleared === state ? "" : state.message;
  return (
    <div className="form-actions">
      <button className="button button-gold" disabled={pending || locked}>
        {pending ? "Saving…" : label}
      </button>
      <span
        role="status"
        className={`form-feedback ${locked ? "" : state.ok ? "success" : "error"}`}
      >
        {message}
      </span>
    </div>
  );
}
