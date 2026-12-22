# Contributing

Read [setup](docs/SETUP.md), the [module catalog](docs/MODULES.md) and [development conventions](docs/DEVELOPMENT.md). Trace the route, validation, controller, service and model/repository before changing behavior. Keep related capability files together rather than creating controller/service/route directory trees.

Use explicit ESM imports, `AppError`, `ApiResponse`, shared authentication and request validation. Establish tenant identity from authenticated context, scope database access and validate resource references. Preserve transaction sessions across coordinated changes, audit records and notification outbox writes.

Document each module file's purpose and public contracts. Comments explain business/security/concurrency constraints and must remain accurate when code moves. Format with `npm run format`.

Before submitting a change, run `npm run lint`, `npm run format:check` and `npm test`. Business changes also need meaningful regression tests and `npm run test:coverage`; HTTP workflow changes may need the affected browser harnesses. See [TESTING.md](docs/TESTING.md).

Update relevant API/database/operations documentation with the code. Run `npm run docs:inventory` after route/model changes and reconcile [openapi.yaml](docs/openapi.yaml). Record significant decisions in [ADRs](docs/adr/README.md).

Keep changes focused and explain the trigger, resulting behavior, validation and material limitations in the PR. Do not include `.env`, credentials, private documents or temporary logs. Report exploitable security issues privately to the maintainers.
