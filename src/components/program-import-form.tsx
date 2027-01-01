"use client";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { importProgram, type ProgramState } from "@/app/actions";
import { shortDate } from "@/lib/domain";
import { WriteButton } from "@/components/demo-lock";

const initial: ProgramState = { ok: false, message: "" };

function Buttons({ canImport }: { canImport: boolean }) {
  const { pending } = useFormStatus();
  return (
    <div className="button-row">
      <button
        className="button button-secondary"
        name="intent"
        value="preview"
        disabled={pending}
      >
        {pending ? "Checking…" : "Preview"}
      </button>
      {canImport && (
        <WriteButton
          className="button button-gold"
          name="intent"
          value="import"
          disabled={pending}
        >
          {pending ? "Importing…" : "Import program"}
        </WriteButton>
      )}
    </div>
  );
}

export function ProgramImportForm() {
  const [id, setId] = useState(() => crypto.randomUUID());
  // Controlled so the JSON survives React's form reset after Preview.
  const [source, setSource] = useState("");
  const router = useRouter();
  const [state, action] = useActionState(
    async (previous: ProgramState, form: FormData) => {
      const result = await importProgram(previous, form);
      if (result.ok) {
        setId(crypto.randomUUID());
        setSource("");
        router.refresh();
      }
      return result;
    },
    initial,
  );
  const preview = state.preview;
  return (
    <form action={action} className="panel panel-gold">
      <input type="hidden" name="new_id" value={id} />
      <label className="field">
        <span>Program file (.json)</span>
        <input
          type="file"
          accept="application/json,.json"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (file) setSource(await file.text());
          }}
        />
      </label>
      <div className="form-section">
        <label className="field">
          <span>Or paste the program JSON</span>
          <textarea
            name="source"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            rows={8}
            spellCheck={false}
            placeholder='{ "format": "milestone-program", "version": 1, ... }'
          />
        </label>
      </div>
      {state.errors && (
        <div className="callout" role="alert">
          <strong>{state.message}</strong>
          <ul>
            {state.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
      {preview && !state.ok && (
        <div className="form-section program-preview">
          <p className="eyebrow">Preview</p>
          <h3>{preview.name}</h3>
          <p>
            {preview.weeks} weeks · {shortDate(preview.start_date)} to{" "}
            {shortDate(preview.end_date)} · {preview.counts.lift} lifts,{" "}
            {preview.counts.run} runs, {preview.counts.recovery} recovery
          </p>
          {preview.warnings.map((w) => (
            <p key={w} className="subtle">
              Note: {w}
            </p>
          ))}
          <ul className="log-list">
            {preview.sample.map((w, i) => (
              <li key={i}>
                <div>
                  <strong>
                    {shortDate(w.local_date)} · {w.title}
                  </strong>
                  <p>{w.prescription}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="subtle">
            Importing adds these workouts to your schedule. It doesn&apos;t
            change any other program.
          </p>
        </div>
      )}
      <Buttons canImport={Boolean(preview) && !state.ok && !state.errors} />
      <p
        role="status"
        className={`form-feedback ${state.ok ? "success" : "error"}`}
      >
        {state.errors ? "" : state.message}
      </p>
    </form>
  );
}
