import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const stamp = Date.now().toString().slice(-6);

// Today in the campaign's timezone: the one date every test account's
// campaign is sure to include, however new it is.
function isoToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
  }).format(new Date());
}

test("every main screen renders signed in", async ({ page }) => {
  for (const path of [
    "/",
    "/check-in",
    "/training",
    "/objectives/weight",
    "/objectives/strength",
    "/objectives/running",
    "/log",
    "/settings",
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page).toHaveURL(new RegExp(`${path === "/" ? "/$" : path}`));
    await expect(page.locator("h1")).toBeVisible();
  }
});

test("a check-in saves, survives reload, and edits", async ({ page }) => {
  const date = isoToday();
  await page.goto(`/check-in?date=${date}`);
  const weight = page.getByLabel("Weight / lb");
  await weight.fill("201.5");
  await page.getByLabel("Notes / optional").fill(`e2e ${stamp}`);
  await page.getByRole("button", { name: /check-in/i }).click();
  await expect(page.getByRole("status")).toContainText("saved");
  // The confirmation clears itself after a few seconds.
  await expect(page.getByRole("status")).toHaveText("", { timeout: 9000 });
  await page.reload();
  await expect(weight).toHaveValue("201.5");
  await expect(page.getByLabel("Notes / optional")).toHaveValue(`e2e ${stamp}`);
  await weight.fill("200.5");
  await page.getByRole("button", { name: "Update check-in" }).click();
  await expect(page.getByRole("status")).toContainText("saved");
  await page.reload();
  await expect(weight).toHaveValue("200.5");
});

test("a stale second device can't overwrite a newer check-in", async ({
  page,
  context,
}) => {
  const date = isoToday();
  await page.goto(`/check-in?date=${date}`);
  await page.getByLabel("Weight / lb").fill("205");
  await page.getByRole("button", { name: /check-in/i }).click();
  await expect(page.getByRole("status")).toContainText("saved");

  await page.reload();
  const other = await context.newPage();
  await other.goto(`/check-in?date=${date}`);

  await page.getByLabel("Weight / lb").fill("204");
  await page.getByRole("button", { name: "Update check-in" }).click();
  await expect(page.getByRole("status")).toContainText("saved");

  await other.getByLabel("Weight / lb").fill("199");
  await other.getByRole("button", { name: "Update check-in" }).click();
  await expect(other.getByRole("status")).toContainText("another device");
  await other.reload();
  await expect(other.getByLabel("Weight / lb")).toHaveValue("204");
});

test("a check-in outside the campaign is refused, not lost", async ({
  page,
}) => {
  // The page only opens the campaign's days so far.
  await page.goto("/check-in?date=2000-01-01");
  await expect(page.locator(".hero-target strong")).not.toHaveText(
    "Jan 1, 2000",
  );
  // A save for such a date is refused rather than stored out of sight.
  // (Wait for the form to hydrate, or React would put the date back.)
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>(
      'input[type="hidden"][name="date"]',
    )!;
    input.value = "2000-01-01";
  });
  await page.getByRole("button", { name: /check-in/i }).click();
  await expect(page.getByRole("status").first()).toContainText(
    "between the campaign start and today",
  );
});

test("a weekly workout can be added, edited and removed", async ({ page }) => {
  const title = `E2E order ${stamp}`;
  await page.goto("/training?tab=schedule");
  const form = page.locator("#weekly-orders + div form").first();
  await form.getByLabel("Session title").fill(title);
  await form.getByLabel("Planned work").fill("Bench 3 × 5");
  await form.getByRole("button", { name: "Add weekly workout" }).click();
  const row = page.locator("li", { hasText: title });
  await expect(row).toBeVisible();

  await row.getByRole("link", { name: "Edit" }).click();
  await page.waitForURL(/editPlan=/);
  await expect(
    page.getByRole("button", { name: "Save weekly workout" }),
  ).toBeVisible();
  const editForm = page.locator("#weekly-orders + div form").first();
  await expect(editForm.getByLabel("Session title")).toHaveValue(title);
  await editForm.getByLabel("Planned work").fill("Bench 4 × 5");
  await editForm.getByRole("button", { name: "Save weekly workout" }).click();
  await expect(page.locator("li", { hasText: title })).toContainText(
    "Bench 4 × 5",
  );

  await page
    .locator("li", { hasText: title })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(page.locator("li", { hasText: title })).toHaveCount(0);
});

test("the data export downloads this campaign", async ({ page }) => {
  const response = await page.request.get("/export");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-disposition"]).toContain("attachment");
  const body = await response.json();
  expect(body.format).toBe("milestone-export");
  expect(
    body.tables.daily_check_ins.some(
      (row: { local_date: string }) => row.local_date === isoToday(),
    ),
  ).toBe(true);
});

test("the test account can't see or write anyone else's records", async () => {
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } },
  );
  const { data, error } = await db.auth.signInWithPassword({
    email: process.env.TEST_EMAIL!,
    password: process.env.TEST_PASSWORD!,
  });
  expect(error).toBeNull();
  const campaigns = await db.from("campaigns").select("id,owner_id");
  expect(campaigns.error).toBeNull();
  expect(campaigns.data?.every((c) => c.owner_id === data.user!.id)).toBe(true);
  const own = new Set(campaigns.data?.map((c) => c.id));
  for (const table of [
    "daily_check_ins",
    "runs",
    "strength_entries",
    "training_sessions",
    "weekly_plan_entries",
    "journal_entries",
    "daily_order_versions",
    "programs",
    "planned_workouts",
  ]) {
    const rows = await db.from(table).select("campaign_id");
    expect(rows.error, table).toBeNull();
    expect(
      rows.data?.every((r) => own.has(r.campaign_id)),
      table,
    ).toBe(true);
  }
  const foreign = await db.from("journal_entries").insert({
    campaign_id: crypto.randomUUID(),
    local_date: "2026-03-03",
    kind: "note",
    body: "should be rejected",
  });
  expect(foreign.error?.code).toBe("42501");
  const hijack = await db
    .from("campaigns")
    .update({ name: "hijacked" })
    .neq("owner_id", data.user!.id)
    .select("id");
  expect(hijack.data ?? []).toHaveLength(0);
});
