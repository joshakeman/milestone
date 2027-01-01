import { expect, test } from "@playwright/test";

function isoToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
  }).format(new Date());
}

test("hours: manual entries and Session's Shortcut add up once", async ({
  page,
}) => {
  const today = isoToday();
  // A goal of this run's own, so the test needs nothing set up beforehand.
  const name = `E2E hours ${Date.now().toString().slice(-6)}`;
  const goalKey = name.toLowerCase().replace(/ /g, "-");
  await page.goto("/objectives/long-term");
  await page.getByText("Add a long-term goal").click();
  const form = page
    .locator("details", { hasText: "Add a long-term goal" })
    .locator("form");
  await form.getByLabel("Goal").fill(name);
  await form.getByLabel("Unit").fill("hours");
  await form.getByLabel("Target", { exact: true }).fill("10");
  await form.getByRole("button", { name: "Add goal" }).click();
  const goal = page.getByRole("region", { name });
  await expect(goal).toBeVisible();
  const total = async () =>
    parseFloat(
      (await goal.locator(".stat-number").first().innerText()).replace(
        /,/g,
        "",
      ),
    );
  const before = await total();

  // Manual: 1 h 30 m.
  await goal.getByLabel("Hours").fill("1");
  await goal.getByLabel("Minutes").fill("30");
  await goal.getByLabel("Note").fill("e2e manual");
  await goal.getByRole("button", { name: "Add" }).click();
  await expect(goal.getByRole("status")).toContainText("Added");
  await expect.poll(total).toBeCloseTo(before + 1.5, 1);
  await expect(goal.getByText("1h 30m")).toBeVisible();

  // Shortcut: a 25-minute session, sent twice (Mac and iPhone) counts once.
  await page.goto("/settings#health");
  await page
    .locator("#health")
    .getByRole("button", { name: /Create (a new )?key/ })
    .click();
  const key = await page.locator("#health").getByLabel("Your key").inputValue();
  const send = (body: object, token = key) =>
    page.request.post("/api/progress", {
      headers: { Authorization: `Bearer ${token}` },
      data: body,
    });
  const session = {
    goal: goalKey,
    seconds: 1500,
    date: `${today}T10:25:00-04:00`,
    id: `e2e-${Date.now()}`,
    note: "e2e session",
  };
  expect((await send(session, "chq_wrong")).status()).toBe(401);
  expect((await send({ ...session, goal: "nope" })).status()).toBe(404);
  expect((await send({ ...session, seconds: "abc" })).status()).toBe(400);
  expect((await send(session)).status()).toBe(200);
  expect((await send(session)).status()).toBe(200);
  expect(
    await (await send({ ...session, id: "short", seconds: 20 })).json(),
  ).toMatchObject({ skipped: "too short" });
  await page.goto("/objectives/long-term");
  await expect.poll(total).toBeCloseTo(before + 1.5 + 25 / 60, 1);
  await expect(goal.getByText("e2e session")).toHaveCount(1);

  // Today shows the goal.
  await page.goto("/");
  await expect(page.getByText(`${name} / 10 hours`)).toBeVisible();

  // Clean up this run's entries.
  await page.goto("/objectives/long-term");
  page.on("dialog", (d) => d.accept());
  for (const text of ["e2e session", "e2e manual"]) {
    await goal
      .locator(".log-list li", { hasText: text })
      .getByRole("button", { name: /Delete/ })
      .click();
    await expect(goal.getByText(text)).toHaveCount(0);
  }
  await expect.poll(total).toBeCloseTo(before, 1);
  await goal.getByText("Edit goal").click();
  await goal.getByRole("button", { name: "Remove goal" }).click();
  await expect(page.getByRole("region", { name })).toHaveCount(0);

  await page.goto("/settings#health");
  await page
    .locator("#health")
    .getByRole("button", { name: /Turn off/ })
    .click();
  await expect(page.locator("#health")).toContainText("No key yet");
});
