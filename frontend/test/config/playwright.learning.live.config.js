import { defineConfig, devices } from "@playwright/test";

// Started by the backend's learning completion browser harness with an isolated API/database.
export default defineConfig({
  testDir: "../e2e/live",
  outputDir: "../results",
  testMatch: "learning-completion.flow.js",
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4174",
    ...devices["Desktop Chrome"],
    screenshot: "only-on-failure",
    trace: "retain-on-failure"
  }
});
