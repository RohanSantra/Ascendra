# Backend operations

## Deployment

Install the lockfile with `npm ci` on Node.js `>=22.22.0`. Configure the required environment values, use a MongoDB replica set and run `npm start` under a process supervisor that forwards termination signals. `src/server.js` connects MongoDB before listening and closes HTTP/database resources on shutdown with a bounded timeout.

Serve production traffic over HTTPS. Match `CLIENT_URL` to the frontend origin and use independent signing secrets. Review same-site refresh-cookie requirements, proxy trust, rate-limit storage and database permissions before scaling. Secrets belong in the deployment environment, not source control or logs.

## Health and background work

- `GET /api/v1/health/live` checks process liveness.
- `GET /api/v1/health/ready` considers shutdown state and MongoDB connectivity.
- Readiness does not validate SMTP or Cloudinary.
- A worker cycle runs approximately every 15 seconds, sequentially discovering calendar/deadline reminders, expanding notification audiences and processing deliveries.
- An in-process flag prevents overlapping cycles. Persisted leases, recipient cursors, idempotency keys and transactional outbox writes coordinate retries/concurrent workers.

Inspect pending/failed deliveries and fanout jobs through notification operations. Requeueing a delivery means it is queued, not sent. Retry actions require authorization and an audit reason. Platform communications contain generic platform content; tenant-confidential notification payloads are not accepted for platform-wide fanout.

## Initial setup and operational scripts

| Script | Effect |
| --- | --- |
| `scripts/bootstrap.js` | Transactionally creates only the initial platform administrator; preserves existing valid setup. |
| `scripts/audit-identity-overlap.js` | Reports overlapping platform/tenant identity state for review. |
| `scripts/audit-database-readiness.js` | Reports persisted data/index readiness; inspect script options before use. |
| `scripts/grant-initial-platform-permissions.js` | Changes initial administrator permissions when explicitly invoked for that purpose. |
| `scripts/validate-providers.js` | Checks configured providers; live modes depend on local credentials/test assets. |
| `scripts/seed-demo-data.js` | Writes demo data; see its [runbook](../scripts/README-seed-demo-data.md). |
| `scripts/export-api-reference.js` | Imports routers and exports metadata without connecting to the database. |

Review the target environment and each script's arguments before executing write operations. Source reorganization requires no schema or data migration. This verification pass did not run bootstrap, seed, permission grants or production migrations.

## Provider validation

Unit/integration/browser tests replace provider requests with controlled metadata or bytes. They verify application behavior and cannot establish that live credentials work. The existing user instruction is to continue implementation and record provider failures. Earlier live SMTP authentication and Cloudinary failures remain unresolved until valid local credentials/assets are supplied; do not mark live delivery as verified on the strength of mocked tests.

Do not paste credentials into issues or reports. Provider checks should use designated test identities/assets. No email was sent and no production provider state was changed during the backend organization pass.

## Database and recovery

Maintain backups and test restoration for the deployed MongoDB environment. Review index creation/rebuilds as an operational change, especially on large collections. Use the model metadata inventory to compare expectations; it is not a substitute for inspecting actual production indexes.

Preserve append-only audit and membership history, curriculum snapshots and issued/revoked certificates during recovery. Cloudinary and MongoDB are separate systems: validate private asset references after a restore and handle post-commit cleanup failures without losing committed metadata.

## Known operational limits

The repository does not configure a shared rate-limit store, centralized log aggregation, production backup automation or a full tracing/alerting stack. Readiness covers the database rather than all optional dependencies. Raw professional-document metadata verification is not content scanning. OpenAPI currently documents registered operations and selected contracts, not complete request/response schemas.

`LICENSE` contains MIT text while `package.json` declares ISC; the owner must resolve that metadata mismatch before redistribution. No deployment or production-data certification is implied by passing local tests.
