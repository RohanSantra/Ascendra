import base from "./playwright.smoke.config.js";

// Exercise the full suite against built assets, including actual lazy PDF chunks.
export default {
  ...base,
  // The component-only fixture is served by Vite's dev server and is
  // intentionally excluded from the production preview build.
  grepInvert:
    /available captions are selectable and player hotkeys do not capture lesson notes/,
  webServer: {
    ...base.webServer,
    command: "node test/config/run-release.mjs preview",
    // Reuse an explicitly started preview server on local runs. This avoids
    // Windows child-process shutdown hangs after Chromium has finished.
    reuseExistingServer: !process.env.ASCENDRA_RELEASE_TEST_DIST
  }
};
