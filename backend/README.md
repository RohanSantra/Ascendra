# Ascendra backend

Express 5 and Mongoose API for Ascendra's multi-organization training platform. JavaScript ES modules, Zod request validation, JWT/session authentication, private Cloudinary uploads and transactional notification delivery share a feature-oriented modular monolith.

## Start locally

Use Node.js **22.22.0 or newer** and a MongoDB replica set. From this directory:

```powershell
npm ci
Copy-Item .env.example .env
# Configure required environment values before starting.
npm run dev
```

Do not overwrite an existing `.env`. Required configuration: `CLIENT_URL`, `MONGODB_URI`, `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. Configure SMTP/Cloudinary when exercising provider workflows. The default API is `http://localhost:5000/api/v1`. See [SETUP.md](docs/SETUP.md).

## Verify and maintain

```text
npm run lint
npm run format:check
npm test
npm run test:coverage
npm run docs:inventory
```

`npm run format` applies the checked-in formatter. `npm run bootstrap` initializes only the first platform administrator; tenant administration uses a separate identity and organization-application workflow.

## Source organization

`src/app.js` configures HTTP; `src/server.js` connects the database, starts workers and handles shutdown. `src/routes/index.js` composes public API paths. `src/modules/` groups features and their controller/service/model/validation/repository files together. Assessments, notifications, professional documents and dashboard reports have dedicated feature subfolders.

Read the [architecture](docs/ARCHITECTURE.md), [module catalog](docs/MODULES.md) and [development/comment conventions](docs/DEVELOPMENT.md) before extending a module. Lint checks these boundaries and module documentation.

## Documentation

[Documentation index](docs/README.md) covers setup, architecture, API, database, security, testing and operations. [CONTRIBUTING.md](CONTRIBUTING.md) describes the contribution workflow. Cross-stack guides live in the [root documentation index](../docs/README.md).

The backend supports identity and tenant membership, trainer evidence/scoring and matching, assignments, curriculum/course delivery, assessments/questionnaires, progress/certification, analytics, audit, calendars, notifications, support and administration. See [API contracts](docs/API.md) and [registered operations](docs/openapi.yaml).

## Operational notes

No production migration or deployment is required for the source-folder changes. Live SMTP/Cloudinary credentials remain an environment validation item; mocked tests do not certify providers. See [OPERATIONS.md](docs/OPERATIONS.md).

`LICENSE` contains MIT text while `package.json` declares ISC. The owner must resolve this existing mismatch before redistribution.
