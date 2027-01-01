"use client";
import { useActionState } from "react";
import { signIn, signInDemo } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";

export function LoginForm() {
  const [state, action] = useActionState(signIn, initialActionState);
  return (
    <form action={action} className="panel">
      <div className="field-grid" style={{ gridTemplateColumns: "1fr" }}>
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
      </div>
      <FormStatus state={state} label="Sign in" allowInDemo />
    </form>
  );
}

export function DemoForm() {
  const [state, action] = useActionState(signInDemo, initialActionState);
  return (
    <form action={action} className="panel panel-gold">
      <h2>TRY THE DEMO</h2>
      <p>
        Look around ten weeks of made-up check-ins, workouts and runs. The demo
        is read-only, so nothing you try is saved.
      </p>
      <FormStatus state={state} label="Open the demo" allowInDemo />
    </form>
  );
}
