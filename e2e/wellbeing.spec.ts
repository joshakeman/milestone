import { expect, test } from "@playwright/test";

test("a well-being score saves on the check-in and shows on the Ratings page", async ({
  page,
}) => {
  await page.goto("/check-in");
  const scale = page.locator(".wellbeing-field").first();
  await scale.getByText("7", { exact: true }).click();
  await page.getByRole("button", { name: /check-in/i }).click();
  await expect(page.getByRole("status").first()).toContainText("saved");
  await page.reload();
  await expect(scale.locator('input[value="7"]')).toBeChecked();

  await page.goto("/objectives/wellbeing"); // old address redirects
  await expect(page).toHaveURL(/\/objectives\/ratings/);
  await expect(page.locator("#rating-wellbeing")).toContainText("Today 7/10");
  await expect(
    page.locator("#rating-wellbeing .wellbeing-chart circle").first(),
  ).toBeVisible();
});

test("1–10 rating goals: scored with a target, tracked without one", async ({
  page,
}) => {
  page.on("dialog", (dialog) => dialog.accept());
  const stamp = Date.now().toString().slice(-6);
  const scored = `E2E productivity ${stamp}`;
  const tracked = `E2E sleep ${stamp}`;
  await page.goto("/settings#goals");
  const add = page.locator("form", { hasText: "Add a goal" });
  for (const [name, target] of [
    [scored, "7"],
    [tracked, ""],
  ]) {
    await add.getByLabel("Goal").fill(name);
    await add.getByLabel("Measured as").selectOption("rating");
    if (target)
      await add.getByLabel("Counts as met at / optional").fill(target);
    await add.getByRole("button", { name: "Add goal" }).click();
    await expect(add.getByRole("status")).toContainText("Goal added");
  }
  await expect(page.locator(".goal-row", { hasText: scored })).toContainText(
    `${scored} at least 7/10`,
  );
  await expect(page.locator(".goal-row", { hasText: tracked })).toContainText(
    `${tracked} (1–10)`,
  );

  await page.goto("/check-in");
  await page
    .locator(".wellbeing-field", { hasText: scored })
    .getByText("8", { exact: true })
    .click();
  await page
    .locator(".wellbeing-field", { hasText: tracked })
    .getByText("4", { exact: true })
    .click();
  await page.getByRole("button", { name: /check-in/i }).click();
  await expect(page.getByRole("status").first()).toContainText("saved");

  await page.goto("/");
  const row = page.locator(".orders li", { hasText: scored });
  await expect(row).toContainText("8/10");
  await expect(row.locator(".order-met")).toBeVisible();
  await expect(page.locator(".orders li", { hasText: tracked })).toHaveCount(0);

  await page.goto("/objectives/ratings");
  await expect(
    page.locator(".rating-section", { hasText: tracked.toUpperCase() }),
  ).toContainText("Today 4/10");

  // Clean up.
  await page.goto("/settings#goals");
  for (const name of [scored, tracked]) {
    const goal = page.locator(".goal-row", { hasText: name });
    await goal.locator("summary").click();
    await goal.getByRole("button", { name: "Drop goal" }).click();
    await expect(page.locator(".goal-row", { hasText: name })).toHaveCount(0);
  }
});
