# Backend architecture

Ascendra is an Express 5 modular monolith using JavaScript ES modules, Mongoose and Zod. The HTTP API, background delivery workers and command-line operations share the same domain modules. The frontend communicates through the versioned HTTP API.

## Application boundaries

- `src/app.js` configures HTTP middleware and `/api/{API_VERSION}` routes. Importing it does not connect to MongoDB or start workers.
- `src/server.js` connects the database before listening, runs reminder/outbox processing and owns graceful shutdown.
- `src/routes/index.js` composes feature routers. A source-folder move must not change a public endpoint or middleware order.
- `src/config/` loads environment values and database configuration.
- `src/core/` contains shared errors, responses, constants, runtime context and utilities.
- `src/middleware/` contains application-wide HTTP concerns.
- `src/modules/` owns business capabilities. See [MODULES.md](MODULES.md).

## Feature structure

Keep related files together by capability. A simple feature can keep its files at its module root. A module with several capabilities groups each complete family into a subfolder:

```text
modules/assessments/
    assessment/          assessment authoring and publication
    assessmentAttempt/   learner attempts and evaluation
    questionBank/        reusable questions
    questionnaire/       forms and private responses
    shared/              embedded question schema

modules/dashboards/organizationAdmin/
    announcements/       controller, service and repository together
    coursePerformance/
    evidence/
    feedback/
    learning/
    matching/
    membership/
    overview/
    performance/
    reporting/
    requirements/
    trainerPerformance/
    organizationDashboard.routes.js
    organizationDashboard.reporting.routes.js
```

The organization dashboard root contains router composition. Reports live in their feature folders. Platform operations analytics lives under `dashboards/platformAdmin/operations/`; tenant analytics lives under `dashboards/learningAnalytics/`.

## File responsibilities

| File | Responsibility |
| --- | --- |
| `*.routes.js` | Compose HTTP methods, paths, authorization, validation and handlers. |
| `*.middleware.js`, `*.authorization.js` | Resolve request context, enforce HTTP access boundaries and parse uploads. |
| `*.validation.js` | Define Zod field contracts and complete `{ body, params, query, headers }` envelopes. |
| `*.controller.js` | Read authenticated/validated request data, call services and construct responses. |
| `*.service.js` | Enforce business rules and resource access, coordinate transactions and external adapters. |
| `*.repository.js` | Encapsulate reusable or complex persistence queries. |
| `*.model.js` | Define persistence schemas, indexes, hooks and model registration. |
| `*.schema.js` | Define an embedded schema reused by models. |
| `*.serializer.js`, `*.mapper.js` | Project safe API data or map records into domain inputs. |
| `*.engine.js` | Perform deterministic calculations without database or HTTP dependencies. |
| `*.storage.js` | Integrate private storage and verify provider metadata or bytes. |

Services can use Mongoose models directly for focused transactional workflows; a repository is useful when it owns reusable queries. Do not add empty repositories or one-line forwarding layers to every feature. Cohesive models such as questionnaire/response and support case/message/attachment can share a model file.

Notification fanout, deadline dispatch and evidence upload-intent schemas live in model files. Account notification preferences are separate from delivery-outbox persistence. Support attachment downloads authorize the parent case in the service before reading private bytes.

## Request and side-effect flow

Global middleware sets security headers, CORS, request context, rate limits and timeouts. Authentication resolves a live session and identity. Organization middleware validates the selected tenant and approved membership. Route validation writes parsed values to `req.validated`; controllers delegate to services. Services check ownership and lifecycle state even when the caller passed route-level authorization.

Coordinated database changes, audit events and notification outbox records share transaction sessions. Cloudinary uploads and SMTP delivery cannot participate in MongoDB transactions; they use intent verification, idempotency, retries and post-commit cleanup. The notification worker processes reminder discovery, fanout and individual deliveries in sequence.

## Compatibility and enforcement

The November 22, 2026 organization pass retained all 227 HTTP operations and the field/index/collection metadata of all 47 registered models. No database migration is required for file relocation. See [verification evidence](../../docs/backend-organization/README.md).

`npm run lint` checks module documentation and prevents schemas in services, persistence imports in controllers, business-service imports in routes and inline Zod declarations in routes/controllers. `npm run format:check` checks formatting. [DEVELOPMENT.md](DEVELOPMENT.md) explains how to extend these conventions.
