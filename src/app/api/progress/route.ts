import { createClient } from "@supabase/supabase-js";
import { bearer, number, readDate } from "@/lib/ingest";

// Adds to a long-term goal from a Shortcut, e.g. Session's session_end.
// Authorization: Bearer <personal key from Settings>.
// Body: { "goal": "hours", "seconds": 1500, "date": "2026-01-14",
//         "id": "<session start time>", "note": "Deep work" }
// Send the amount as seconds, minutes or hours (hour goals) or as "amount"
// in the goal's own unit. "goal" defaults to "hours". Resending the same "id"
// replaces that entry instead of adding it twice.

export async function POST(request: Request) {
  const token = bearer(request);
  if (!token) return Response.json({ error: "Missing key." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const goal = String(body.goal ?? "hours")
    .trim()
    .toLowerCase();
  const date = readDate(body.date);
  if (!date)
    return Response.json(
      {
        error: `Couldn't read the date "${String(body.date)}". Send it like 2026-01-14, or leave it out for today.`,
      },
      { status: 400 },
    );
  const seconds = number(body.seconds);
  const minutes = number(body.minutes);
  const hours = number(body.hours);
  const raw = number(body.amount);
  if ([seconds, minutes, hours, raw].some((n) => Number.isNaN(n)))
    return Response.json(
      { error: "amount, seconds, minutes and hours must be numbers." },
      { status: 400 },
    );
  const amount =
    raw ??
    hours ??
    (minutes != null ? minutes / 60 : seconds != null ? seconds / 3600 : null);
  if (amount == null)
    return Response.json(
      { error: "Send seconds, minutes, hours or amount." },
      { status: 400 },
    );
  // Timer sessions shorter than a minute are accidental starts.
  if (amount <= 0 || (raw == null && amount < 1 / 60))
    return Response.json({ ok: true, skipped: "too short" });
  const id = body.id == null ? "" : String(body.id).trim();
  const note = body.note == null ? "" : String(body.note).trim();

  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } },
  );
  const rounded = Math.round(amount * 1000) / 1000;
  const { error } = await db.rpc("ingest_long_term", {
    p_token: token,
    p_goal_key: goal,
    p_date: date,
    p_amount: rounded,
    p_external_id: id,
    p_note: note,
  });
  if (error) {
    const status =
      error.code === "28000"
        ? 401
        : error.code === "P0002"
          ? 404
          : error.code === "22023"
            ? 400
            : 500;
    return Response.json(
      {
        error:
          status === 401
            ? "Unknown key."
            : status === 404 || status === 400
              ? error.message
              : "Save failed.",
      },
      { status },
    );
  }
  return Response.json({ ok: true, goal, date, amount: rounded });
}
