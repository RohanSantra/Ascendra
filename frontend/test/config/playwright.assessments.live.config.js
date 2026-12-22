import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "../e2e/live",
  outputDir: "../results",
  testMatch: "assessment-authoring.flow.js",
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    actionTimeout: 10000,
    baseURL: "http://127.0.0.1:4175",
    ...devices["Desktop Chrome"],
    screenshot: "only-on-failure",
    trace: "retain-on-failure"
  }
});
