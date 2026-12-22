# Backend testing

## Commands

Run from the backend with Node.js `>=22.22.0`:

```text
npm run lint
npm run format:check
npm test
npm run test:coverage
```

`npm test` discovers `test/**/*.test.js` with concurrency four. Coverage uses Node's native instrumentation and includes `src/**/*.js` rather than inflating results with test fixtures. Run a focused file with `node --test test/integration/lms/workspaceConnections.integration.test.js`.

The suite contains configuration, middleware, response/error, domain, controller, service, model and real HTTP workflow tests. Integration fixtures use isolated MongoDB replica sets through `mongodb-memory-server`; they do not use the configured development database. The first run may need to download a MongoDB binary.

## Test environment and isolation

Tests needing application imports supply test-only required configuration before importing them. Keep test secrets synthetic. When running a command that imports all application files, supply `CLIENT_URL`, `MONGODB_URI`, `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` if the process does not already have them. A deliberately unreachable loopback URI is suitable for import-only checks; integration helpers connect to their own temporary replica sets.

Do not globally force `NODE_ENV=test` when running the entire suite: configuration tests intentionally verify missing/default environment behavior. Restore stubs, close HTTP servers, end sessions and stop temporary databases in teardown. Do not point fixture cleanup helpers at a development or production database.

## Behavioral coverage

The backend suite exercises account/session lifecycle, platform/tenant identity separation, membership applications/invitations/history, evidence submission/review and scoring, matching/configuration/assignments, course/material/curriculum publication, enrollment policies/deadlines, private learning/progress, attempts/question banks/questionnaires, certifications, reports/analytics, audit immutability, support/confidential routing, calendar reminders, account notifications, fanout/outbox retries and settings/user administration.

New regression checks cover professional-profile request envelopes and revision conflicts, safe serialization, explicit upload-intent mismatch, legacy public-ID confirmation and image certificate resource types. Existing provider-format and self-lockout tests retain the current `415` and self-protection contracts. Seven baseline failures were investigated before recording the final result.

## Browser journeys using the real API

The following harnesses start an isolated API and MongoDB replica set, plus the local frontend. Run them separately after the backend suite to avoid resource contention:

```text
node test/e2e/learning-journey.browser.js
node test/e2e/assessment-workflows.browser.js
node test/e2e/trainer-matching.browser.js
node test/e2e/membership-journey.browser.js
```

They cover study/resource/resume, assessment/question-bank/questionnaire, evidence/matching/assignment and membership ending/reapplication workflows. They use private provider test doubles and are not live provider certification. Their normal ports are documented in the harness source; close conflicting local test servers first.

## Latest verification

Fresh results, application coverage, API/model parity, import checks and the documentation-link audit for November 22, 2026 are recorded in [the backend organization report](../../docs/backend-organization/README.md). Treat that report as evidence from the named source state, rather than a guarantee about future changes or production data.

## Adding meaningful tests

Test externally observable behavior: correct scope/role, malformed input, ownership, stale revision, concurrency, transactional rollback and private projections. For provider workflows include expiry, metadata/owner mismatch, retry idempotency and failed verification. Avoid tests that only duplicate an implementation statement or assertions weakened to conceal a regression. Lint enforces file/layer/comment conventions; workflow tests verify that the organized modules still function together.
