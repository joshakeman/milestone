import { expect, test } from "@playwright/test";

// The test account never connects for real: that would put test runs on the
// owner's Garmin calendar. This only checks a bad key is refused cleanly.
test("Intervals.icu refuses a bad key without connecting", async ({ page }) => {
  await page.goto("/settings");
  const panel = page.locator("#intervals");
  await expect(panel).toContainText("Garmin calendar");
  await panel.getByLabel("Intervals.icu API key").fill("not-a-real-key-123456");
  await panel.getByRole("button", { name: "Connect" }).click();
  await expect(panel.getByRole("status")).toContainText("rejected the API key");
  await page.reload();
  await expect(panel.getByRole("button", { name: "Connect" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Sync now" })).toHaveCount(0);
});
