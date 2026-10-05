import { expect, test } from "@playwright/test";

test("Connect Strava sends you to Strava's sign-in with this site's callback", async ({
  page,
  baseURL,
}) => {
  await page.goto("/settings");
  const connect = page.getByRole("link", { name: "Connect Strava" });
  await expect(connect).toBeVisible();
  const response = await page.request.get("/strava/connect", {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(307);
  const location = new URL(response.headers()["location"]);
  expect(location.origin).toBe("https://www.strava.com");
  expect(location.pathname).toBe("/oauth/authorize");
  expect(location.searchParams.get("scope")).toBe("activity:read_all");
  expect(location.searchParams.get("redirect_uri")).toBe(
    `${new URL(baseURL!).origin}/strava/callback`,
  );
  expect(location.searchParams.get("state")).toMatch(/^[0-9a-f-]{36}$/);
});

test("a Strava callback without the matching state is refused", async ({
  page,
}) => {
  await page.goto(
    "/strava/callback?code=fake&state=wrong&scope=read,activity:read_all",
  );
  await expect(page).toHaveURL(/\/settings\?strava=expired/);
  await expect(page.locator("#strava")).toContainText("sign-in expired");
});
