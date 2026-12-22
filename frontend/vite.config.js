import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { visualizer } from "rollup-plugin-visualizer";

const sourceDirectory = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      "@": sourceDirectory
    }
  },
  server: { watch: { ignored: ["**/test/results/**", "**/test/reports/**"] } },
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === "analyze"
      ? [
          visualizer({
            filename: "dist/stats.html",
            open: true,
            gzipSize: true,
            brotliSize: true
          })
        ]
      : [])
  ],
  build: {
    rolldownOptions: {
      output: {
        // Keep cacheable runtime code separate; PDF processing remains on-demand.
        strictExecutionOrder: true,
        codeSplitting: {
          groups: [
            {
              name: "react-runtime",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 20
            },
            {
              name: "pdf-fonts",
              test: /node_modules[\\/]@pdf-lib[\\/]fontkit[\\/]/,
              priority: 30
            },
            {
              name: "pdf-core",
              test: /node_modules[\\/](pdf-lib|pako|regenerator-runtime)[\\/]/,
              priority: 20
            }
          ]
        }
      }
    }
  },
  test: {
    environment: "jsdom",
    env: {
      VITE_GOOGLE_CLIENT_ID: "",
      VITE_RECAPTCHA_V2_SITE_KEY: ""
    },
    setupFiles: ["./test/setup/vitest.setup.js"],
    clearMocks: true,
    restoreMocks: true,
    include: ["test/unit/**/*.{test,spec}.{js,jsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov", "json-summary"],
      reportOnFailure: true,
      reportsDirectory: "./test/reports/coverage",
      include: ["src/**/*.{js,jsx}"]
    }
  }
}));
