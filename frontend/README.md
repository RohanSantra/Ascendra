# Ascendra frontend

React 19 / Vite application for organization administration, trainer development and learner delivery. This is an integrated application using the configured backend; API fixtures live only in tests.

Frontend tests live under `test/`: unit tests are grouped by their related source feature in `test/unit/`, shared Vitest setup is in `test/setup/`, Playwright configs are in `test/config/`, and browser tests are grouped under `test/e2e/fixtures/`, `test/e2e/smoke/` and `test/e2e/live/`. Browser results and HTML reports stay under `test/results/` and `test/reports/`.

## Setup

Use Node **>=22.22.0** and npm >=10. Run `npm ci`, copy `.env.example` to `.env.local`, configure `VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID` and the public `VITE_RECAPTCHA_V2_SITE_KEY`, then `npm run dev`. Configure matching Google/reCAPTCHA settings and SMTP on the backend. Both email/password and first-time Google signup verify email with a one-time code. Public VITE values are bundled into browser code; never place provider secrets in frontend variables. Install Chromium once with `npx playwright install chromium` for browser checks.

## Workspaces and integration

- `/workspace`: organization hub, member directory/detail/history, membership reviews and ending, trainer eligibility/evidence/matching/assignments, course studio/curriculum, assessments/question bank/questionnaires, reports, calendar, support, audit, settings and account profiles.
- `/learn`: learning dashboard, discovery, enrolled study/resume/progress, assessments, questionnaires, calendar, achievements and feedback. The shared theme uses Inter and JetBrains Mono in light/dark modes.
- Platform administration stays separate from tenant learning. Backend authorization remains authoritative.
- Secondary actions use accessible desktop dialogs and mobile bottom sheets with bounded scrolling and focus management. Application buttons explain missing documents through a dialog instead of silently disabling them.
- Profile photos, resume/qualification documents, optional organization application documents and private viewers use backend-authorized upload/access flows. Required documents are enforced by the backend before joining.
- Formal membership ending uses a reason and confirmation. Rejoining preserves immutable history and requires fresh approval; trainer eligibility is reviewed separately.
- Certificate downloads lazy-load PDF/font processing and local licensed Unicode fonts. Mixed Latin/Devanagari text uses measured wrapping and positioned vector glyphs; unsupported scripts give an explicit error. Devanagari outlines print accurately but are not selectable PDF text. There is no custom-template administration or server PDF renderer.

## Commands

`npm run lint`, `npm run format:check`, `npm test`, `npm run test:coverage`, `npm run build` and `npm run test:e2e` validate the application. `npm run analyze` provides bundle analysis. `npm run check` runs lint, formatting, unit tests and build.

The full default Playwright suite uses intercepted APIs. Separate real UI/API/disposable-MongoDB journeys run from backend with `node test/e2e/phase3Browser.js`, `phase5Browser.js`, `phase6Browser.js` and `finalMembershipBrowser.js`. These harnesses own loopback servers and clean up their test databases. Provider substitutions in a harness are not live SMTP/Cloudinary validation.

See [documentation index](../docs/README.md), [architecture overview](../docs/architecture/overview.md), [API overview](../docs/api/overview.md), [current status & known gaps](../docs/development/status-and-gaps.md) and [deployment checklist](../docs/deployment/checklist.md). Live provider, sustained-load and comprehensive accessibility acceptance remain deployment gates.
