# Demo data and asset seeding

This guide covers repeatable development fixtures, asset organization, and the guarded full reset/reseed workflow.

## Safety and scope

Seeders default to read-only planning. Individual seeders require explicit apply flags and exact database confirmation. Provider credentials are loaded from the local backend environment and are never included in seed output.

The full reset utility is locked to:

- MongoDB database: ascendra_dev, with NODE_ENV=development.
- Cloudinary: only resources in the ascendra asset folder namespace (including legacy Ascendra-prefixed public IDs without a folder).
- Backup location: backend/.local-backups, excluded from version control.

The reset preserves MongoDB collections and indexes, but deletes every document in the confirmed database. It deletes only Cloudinary assets in the confirmed Ascendra namespace. Back up the local compressed Extended JSON files before removing this workspace.

## One-command additive seed and automatic resume

The reusable asset library is now canonicalized at
`backend/scripts/assets/manifest.json` with 100 synthetic resources. Generate
and validate it with `npm run seed:demo:assets:manifest`, preview reconciliation
with `npm run seed:demo:assets:reconcile`, and upload missing canonical assets
with `npm run seed:demo:assets:reconcile -- --apply --concurrency 2`.

The complete non-destructive pipeline runs bootstrap, core demo records, extended records, member documents/profile images, private organization/evidence documents, course materials/progress/curriculum snapshots, and a read-only audit in dependency order. It is sequential, uses deterministic records and reused source files, limits upload concurrency, and uses one paginated Cloudinary inventory per asset stage instead of a provider lookup for every file.

The pipeline now reconciles the 100-resource canonical asset manifest before
database seeding. Repeated runs reuse those resources and do not create
private owner-scoped copies for database references. Course content currently
uses one canonical document and one canonical video per eligible course,
varying the asset selection deterministically across the 540 non-cancelled
courses. Cancelled courses intentionally remain without course materials.

Core seed profiles are `manual`, `small`, `standard`, and `large`. For a focused manual fixture set, seed a new namespace with `npm run seed:demo:core -- --profile manual --apply --confirm-db ascendra_dev`, then use the same `--dataset ascendra-manual-v1` for subsequent extended/document/content stages. Applying either core or extended records requires a locally configured `DEMO_SEED_PASSWORD` (at least 15 characters and at most 72 UTF-8 bytes); it is never printed or written to generated guide files. The manual profile includes named open, approval-required, invitation-only, capacity-full, closed, and assessment-retry courses.

Set `DEMO_SEED_PASSWORD` once in ignored `backend/.env`. Core and extended seed stages use it for every generated organization administrator, trainer, trainee, and platform applicant. Seeders are additive, so rerunning them does not change passwords on accounts that already exist; use the password reconciliation command below to set all deterministic accounts in a dataset to the configured value. The value is never printed or written to the guide or manifest. Preview the accounts that would be reconciled:

    npm run seed:demo:password -- --dataset ascendra-demo-v1

Then replace password hashes only for deterministic demo accounts in the exact development database:

    npm run seed:demo:password -- --apply --confirm-db ascendra_dev --dataset ascendra-demo-v1

The password reconciliation is dry-run by default, requires `NODE_ENV=development`, refuses databases other than `ascendra_dev`, and limits changes to deterministic organization-member and applicant accounts belonging to the selected dataset. It also includes the separate deterministic permission-free platform preview after verifying its fixed email, role, empty permissions, and demo designation. Organization accounts use `DEMO_SEED_PASSWORD`; the platform preview uses `INITIAL_ADMIN_PASSWORD` when configured, or falls back to `DEMO_SEED_PASSWORD`. It never changes the operational/bootstrap administrator or unrelated registered users. On apply, it atomically changes the matching password hashes, revokes those users' active sessions, and removes their outstanding password-reset tokens.

The operational platform administrator is an operator identity, not a demo account. Create it with `INITIAL_ADMIN_PASSWORD` via `npm run bootstrap`; it is intentionally excluded from demo designation and password reconciliation. The platform preview is a different, deterministic account with no platform permissions; its use of the configured initial-admin password only makes this restricted preview eligible and never grants it operational administrator access.

To reconcile only the platform preview without changing organization demo passwords, run a dry run and then the guarded apply from `backend`:

    node scripts/reset-demo-account-passwords.js --platform-only --dataset ascendra-demo-v1
    node scripts/reset-demo-account-passwords.js --platform-only --apply --confirm-db ascendra_dev --dataset ascendra-demo-v1

The extended stage adds policy-appropriate request and invitation history for seeded courses. Certificate records are issued later by the course-content stage only after the application's completion service confirms the published curriculum, required material progress, and passing evaluated attempts. A completed enrollment status alone is not certificate eligibility.

From `backend/`, preview the workload and saved progress:

    npm run seed:demo:plan

Run all stages once, with explicit development database confirmation:

    npm run seed:demo:all -- --apply --confirm-db ascendra_dev

If it stops, rerun the same command or use the explicit resume alias. The orchestrator reads the checkpoint and skips completed stages automatically; course content also saves each completed course independently:

    npm run seed:demo:resume -- --apply --confirm-db ascendra_dev

Checkpoints, per-stage logs, and the final audit report are saved under `backend/.local-backups/seed-progress/`. These files are local and ignored by Git. The failure summary records the failing stage, safe error details, attempts, and the resume command. The seed stages are designed to be deterministic/idempotent so a stage can safely reconcile records created before an interruption.

The first-run planning estimate is approximately 2-6 hours for the configured 20 organizations, 1,000 trainees, 60 trainers, 1,200 requirements, and 640 courses; the plan prints stage-level estimates and subsequent runs report remaining time. Actual duration depends on MongoDB latency, local throughput, file sizes, and provider response times.

Cloudinary inventory reads retry transient errors, honor `Retry-After` and Cloudinary's advertised UTC quota reset, and pause rather than repeatedly hitting a limit. Uploads are throttled to low concurrency and reuse existing deterministic resources. MongoDB/network interruptions retry the idempotent active stage with bounded backoff. No client can guarantee an external provider will never impose a quota or outage; if the advertised reset exceeds the configured wait window, the run saves its checkpoint and resumes from that stage after the provider recovers. Set `ASCENDRA_SEED_MAX_PROVIDER_WAIT_HOURS` or pass `--max-provider-wait-hours` (0-24) to control a pause; the default is 12 hours per provider wait window.

`seed:demo:all` is additive. Use `seed:demo:reset` only when you intend to clear the development database and Ascendra-managed Cloudinary resources; reset creates a verified local database backup first and then starts the full orchestrator with fresh checkpoints.

### Package commands

- `npm run seed:demo:bootstrap` — initial platform administrator.
- `npm run seed:demo:core` — core organization, user, course, enrollment and learning records.
- `npm run seed:demo:extended` — extended assessments, notifications, support, and operational fixtures.
- `npm run seed:demo:users` — member profiles and professional documents.
- `npm run seed:demo:documents` — private trainer, application, and evidence documents.
- `npm run seed:demo:content` — course documents/videos, progress, and curriculum snapshots.
- `npm run seed:demo:videos` — standalone video material seeder for targeted use.
- `npm run seed:demo:all` — complete additive ordered pipeline.
- `npm run seed:demo:resume` — explicitly resume the full pipeline checkpoint.
- `npm run seed:demo:plan` — read-only full-pipeline estimate.
- `npm run seed:demo:manual-guide -- --dataset ascendra-demo-v1` — generate ignored local `manual-testing` guide and JSON manifest from seeded users, courses, and enrollments.
- `npm run seed:demo:password -- --dataset ascendra-demo-v1` — dry-run password reconciliation for deterministic organization-member, applicant, and dedicated platform-demo accounts.
- `npm run seed:demo:password -- --apply --confirm-db ascendra_dev --dataset ascendra-demo-v1` — set deterministic organization accounts to `DEMO_SEED_PASSWORD` and the permission-free platform preview to `INITIAL_ADMIN_PASSWORD` when configured.
- `node scripts/reset-demo-account-passwords.js --platform-only --apply --confirm-db ascendra_dev --dataset ascendra-demo-v1` — reconcile only the permission-free platform preview.
- `npm run audit:demo` — read-only database audit.
- `npm run seed:demo:reset` — guarded destructive reset and full rebuild.
- `npm run email:setup:ethereal` — create a local Ethereal test account and store credentials only in ignored `backend/.env`.
- `npm run email:verify` — verify configured SMTP transport without sending a message; `--send-test` sends a synthetic message, with an explicit `--to` required for real SMTP.

Set `EMAIL_PROVIDER=ethereal` for safe Ethereal previews, `EMAIL_PROVIDER=gmail` with `GMAIL_USER` and a Gmail app password for Gmail, or retain `EMAIL_PROVIDER=smtp` for an existing SMTP relay. Ethereal preview links are printed by `npm run email:verify -- --send-test`. Never place credentials in source control or share a real test recipient when using a live provider.

Synthetic demo recipients whose domains identify seed/test accounts are simulated locally. Ascendra records the notification/delivery lifecycle and returns a simulated delivery result, but never contacts Gmail or SMTP for those fictional addresses. Real user addresses continue through the selected provider and are recorded as `sent` only after provider acceptance. Ethereal remains a real test transport for explicitly configured test sends.

## Full reset and reseed

First preview the current scope. This reads collection counts and a Cloudinary inventory but changes nothing:

    npm run seed:demo:reset

To proceed, explicitly confirm both targets:

    npm run seed:demo:reset -- --apply --confirm-db ascendra_dev --confirm-cloud-folder ascendra

Before deletion, the utility writes one gzip-compressed Extended JSON Lines file per collection, verifies every document and SHA-256 digest, and writes a manifest with record counts, collection options, and indexes. If backup or verification fails, deletion does not start. Assets are deleted in Cloudinary batches of at most 100, then database records are cleared. The scripts bootstrap the platform administrator, build the demo dataset, add operational fixtures, upload private member/application/evidence files, seed course documents and videos, and run the read-only data audit.

The rebuild defaults to 20 organizations, 50 trainees and three trainers per organization, 60 training requirements per organization, and 40 support cases per organization. This produces 640 courses in the seeded catalog. Every non-cancelled course receives one reusable source document and one video; source files cycle across the catalog while authenticated uploads remain scoped to the course owner. Thirty chapter modules are added to each demo curriculum, organized into six sections. Each lesson is connected to authenticated course material, and published enrollment snapshots are reconciled from the final curriculum. The rebuild calls the same checkpointed full orchestrator after a successful reset.

### Most recent completed rebuild

The development reset and expanded rebuild completed on 2026-12-17. The verified pre-reset MongoDB backup is retained locally at `backend/.local-backups/2026-12-15T16-03-28-960Z-ascendra_dev`; its manifest contains collection counts, hashes, options, and indexes. The final audit covered 48 registered models. Highlights include 1,181 users; 120 organizations across lifecycle fixtures, including 20 seeded operating organizations; 1,080 memberships; 1,200 training requirements; 640 courses, trainer assignments, assessments, and questionnaires; 7,442 enrollments and assessment attempts; 19,142 learning-progress records; 1,446 course materials; 640 curricula and 856 curriculum snapshots; 7,471 notifications and 7,151 delivery records; 80 announcements; 80 invitations; 820 support cases with 1,520 messages and 80 attachments; 2,940 audit logs; 2,201 certificates; 2,220 professional documents; 100 organization application documents; and 236 competency-evidence records.

The final read-only audit reported zero curriculum issues, zero materials without a course, zero progress rows without an enrollment or material, zero duplicate progress pairs, and complete coverage of all 19,142 eligible enrollment-material pairs. All 540 non-cancelled seeded courses have valid curriculum references; all 7,151 eligible enrollments point to valid published snapshots containing their course materials. One hundred cancelled courses intentionally have no course materials. The audit report is saved locally at `backend/.local-backups/expanded-dataset-audit-final.log`.

The read-only Cloudinary preview reported 4,938 Ascendra-managed resources: 2,791 authenticated raw files, 1,607 authenticated images, and 540 authenticated videos. The preview completed without changing database records or Cloudinary assets. Private resources remain scoped to their owner/course folders; source files cycle through the checked-in asset library.

The rebuild counts above are a historical snapshot. In particular, the certificate count was not revalidated against completion evidence; additive seed runs do not rewrite or revoke existing certificates. The current pipeline only issues new certificates through the application's authoritative completion checks.

If an external provider rejects the request or a seeder stops, the verified database backup remains in place. Fix the provider configuration or wait for its quota reset, then resume the relevant documented seeder. Do not run the reset again unless you intend to clear the target again.

## Individual seeders

Run these from the backend directory:

- npm run bootstrap — create or verify the initial platform administrator.
- node scripts/seed-demo-data.js --orgs 20 --min-trainees 50 --max-trainees 50 --min-trainers 3 --max-trainers 3 --requirements-per-org 60 --dataset ascendra-demo-v1 --apply --confirm-db ascendra_dev — core tenant users, organizations, skills, courses, requirements, assignments, assessments, progress, and feedback.
- node scripts/seed-extended-demo-data.js --support-cases-per-org 40 --dataset ascendra-demo-v1 --apply --confirm-db ascendra_dev — applications, 30-chapter curricula, events, support, notifications, admission requests/invitations, and audit fixtures.
- npm run seed:demo:users -- --max-users 0 --upload --apply --confirm-db ascendra_dev — authenticated member resumes, supporting documents, trainer certificates, and profile images.
- node scripts/seed-demo-documents.js --max-trainers 0 --max-applications 0 --upload --apply --confirm-db ascendra_dev — trainer membership documents, organization application documents, and competency-evidence attachments.
- npm run seed:demo:content -- --documents-per-course 1 --videos-per-course 1 --max-courses 0 --upload --apply --confirm-db ascendra_dev — authenticated course materials, progress rows, curriculum references, immutable snapshots, enrollment version pins, and certificates issued through authoritative completion checks.
- node scripts/audit-demo-dataset.js --json — read-only record and relationship audit.

The old --pdfs-per-course option remains supported as an alias for --documents-per-course. Asset uploads require both --apply and --upload. User, evidence, application, and course assets are uploaded into resource-owner-specific folders; source files are reused, but private Cloudinary objects are never shared between owners.

## Restoring the local database backup

The reset backup directory contains:

- manifest.json — database name, export time, collection list, record counts, hashes, options, and index definitions.
- collection-name.jsonl.gz — one Extended JSON document per line, preserving BSON types.

Treat these backups as sensitive database exports. Keep them outside source control and restrict access to the local machine. Cloudinary media binaries are intentionally not included; the manifest and database backup preserve the prior references for recovery planning.

## Asset catalog

See scripts/assets/README.md for the folder taxonomy, supported file families, generator notes, and synthetic-data warning. The checked-in files are the source library used by the seed scripts.
