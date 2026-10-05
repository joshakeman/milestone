import { expect, test } from "@playwright/test";

function isoToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
  }).format(new Date());
}

test("a program previews, imports, shows today's workout, records and ends", async ({
  page,
}) => {
  const today = isoToday();
  const weekday = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][
    new Date(`${today}T00:00:00Z`).getUTCDay()
  ];
  const name = `E2E program ${Date.now().toString().slice(-6)}`;
  const program = {
    format: "campaign-hq-program",
    version: 1,
    name,
    start_date: today,
    training_maxes: { squat: 200 },
    assistance: { upper: [{ name: "Dumbbell curl", sets: 3, reps: 12 }] },
    workouts: [
      {
        week: 1,
        day: weekday,
        kind: "lift",
        title: `${name} lift`,
        slot: "upper",
        exercises: [
          { name: "Bench press", sets: 3, reps: 5, weight_lb: 155 },
          { name: "Pull-up", sets: 3, reps: 6, weight_lb: 0, note: "RPE 8" },
          { name: "Squat", sets: 4, reps: 6, lift: "squat", percent: 70 },
          {
            name: "Front squat",
            sets: 1,
            reps: 5,
            lift: "squat",
            percent: 85,
            of: "training_max",
            add_lb: 10,
          },
        ],
      },
      {
        week: 2,
        day: "tue",
        kind: "run",
        title: `${name} run`,
        run: { type: "easy", distance_miles: 3, pace: "11:00" },
      },
    ],
  };

  await page.goto("/training/program");
  const source = page.getByLabel("Or paste the program JSON");
  await source.fill('{"format":"campaign-hq-program","version":1}');
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.locator("form .callout[role=alert]")).toContainText(
    '"name" is required',
  );
  await expect(
    page.getByRole("button", { name: "Import program" }),
  ).toHaveCount(0);

  await source.fill(JSON.stringify(program));
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.locator(".program-preview")).toContainText(name);
  await expect(page.locator(".program-preview")).toContainText(
    "1 lifts, 1 runs",
  );
  await page.getByRole("button", { name: "Import program" }).click();
  await expect(page.getByRole("status")).toContainText("Imported 2 workouts");
  await expect(page.locator("li", { hasText: name }).first()).toContainText(
    "workouts ahead",
  );

  await page.goto("/");
  const todays = page.locator(".todays-workout", { hasText: `${name} lift` });
  await expect(todays).toContainText("Bench press · 3 × 5 @ 155 lb");
  await expect(todays).toContainText("Pull-up · 3 × 6 @ bodyweight · RPE 8");
  // No squat benchmark on the test account, so 70% of the 185 lb estimate.
  await expect(todays).toContainText("Squat · 4 × 6 @ 130 lb (70%)");
  // (200 training max + 10) × 85% = 178.5, rounded to 180.
  await expect(todays).toContainText("Front squat · 1 × 5 @ 180 lb (85%)");
  await expect(todays).toContainText("Dumbbell curl · 3 × 12");

  await page.goto("/training/program");
  const row = page.locator("li", { hasText: name }).first();
  await row.getByText("Training maxes and assistance").click();
  await row.getByLabel("Squat / lb").fill("220");
  await row.getByLabel("upper day").fill("Hammer curl 3 x 10 (slow)");
  await row.getByRole("button", { name: "Save program settings" }).click();
  await expect(row.getByRole("status")).toContainText("saved");
  await page.goto("/");
  // (220 + 10) × 85% = 195.5, rounded to 195.
  await expect(todays).toContainText("Front squat · 1 × 5 @ 195 lb (85%)");
  await expect(todays).toContainText("Hammer curl · 3 × 10 · slow");
  await expect(todays).not.toContainText("Dumbbell curl");
  await todays.getByRole("link", { name: "Record" }).click();

  const form = page.locator("#session-form + div form");
  await expect(form.getByLabel("Title")).toHaveValue(`${name} lift`);
  await expect(form.getByLabel("Outcome")).toHaveValue("completed");
  await expect(form.getByLabel("Exercise").first()).toHaveValue("Bench press");
  await expect(form.getByLabel("Weight / lb").first()).toHaveValue("155");
  await expect(form.locator("input[name=exercise]").last()).toHaveValue(
    "Hammer curl",
  );
  await form.getByRole("button", { name: "Add session" }).click();
  await expect(form.getByRole("status")).toContainText("saved");

  await page.goto("/");
  await expect(
    page.locator(".todays-workout", { hasText: `${name} lift` }),
  ).toContainText("completed");

  await page.goto("/training/program");
  await page
    .locator("li", { hasText: name })
    .first()
    .getByRole("button", { name: "End program" })
    .click();
  await expect(
    page.locator("li", { hasText: name }).getByRole("button", {
      name: "End program",
    }),
  ).toHaveCount(0);
  await page.goto("/");
  await expect(
    page.locator(".todays-workout", { hasText: `${name} lift` }),
  ).toHaveCount(0);
  await page.goto("/training");
  await expect(
    page.locator(".log-list li", { hasText: `${name} lift` }),
  ).toBeVisible();
});
