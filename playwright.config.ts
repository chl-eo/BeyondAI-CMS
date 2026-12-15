import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";
import { getTestDatabaseUrl } from "./src/server/database/environment";

const testDatabaseUrl = getTestDatabaseUrl(process.env);

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: true,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 5"] },
    },
  ],
  webServer: {
    command: "node --import tsx scripts/setup-browser-tests.ts && npm run build && npm run start -- --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      BETTER_AUTH_URL: "http://127.0.0.1:3100",
      BETTER_AUTH_SECRET: "local-browser-test-session-secret-for-isolated-fixtures",
      MINDSPIRE_BROWSER_TESTS: "1",
      DATABASE_URL: testDatabaseUrl,
    },
  },
});
