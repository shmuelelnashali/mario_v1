import { defineConfig, devices } from "@playwright/test";

const port = process.env.PLAYWRIGHT_PORT ?? "3005";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${port}`;
const authFile = "e2e/.auth/user.json";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }]]
    : [["list"]],
  use: {
    baseURL,
    // Fail a stuck click/fill fast instead of waiting for the whole test timeout.
    actionTimeout: 15_000,
    trace: "on-first-retry",
  },
  webServer: {
    command: `pnpm exec next start --port ${port}`,
    url: baseURL,
    // Always start from the current `.next` artifact (avoids stale local servers).
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: "smoke",
      testMatch: /home\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "management",
      testMatch:
        /management-happy-path\.spec\.ts|hierarchy-editor\.spec\.ts|a11y-management\.spec\.ts/,
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        storageState: authFile,
      },
    },
  ],
});
