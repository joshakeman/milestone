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
  await again.getByRole("button", { name: "Drop goal" }).click();
  await expect(page.locator(".goal-row", { hasText: name })).toHaveCount(0);
});

test("built-in goals can be renamed, re-targeted, dropped and restored", async ({
  page,
}) => {
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/settings#goals");
  const protein = page.locator(".goal-row", { hasText: "Protein" });
  await protein.locator("summary").click();
  await protein.getByLabel("Goal").fill("Protein intake");
  await protein.getByLabel("Target / g").fill("170");
  await protein.getByRole("button", { name: "Save goal" }).click();
  await expect(protein.getByRole("status")).toContainText("updated");
  await page.reload();
  await expect(
    page.locator(".goal-row", { hasText: "Protein intake" }),
  ).toContainText("Protein intake at least 170 g");

  const soda = page.locator(".goal-row", { hasText: "No soda" });
  await soda.locator("summary").click();
  await soda.getByRole("button", { name: "Drop goal" }).click();
  await expect(
    page.locator(".goal-dropped", { hasText: "No soda" }),
  ).toBeVisible();
  await page.goto("/check-in");
  await expect(page.getByText("Soda consumed?")).toBeHidden();
  await expect(page.locator(".orders li", { hasText: "soda" })).toHaveCount(
    0,
  );

  // Put both back the way they were.
  await page.goto("/settings#goals");
  await page
    .locator(".goal-dropped", { hasText: "No soda" })
    .getByRole("button", { name: "Restore" })
    .click();
  await expect(
    page.locator(".goal-row", { hasText: "No soda" }),
  ).toBeVisible();
  // Matches before and after the name changes back.
  const renamed = page.locator(".goal-row", { hasText: /Protein/ });
  await renamed.locator("summary").click();
  await renamed.getByLabel("Goal").fill("Protein");
  await renamed.getByLabel("Target / g").fill("130");
  await renamed.getByRole("button", { name: "Save goal" }).click();
  await expect(renamed.getByRole("status")).toContainText("updated");
  await page.reload();
  await expect(
    page.locator(".goal-row", { hasText: "Protein at least 130 g" }),
  ).toBeVisible();
});
