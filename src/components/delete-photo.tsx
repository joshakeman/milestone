"use client";
import { deletePhoto } from "@/app/actions";
import { WriteButton } from "@/components/demo-lock";

export function DeletePhoto({ id }: { id: string }) {
  return (
    <form
      action={deletePhoto}
      onSubmit={(event) => {
        if (!window.confirm("Delete this photo? This cannot be undone."))
          event.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <WriteButton className="mini-link link-button" aria-label="Delete photo">
        Delete
      </WriteButton>
    </form>
  );
}
