"use client";
import { useActionState } from "react";
import { signIn } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";

export default function LoginPage() {
  const [state, action] = useActionState(signIn, initialActionState);
  return (
    <div style={{ maxWidth: 510, margin: "35px auto" }}>
      <p className="eyebrow">Restricted access</p>
      <h1>REPORT FOR DUTY</h1>
      <p className="deck">Sign in to your private campaign archive.</p>
      <form action={action} className="panel panel-gold">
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
        <FormStatus state={state} label="Sign in" />
      </form>
    </div>
  );
}
