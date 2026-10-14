import { createClient } from "@supabase/supabase-js";
import { bearer, number, readDate } from "@/lib/ingest";

// Receives daily nutrition totals from the user's iPhone Shortcut.
// Authorization: Bearer <personal key from Settings>.
// Body: { "date": "2026-01-06", "calories": 2100, "protein": 150, "fiber": 30, "weight": 184.6 }
// Any subset of the numbers may be sent; weight is in pounds.

export async function POST(request: Request) {
  const token = bearer(request);
  if (!token) return Response.json({ error: "Missing key." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const date = readDate(body.date);
  if (!date)
    return Response.json(
      {
        error: `Couldn't read the date "${String(body.date)}". Send it like 2026-01-06, or leave it out for today.`,
      },
      { status: 400 },
    );
  const calories = number(body.calories);
  const protein = number(body.protein);
  const fiber = number(body.fiber);
  const weight = number(body.weight);
  if ([calories, protein, fiber, weight].some((n) => Number.isNaN(n)))
    return Response.json(
      { error: "calories, protein, fiber and weight must be numbers." },
      { status: 400 },
    );
  if (calories == null && protein == null && fiber == null && weight == null)
    return Response.json({ error: "Nothing to save." }, { status: 400 });

  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } },
  );
  const { error } = await db.rpc("ingest_nutrition", {
    p_token: token,
    p_date: date,
    p_calories: calories == null ? null : Math.round(calories),
    p_protein: protein,
    p_fiber: fiber,
    p_weight: weight,
  });
  if (error) {
    const status =
      error.code === "28000" ? 401 : error.code === "22023" ? 400 : 500;
    return Response.json(
      {
        error:
          status === 401
            ? "Unknown key."
            : status === 400
              ? error.message
              : "Save failed.",
      },
      { status },
    );
  }
  return Response.json({
    ok: true,
    date,
    saved: {
      calories: calories == null ? null : Math.round(calories),
      protein,
      fiber,
      weight,
    },
  });
}
