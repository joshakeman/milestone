import { createClient } from "@supabase/supabase-js";

// Receives daily nutrition totals from the user's iPhone Shortcut.
// Authorization: Bearer <personal key from Settings>.
// Body: { "date": "2026-01-06", "calories": 2100, "protein": 150, "fiber": 30, "weight": 184.6 }
// Any subset of the numbers may be sent; weight is in pounds.

function number(value: unknown) {
  if (value == null || value === "") return null;
  const n =
    typeof value === "number"
      ? value
      : parseFloat(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

// Shortcuts sends dates in whatever format the phone uses, so accept
// YYYY-MM-DD, anything Date can parse ("Jan 6, 2026", ISO timestamps), or no
// date at all (today, in the campaign's time zone).
function readDate(value: unknown) {
  const zone = "America/New_York";
  const ymd = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(d);
  if (value == null || String(value).trim() === "") return ymd(new Date());
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return ymd(new Date(text));
  // A plain calendar date ("Jan 6, 2026", "1/6/2026") is read as that day,
  // whatever the server's time zone.
  const parsed = Date.parse(`${text.replace(/ at .*$/i, "")} UTC`);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return null;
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
