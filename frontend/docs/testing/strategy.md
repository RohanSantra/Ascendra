# Testing strategy

## Unit and component tests

Vitest, jsdom and Testing Library cover pure utilities, validation, state
transitions and accessible user interactions. Test observable behaviour rather
than implementation details.

## API mocking

MSW is available for isolated API tests. Add handlers for confirmed API
contracts; do not invent production endpoints in mock fixtures.

## End-to-end tests

Playwright currently targets Chromium. E2E tests should cover complete
user-visible workflows after backend contracts and test data are available.

## Performance

Use Lighthouse and Web Vitals against production builds. Initial targets:

- LCP: <= 2.5 seconds
- INP: <= 200 ms
- CLS: <= 0.1

Treat these as measurement goals, not achieved results.

## Backend load testing

Use k6 for concurrent API traffic, tenant-isolation scenarios, upload and
streaming tests. Browser performance testing and backend load testing measure
different layers.
