import { expect, test } from "@playwright/test";

function isoToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
  }).format(new Date());
}

test("the iPhone Shortcut endpoint fills nutrition without overwriting typed numbers", async ({
  page,
}) => {
  const today = isoToday();
  await page.goto("/settings#health");
  const panel = page.locator("#health");
  await panel.getByRole("button", { name: /Create (a new )?key/ }).click();
  const key = await panel.getByLabel("Your key").inputValue();
  expect(key).toMatch(/^chq_/);

  const send = (body: object, token = key) =>
    page.request.post("/api/nutrition", {
      headers: { Authorization: `Bearer ${token}` },
      data: body,
    });

  expect(
    (await send({ date: today, calories: 1800 }, "chq_wrong")).status(),
  ).toBe(401);
  expect((await send({ date: "nope", calories: 1800 })).status()).toBe(400);

  // Clear any typed nutrition on today's check-in first.
  await page.goto("/check-in");
  for (const label of ["Calories", "Protein / g", "Fiber / g", "Weight / lb"])
    await page.getByLabel(label).fill("");
  await page.getByRole("button", { name: /check-in/i }).click();
  await expect(page.getByRole("status").first()).toContainText("saved");

  const first = await send({
    date: today,
    calories: "1,850",
    protein: 120.4,
    fiber: 22,
  });
  expect(first.status()).toBe(200);
  await page.reload();
  await expect(page.getByLabel("Calories")).toHaveValue("1850");
  await expect(page.getByLabel("Protein / g")).toHaveValue("120.4");
  await expect(page.getByText("came from Apple Health")).toBeVisible();
  await page.goto("/");
  await expect(
    page.locator(".orders li", { hasText: "Calories" }),
  ).toContainText("1,850 kcal · Health");
  await page.goto("/check-in");

  // A later send updates automatic numbers.
  await send({ date: today, calories: 2100, protein: 150, fiber: 30 });
  await page.reload();
  await expect(page.getByLabel("Calories")).toHaveValue("2100");

  // Once typed by hand, a send no longer replaces it.
  await page.getByLabel("Calories").fill("2000");
  await page.getByRole("button", { name: "Update check-in" }).click();
  await expect(page.getByRole("status").first()).toContainText("saved");
  await send({ date: today, calories: 2500, protein: 130, fiber: 30 });
  await page.reload();
  await expect(page.getByLabel("Calories")).toHaveValue("2000");
  // Protein wasn't touched, so it is still automatic and refreshes.
  await expect(page.getByLabel("Protein / g")).toHaveValue("130");

  // Weight: a weight typed in the morning stays, while calories sent that
  // night are still refreshed by later sends.
  await page.getByLabel("Weight / lb").fill("184.4");
  await page.getByRole("button", { name: "Update check-in" }).click();
  await expect(page.getByRole("status").first()).toContainText("saved");
  await send({ date: today, weight: 190, protein: 125 });
  await page.reload();
  await expect(page.getByLabel("Weight / lb")).toHaveValue("184.4");
  // Protein is still automatic, so this send refreshes it too.
  await expect(page.getByLabel("Protein / g")).toHaveValue("125");
  await page.getByLabel("Weight / lb").fill("");
  await page.getByRole("button", { name: "Update check-in" }).click();
  await expect(page.getByRole("status").first()).toContainText("saved");
  await send({ date: today, weight: 183.8 });
  await page.reload();
  await expect(page.getByLabel("Weight / lb")).toHaveValue("183.8");
  await send({ date: today, weight: 183.2 });
  await page.reload();
  await expect(page.getByLabel("Weight / lb")).toHaveValue("183.2");

  // Turning it off kills the key.
  await page.goto("/settings#health");
  await page
    .locator("#health")
    .getByRole("button", { name: /Turn off/ })
    .click();
  await expect(page.locator("#health")).toContainText("No key yet");
  expect((await send({ date: today, calories: 1 })).status()).toBe(401);
});
