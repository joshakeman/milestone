"use client";
import { deleteEntry } from "@/app/actions";
import { WriteButton } from "@/components/demo-lock";
export function DeleteEntry({
  table,
  id,
  label,
}: {
  table: string;
  id: string;
  label: string;
}) {
  return (
    <form
      action={deleteEntry}
      onSubmit={(event) => {
        if (!window.confirm(`Delete ${label}? This cannot be undone.`))
          event.preventDefault();
      }}
    >
      <input name="table" type="hidden" value={table} />
      <input name="id" type="hidden" value={id} />
      <WriteButton
        className="button button-secondary"
        aria-label={`Delete ${label}`}
      >
        Delete
      </WriteButton>
    </form>
  );
}
