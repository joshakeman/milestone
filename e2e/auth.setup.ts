import { test as setup } from "@playwright/test";

setup("sign in as the test account", async ({ page }) => {
  const email = process.env.TEST_EMAIL;
  const password = process.env.TEST_PASSWORD;
  if (!email || !password)
    throw new Error("Add TEST_EMAIL and TEST_PASSWORD to .env.local.");
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await page.context().storageState({ path: "e2e/.auth/test.json" });
});
