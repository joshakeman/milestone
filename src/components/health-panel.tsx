"use client";
import { useActionState, useState } from "react";
import {
  createHealthKey,
  revokeHealthKey,
  type ActionResult,
} from "@/app/actions";

type KeyState = ActionResult & { key?: string };

export function HealthPanel({
  connected,
  lastUsed,
  endpoint,
}: {
  connected: boolean;
  lastUsed: string | null;
  endpoint: string;
}) {
  const [state, create, pending] = useActionState<KeyState>(
    async () => await createHealthKey(),
    { ok: false, message: "" },
  );
  const [copied, setCopied] = useState("");
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied("");
    }
  };
  return (
    <section className="panel" id="health">
      <p className="eyebrow">MyFitnessPal via Apple Health</p>
      <h2>NUTRITION FROM YOUR IPHONE</h2>
      <p>
        An iPhone Shortcut sends each day&apos;s calories, protein and fiber
        from Apple Health to your check-in. Numbers you type yourself are never
        replaced.
      </p>
      <p className="subtle">
        {connected
          ? lastUsed
            ? `Key active. Last received ${lastUsed}.`
            : "Key active. Nothing received yet."
          : "No key yet."}
      </p>
      <form action={create}>
        <button className="button button-gold" disabled={pending}>
          {connected ? "Create a new key" : "Create key"}
        </button>
      </form>
      {state.message && (
        <p
          role="status"
          className={`form-feedback ${state.ok ? "success" : "error"}`}
        >
          {state.message}
        </p>
      )}
      {state.key && (
        <div className="key-box">
          <label className="field">
            <span>Your key</span>
            <input
              readOnly
              value={state.key}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => copy(state.key!, "key")}
          >
            {copied === "key" ? "Copied" : "Copy key"}
          </button>
        </div>
      )}
      <details className="shortcut-steps">
        <summary>Set up the Shortcut (about 5 minutes)</summary>
        <ol>
          <li>
            In MyFitnessPal:{" "}
            <strong>More → Apps &amp; Devices → Apple Health</strong>, and allow
            it to write energy, protein and fiber.
          </li>
          <li>
            In the Shortcuts app:{" "}
            <strong>Automation → New Automation → Time of Day</strong>, 9:00 PM,
            Daily, <strong>Run Immediately</strong>, then{" "}
            <strong>New Blank Automation</strong>.
          </li>
          <li>
            Add <strong>Find Health Samples</strong>: Type{" "}
            <em>Dietary Energy</em>, Start Date <em>is today</em>. Then{" "}
            <strong>Calculate Statistics</strong>: <em>Sum</em> of the samples.
            Then <strong>Set Variable</strong> named <code>Calories</code>.
          </li>
          <li>
            Do the same for <em>Protein</em> (variable <code>Protein</code>) and{" "}
            <em>Dietary Fiber</em> (variable <code>Fiber</code>).
          </li>
          <li>
            Add <strong>Format Date</strong>: Current Date, Custom format{" "}
            <code>yyyy-MM-dd</code>.
          </li>
          <li>
            Add <strong>Get Contents of URL</strong>:
            <ul>
              <li>
                URL <code>{endpoint}</code>{" "}
                <button
                  type="button"
                  className="mini-link link-button"
                  onClick={() => copy(endpoint, "url")}
                >
                  {copied === "url" ? "copied" : "copy"}
                </button>
              </li>
              <li>
                Method <strong>POST</strong>
              </li>
              <li>
                Header <code>Authorization</code> = <code>Bearer YOUR_KEY</code>{" "}
                (the word Bearer, a space, then your key)
              </li>
              <li>
                Request Body <strong>JSON</strong> with four fields:{" "}
                <code>date</code> (Text: the formatted date),{" "}
                <code>calories</code>, <code>protein</code>, <code>fiber</code>{" "}
                (Numbers: the three variables)
              </li>
            </ul>
          </li>
          <li>
            Run it once by hand and allow Health access when asked. Today&apos;s
            numbers should appear on your check-in. Optionally add a second
            automation at 11:30 PM to catch late meals.
          </li>
        </ol>
        <p className="subtle">
          Calories must be in kcal (Settings → Health → Units in the Health app
          if yours shows kJ).
        </p>
      </details>
      {connected && (
        <form action={revokeHealthKey}>
          <button className="button button-secondary">
            Turn off (delete key)
          </button>
        </form>
      )}
    </section>
  );
}
