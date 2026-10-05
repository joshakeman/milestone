import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

// A generated test image (no real photos in tests): a 900×1200 PNG.
async function testImage(
  page: import("@playwright/test").Page,
  colour: string,
) {
  const base64 = await page.evaluate((fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 900, 1200);
    return canvas.toDataURL("image/png").split(",")[1];
  }, colour);
  return {
    name: "test.png",
    mimeType: "image/png",
    buffer: Buffer.from(base64, "base64"),
  };
}

test("photos upload privately, compare, replace the goal, and delete", async ({
  page,
}) => {
  await page.goto("/objectives/photos");
  const goalForm = page.locator("form", { hasText: "Goal image" });
  await goalForm
    .locator("input[type=file]")
    .setInputFiles(await testImage(page, "#ad9253"));
  await expect(goalForm.locator(".photo-preview")).toBeVisible();
  await goalForm.getByRole("button", { name: "Save goal photo" }).click();
  await expect(goalForm.getByRole("status")).toContainText("Goal photo saved");
  await expect(page.locator(".goal-photo img")).toBeVisible();

  const progressForm = page.locator("form", { hasText: "Pose" });
  for (const colour of ["#1d211f", "#596f55"]) {
    await progressForm
      .locator("input[type=file]")
      .setInputFiles(await testImage(page, colour));
    await expect(progressForm.locator(".photo-preview")).toBeVisible();
    await progressForm
      .getByRole("button", { name: "Save progress photo" })
      .click();
    await expect(progressForm.getByRole("status")).toContainText(
      "Progress photo saved",
    );
  }
  await page.reload();
  await expect(page.locator(".compare img")).toHaveCount(2);
  const src = await page.locator(".compare img").first().getAttribute("src");
  expect(src).toContain("/storage/v1/object/sign/photos/");
  const image = await page.request.get(src!);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toContain("image/jpeg");

  // Replacing the goal keeps exactly one.
  await goalForm
    .locator("input[type=file]")
    .setInputFiles(await testImage(page, "#994f42"));
  await expect(goalForm.locator(".photo-preview")).toBeVisible();
  await goalForm.getByRole("button", { name: "Save goal photo" }).click();
  await expect(goalForm.getByRole("status")).toContainText("Goal photo saved");
  await page.reload();
  await expect(page.locator(".goal-photo img")).toHaveCount(1);

  // Clean up the progress photos this test added.
  page.on("dialog", (dialog) => dialog.accept());
  while ((await page.locator(".photo-grid figure").count()) > 0) {
    const before = await page.locator(".photo-grid figure").count();
    await page
      .locator(".photo-grid figure")
      .first()
      .getByRole("button", { name: "Delete photo" })
      .click();
    await expect(page.locator(".photo-grid figure")).toHaveCount(before - 1);
  }
});

test("photos can't be read without signing in, or from another account's folder", async () => {
  const anon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } },
  );
  const anonList = await anon.storage.from("photos").list("");
  expect(anonList.data ?? []).toHaveLength(0);
  const { data } = await anon.auth.signInWithPassword({
    email: process.env.TEST_EMAIL!,
    password: process.env.TEST_PASSWORD!,
  });
  const foreign = await anon.storage
    .from("photos")
    .upload(
      `${crypto.randomUUID()}/progress/x.jpg`,
      new Blob(["x"], { type: "image/jpeg" }),
    );
  expect(foreign.error).not.toBeNull();
  const own = await anon.from("photos").select("campaign_id");
  expect(own.error).toBeNull();
  expect(data.user).not.toBeNull();
});
