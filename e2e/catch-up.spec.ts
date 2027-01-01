import { expect, test } from "@playwright/test";

const zoneDate = (offsetDays: number) => {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
  }).format(d);
};

test("a missed workout shows on Today and can be recorded on the day it was done", async ({
  page,
}) => {
  page.on("dialog", (dialog) => dialog.accept());
  const yesterday = zoneDate(-1);
  const today = zoneDate(0);
  const day = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][
    new Date(`${yesterday}T12:00:00Z`).getUTCDay()
  ];
  const name = `E2E catch-up ${Date.now().toString().slice(-6)}`;
  await page.goto("/training/program");
  await page.getByLabel("Or paste the program JSON").fill(
    JSON.stringify({
      format: "milestone-program",
      version: 1,
      name,
      start_date: yesterday,
      workouts: [
        {
          week: 1,
          day,
          kind: "lift",
          title: `${name} lift`,
          exercises: [{ name: "Squat", sets: 3, reps: 5, weight_lb: 135 }],
        },
      ],
    }),
  );
  await page.getByRole("button", { name: "Preview" }).click();
  await page.getByRole("button", { name: "Import program" }).click();
  await expect(page.locator("form").getByRole("status").first()).toContainText(
    "Imported",
  );

  await page.goto("/");
  const catchUp = page.locator(".catch-up li", { hasText: name });
  await expect(catchUp).toBeVisible();
  await catchUp.getByRole("link", { name: "Record" }).click();
  const form = page.locator("#session-form + div form");
  await expect(form.getByLabel("Date done")).toHaveValue(yesterday);
  await form.getByLabel("Date done").fill(today);
  await form.getByLabel("Outcome").selectOption("completed");
  await form.getByRole("button", { name: "Add session" }).click();
  await expect(form.getByRole("status")).toContainText("saved");

  await page.goto("/");
  await expect(page.locator(".catch-up li", { hasText: name })).toHaveCount(0);
  await page.goto(`/training?date=${yesterday}`);
  const planned = page
    .locator(".training-day-entry", { hasText: `${name} lift` })
    .first();
  await expect(planned).toContainText("completed");

  // Clean up: end the program and delete the session.
  await page.goto("/training/program");
  await page
    .locator("li", { hasText: name })
    .first()
    .getByRole("button", { name: "End program" })
    .click();
});
