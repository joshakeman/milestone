import { createClient } from "@supabase/supabase-js";

// Receives daily nutrition totals from the user's iPhone Shortcut.
// Authorization: Bearer <personal key from Settings>.
// Body: { "date": "2026-01-06", "calories": 2100, "protein": 150, "fiber": 30 }

function number(value: unknown) {
  if (value == null || value === "") return null;
  const n =
    typeof value === "number"
      ? value
      : parseFloat(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

export async function POST(request: Request) {
  const token = (request.headers.get("authorization") ?? "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  if (!token) return Response.json({ error: "Missing key." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const date = String(body.date ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    return Response.json(
      { error: "date must look like 2026-01-06." },
      { status: 400 },
    );
  const calories = number(body.calories);
  const protein = number(body.protein);
  const fiber = number(body.fiber);
  if ([calories, protein, fiber].some((n) => Number.isNaN(n)))
    return Response.json(
      { error: "calories, protein and fiber must be numbers." },
      { status: 400 },
    );
  if (calories == null && protein == null && fiber == null)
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
    },
  });
}
