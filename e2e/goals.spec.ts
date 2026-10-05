import { expect, test } from "@playwright/test";

test("a custom goal can be added, checked in, scored on the grid, edited and removed", async ({
  page,
}) => {
  const name = `E2E water ${Date.now().toString().slice(-6)}`;
  await page.goto("/settings#goals");
  const add = page.locator("form", { hasText: "Add a goal" });
  await add.getByLabel("Goal").fill(name);
  await add.getByLabel("Measured as").selectOption("at_least");
  await add.getByLabel("Target").fill("100");
  await add.getByLabel("Unit / optional").fill("oz");
  await add.getByRole("button", { name: "Add goal" }).click();
  await expect(add.getByRole("status")).toContainText("Goal added");
  await expect(page.locator(".goal-row", { hasText: name })).toContainText(
    `${name} at least 100 oz`,
  );

  await page.goto("/check-in");
  const field = page.getByLabel(`${name} at least 100 oz`);
  await field.fill("120");
  await page.getByRole("button", { name: /check-in/i }).click();
  await expect(page.getByRole("status").first()).toContainText("saved");
  await page.reload();
  await expect(page.getByLabel(`${name} at least 100 oz`)).toHaveValue("120");
  await expect(page.locator(".orders li", { hasText: name })).toContainText(
    "✓",
  );

  await page.goto("/");
  const today = page.locator(".grid-cells [data-today]");
  await expect(today).toHaveAttribute("title", /goals \(\d+%\)/);
  await expect(page.locator(".streak-stats")).toContainText("Day streak");

  await page.goto("/objectives/streaks");
  await expect(page.locator(".goal-strip", { hasText: name })).toContainText(
    "100% overall",
  );

  await page.goto("/settings#goals");
  const row = page.locator(".goal-row", { hasText: name });
  await row.locator("summary").click();
  await row.getByLabel("Target").fill("150");
  await row.getByRole("button", { name: "Save goal" }).click();
  await expect(row.getByRole("status")).toContainText("updated");
  await page.reload();
  await expect(page.locator(".goal-row", { hasText: name })).toContainText(
    "at least 150 oz",
  );

  page.on("dialog", (dialog) => dialog.accept());
  const again = page.locator(".goal-row", { hasText: name });
  await again.locator("summary").click();
  await again.getByRole("button", { name: "Remove goal" }).click();
  await expect(page.locator(".goal-row", { hasText: name })).toHaveCount(0);
});
