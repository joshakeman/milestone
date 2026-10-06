import { defineConfig, devices } from "@playwright/test";

// Signed-in browser tests run as the dedicated test account from .env.local
// (TEST_EMAIL / TEST_PASSWORD). Row-level security keeps it in its own campaign.
process.loadEnvFile?.(".env.local");

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  // The live site can be slow on the first request after a deploy.
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "phone",
      use: { ...devices["Pixel 7"], storageState: "e2e/.auth/test.json" },
      dependencies: ["setup"],
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run dev",
        url: "http://localhost:3000/login",
        reuseExistingServer: true,
      },
});
