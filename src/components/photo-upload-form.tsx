"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { uploadPhoto, type ActionResult } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";

const MAX_EDGE = 1600;

// Redraws the image at most 1600 px on its long edge as JPEG. This keeps
// uploads small and drops EXIF metadata such as location.
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return await new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Couldn't read that photo.")),
      "image/jpeg",
      0.85,
    ),
  );
}

export function PhotoUploadForm({
  kind,
  today,
}: {
  kind: "progress" | "goal";
  today: string;
}) {
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [state, action] = useActionState(
    async (previous: ActionResult, form: FormData) => {
      if (!photo) return { ok: false, message: "Choose a photo first." };
      form.set("photo", new File([photo], "photo.jpg", { type: "image/jpeg" }));
      const result = await uploadPhoto(previous, form);
      if (result.ok) {
        setPhoto(null);
        setPreview(null);
        if (input.current) input.current.value = "";
      }
      return result;
    },
    initialActionState,
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  return (
    <form action={action} className="panel panel-gold photo-upload">
      <input type="hidden" name="kind" value={kind} />
      <label className="field">
        <span>{kind === "goal" ? "Goal image" : "Photo"}</span>
        <input
          ref={input}
          type="file"
          accept="image/*"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            setProblem("");
            if (!file) return;
            try {
              const blob = await shrink(file);
              setPhoto(blob);
              setPreview(URL.createObjectURL(blob));
            } catch {
              setPhoto(null);
              setPreview(null);
              setProblem("Couldn't read that photo. Try a JPEG or PNG.");
            }
          }}
        />
      </label>
      {problem && <p className="form-feedback error">{problem}</p>}
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="photo-preview" src={preview} alt="Selected photo" />
      )}
      {kind === "progress" && (
        <div className="field-grid">
          <label className="field">
            <span>Pose</span>
            <select name="pose" defaultValue="front">
              <option value="front">Front</option>
              <option value="side">Side</option>
              <option value="back">Back</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="field">
            <span>Date</span>
            <input type="date" name="date" defaultValue={today} max={today} />
          </label>
        </div>
      )}
      {kind === "goal" && <input type="hidden" name="date" value={today} />}
      <FormStatus
        state={state}
        label={kind === "goal" ? "Save goal photo" : "Save progress photo"}
      />
    </form>
  );
}
