"use client";
import { deletePhoto } from "@/app/actions";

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
      <button className="mini-link link-button" aria-label="Delete photo">
        Delete
      </button>
    </form>
  );
}
