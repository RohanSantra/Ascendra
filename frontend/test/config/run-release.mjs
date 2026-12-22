import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { preview } from "vite";
import { playwrightPort } from "./playwright.smoke.config.js";

if (process.argv[2] === "preview") {
  await preview({
    build: { outDir: process.env.ASCENDRA_RELEASE_TEST_DIST ?? "dist" },
    preview: { host: "127.0.0.1", port: playwrightPort, strictPort: true }
  });
} else {
  const tempRoot = resolve(tmpdir());
  const outDir = mkdtempSync(join(tempRoot, "ascendra-release-"));
  const env = { ...process.env, ASCENDRA_RELEASE_TEST_DIST: outDir };

  function run(args, options) {
    const result = spawnSync(process.execPath, args, {
      stdio: "inherit",
      env: options
    });
    if (result.error) throw result.error;
    return result.status ?? 1;
  }

  try {
    process.exitCode = run(
      ["node_modules/vite/bin/vite.js", "build", "--outDir", outDir],
      {
        ...env,
        VITE_RECAPTCHA_V2_SITE_KEY: "release-test-site-key",
        VITE_GOOGLE_CLIENT_ID: ""
      }
    );
    if (process.exitCode === 0) {
      process.exitCode = run(
        [
          "node_modules/@playwright/test/cli.js",
          "test",
          "--config=test/config/playwright.release.config.js",
          ...process.argv.slice(2)
        ],
        env
      );
    }
  } finally {
    if (dirname(outDir) === tempRoot)
      rmSync(outDir, { recursive: true, force: true });
  }
}
