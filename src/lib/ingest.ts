// Shared parsing for data sent by iPhone/Mac Shortcuts.

export function number(value: unknown) {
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
export function readDate(value: unknown) {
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

// The personal key from Settings, sent as "Authorization: Bearer <key>".
export function bearer(request: Request) {
  return (request.headers.get("authorization") ?? "")
    .replace(/^Bearer\s+/i, "")
    .trim();
}
