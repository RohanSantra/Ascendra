import { defineConfig, devices } from "@playwright/test";

const isCI = process.env.CI === "true";
export const playwrightPort = Number(
  process.env.ASCENDRA_PLAYWRIGHT_PORT || 4174
);

export default defineConfig({
  testDir: "../e2e/smoke",
  outputDir: "../results",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : 3,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "../reports/html" }]
  ],
  use: {
    baseURL: `http://127.0.0.1:${playwrightPort}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure"
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ],
  webServer: {
    command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${playwrightPort} --strictPort`,
    url: `http://127.0.0.1:${playwrightPort}`,
    // Tests mock provider-backed auth; never inherit real local CAPTCHA/OAuth IDs.
    env: {
      VITE_RECAPTCHA_V2_SITE_KEY: "",
      VITE_GOOGLE_CLIENT_ID: "",
      VITE_APP_ENV: "test"
    },
    cwd: "../..",
    reuseExistingServer: false,
    timeout: 30_000
  }
});
