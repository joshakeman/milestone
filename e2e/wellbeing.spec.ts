import { expect, test } from "@playwright/test";

test("a well-being score saves on the check-in and shows on the chart", async ({
  page,
}) => {
  await page.goto("/check-in");
  const scale = page.locator(".wellbeing-field");
  await scale.getByText("7", { exact: true }).click();
  await page.getByRole("button", { name: /check-in/i }).click();
  await expect(page.getByRole("status").first()).toContainText("saved");
  await page.reload();
  await expect(scale.locator('input[value="7"]')).toBeChecked();

  await page.goto("/objectives/wellbeing");
  await expect(page.locator(".panel", { hasText: "Today" })).toContainText("7");
  await expect(page.locator(".wellbeing-chart circle").first()).toBeVisible();
  await page.goto("/");
  await expect(page.locator(".streak-stats")).toContainText(
    "Well-being, 7 days",
  );
});
