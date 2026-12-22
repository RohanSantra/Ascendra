# Frontend tests

Tests are grouped by test type and subject. Keep the names descriptive and put
fixtures, browser configuration, helpers, and generated output in their
dedicated directories.

```text
test/
  config/       Playwright profiles for smoke, release, and live UAT
  e2e/
    fixtures/   Shared browser fixtures and API test helpers
    live/       Browser journeys against an isolated real API and database
    smoke/      Mocked UI behavior, role, accessibility, and viewport checks
  performance/  Local production asset burst checks
  reports/      Generated Playwright HTML reports (ignored by Git)
  results/      Screenshots, traces, videos, and per-test artifacts (ignored)
  setup/        Vitest setup
  unit/         Vitest unit and component tests, grouped by feature
```

Run the fast frontend gate from `frontend/`:

```text
npm run check
```

Run browser checks against the optimized production build:

```text
npm run test:e2e:release
```

The captions interaction test uses a component fixture served only by Vite's
development server, so it is excluded from the release suite. Run it directly
when checking captions and keyboard handling:

```text
npx playwright test --config=test/config/playwright.smoke.config.js --grep "available captions are selectable and player hotkeys do not capture lesson notes"
```

Run the isolated API-backed journeys from `backend/`:

```text
node test/e2e/learning-journey.browser.js
node test/e2e/assessment-workflows.browser.js
node test/e2e/trainer-matching.browser.js
node test/e2e/membership-journey.browser.js
```

Run the local production asset burst check after `npm run build`:

```text
npm run test:performance
```

The performance command starts its own loopback-only Vite preview, runs 12
concurrent virtual users by default, checks the entry page and production JS/CSS
assets, and shuts the preview down. Set `ASCENDRA_PERF_USERS` and
`ASCENDRA_PERF_ITERATIONS` to adjust the bounded workload. It does not call
external providers or a development/production API.
