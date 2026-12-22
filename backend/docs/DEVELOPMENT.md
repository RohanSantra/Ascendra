# Backend development conventions

Use Node.js 22.22.0 or newer, ES modules and explicit `.js` extensions on relative imports. Keep the existing four-space indentation, double quotes and LF line endings. Prettier is pinned in the backend; run `npm run format` and `npm run format:check`.

## Adding or changing a capability

1. Find its feature in [MODULES.md](MODULES.md). Keep controller, service, validation and persistence files together in that feature folder.
2. Define the input contract in `*.validation.js`. The shared validator parses a request envelope and stores it in `req.validated`.
3. Implement business invariants in the service. Scope tenant queries, validate referenced resources and pass transaction sessions to every coordinated write.
4. Add a controller using `ApiResponse` and `AppError`. Let centralized error handling format failures.
5. Compose authentication, organization/role middleware, validation and the handler in `*.routes.js`. Preserve the order of checks and binary parsers.
6. Register the router once in `src/routes/index.js` and add meaningful positive, authorization, tenant-isolation and failure tests.
7. Update API/operational documentation and regenerate the route inventory with `npm run docs:inventory`.

Repository files are appropriate for shared query construction, reporting pipelines and persistence projections. A focused service may query its model inside its transaction. Keep model declarations out of services and HTTP handlers out of routes. Use dedicated middleware when a request guard must run before buffering an upload.

## Comment structure

Every module file starts with one JSDoc header identifying the file, its current feature path and its purpose:

```js
/**
 * @file example.service.js
 * @module examples/review/example.service.js
 * @description Reviews submitted examples and records the decision atomically.
 */
```

Document public declarations with a short purpose and the contract a caller needs. Use `@param`, `@returns` and `@throws` when they add useful information. Describe authenticated context, transaction sessions, revision requirements and safe return projections where relevant. Preserve accurate comments around authorization, concurrent updates, retries, history and provider boundaries.

```js
/**
 * Records a review only when the caller can manage the owning organization.
 * A stale revision fails rather than overwriting a concurrent decision.
 * @param {object} context Authenticated organization and reviewer identity.
 * @param {object} input Validated identifier, expected revision and decision.
 * @returns {Promise<object>} Safe review result.
 * @throws {AppError} When access is denied or the revision is stale.
 */
```

Routes document the method, mounted path, purpose and access policy with `@route`, `@description` and `@access`. Model comments explain ownership, retention, indexes and lifecycle constraints. Validation comments describe accepted input rather than claiming that input validation authorizes a user. Engine comments identify units, defaults, rounding and deterministic inputs.

Use short section comments when a file has distinct responsibilities. Inline comments explain why a condition or ordering matters. Avoid repeating the filename in prose, describing obvious assignments or claiming a side effect that the code does not perform. Update comments when a file moves or its behavior changes.

## Validation envelopes

`validateRequest(schema, { body: true })` supplies `{ body: req.body }`. Export a matching envelope, rather than passing a bare body schema. Enable only the sections the schema accepts. Do not replace Express request properties; read the resulting `req.validated` in controllers.

Serializers belong in `*.serializer.js`. They must not expose password hashes, token hashes, private storage keys, confidential notes or unrelated users' data. Select and project only what the caller can see.

## Review and verification

Run `npm run lint`, `npm run format:check` and `npm test`. Run `npm run test:coverage` for business changes and affected real-API browser journeys when an HTTP contract changes. [TESTING.md](TESTING.md) describes test isolation and the latest evidence.

Keep API paths and model/collection names stable during source reorganization. A model/index/data migration is a separate reviewed operation. Record important boundary decisions in [ADRs](adr/README.md); small refactors do not need an ADR.
