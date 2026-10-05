// Pushes the running program's upcoming workouts to Intervals.icu, which
// syncs them to the Garmin Connect calendar. Re-run after regenerating the
// program: workouts are upserted by external_id and stale ones removed.
//
//   node --env-file=.env.local --experimental-strip-types scripts/push-intervals.ts [--dry-run]
import { readFileSync } from "node:fs";
import { shiftDate, todayInZone } from "../src/lib/domain.ts";

const FILE = "programs/campaign-running.json";
const PREFIX = "campaign-hq-run-";
const API = "https://intervals.icu/api/v1/athlete/0";
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const dryRun = process.argv.includes("--dry-run");

type Workout = {
  week: number;
  day: string;
  title: string;
  notes?: string;
  garmin_steps?: string;
};
const program = JSON.parse(readFileSync(FILE, "utf8")) as {
  start_date: string;
  workouts: Workout[];
};
const today = todayInZone();
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const events = program.workouts
  .map((w) => {
    const date = shiftDate(
      program.start_date,
      (w.week - 1) * 7 + DAYS.indexOf(w.day.slice(0, 3).toLowerCase()),
    );
    return {
      category: "WORKOUT",
      type: "Run",
      start_date_local: `${date}T00:00:00`,
      name: w.title,
      description: [w.notes, w.garmin_steps].filter(Boolean).join("\n\n"),
      external_id: `${PREFIX}${date}-${slug(w.title)}`,
    };
  })
  .filter((e) => e.start_date_local.slice(0, 10) >= today);

console.log(`${events.length} upcoming runs from ${FILE}`);
if (dryRun) {
  for (const e of events.slice(0, 3))
    console.log(
      `\n${e.start_date_local.slice(0, 10)} ${e.name}\n${e.description}`,
    );
  process.exit(0);
}

const key = process.env.INTERVALS_API_KEY;
if (!key) throw new Error("Add INTERVALS_API_KEY to .env.local.");
const headers = {
  Authorization: `Basic ${Buffer.from(`API_KEY:${key}`).toString("base64")}`,
  "Content-Type": "application/json",
};

async function call(path: string, init: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, { ...init, headers });
  if (!response.ok)
    throw new Error(
      `${init.method ?? "GET"} ${path}: ${response.status} ${await response.text()}`,
    );
  return response.status === 204 ? null : response.json();
}

const saved = (await call("/events/bulk?upsert=true", {
  method: "POST",
  body: JSON.stringify(events),
})) as Array<{ id: number }>;
console.log(`Upserted ${saved.length} workouts.`);

// Remove upcoming workouts this script created that are no longer in the plan.
const wanted = new Set(events.map((e) => e.external_id));
const existing = (await call(
  `/events?oldest=${today}&newest=${shiftDate(today, 400)}&category=WORKOUT`,
)) as Array<{ id: number; external_id?: string | null }>;
const stale = existing.filter(
  (e) => e.external_id?.startsWith(PREFIX) && !wanted.has(e.external_id),
);
for (const e of stale) await call(`/events/${e.id}`, { method: "DELETE" });
console.log(`Removed ${stale.length} stale workouts.`);
